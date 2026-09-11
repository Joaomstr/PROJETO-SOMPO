#include "network.h"

#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include <freertos/task.h>
#include <time.h>
#include <cmath>

#include "config.h"
#include "sam_math.h"

namespace {
// DOIS DESTINOS, UMA FILA. O painel local e a rede de seguranca da apresentacao;
// a plataforma e onde o dado vira score e historico. Cada pacote guarda QUAIS
// destinos ainda faltam: sem isso, um destino fora do ar faria o outro receber o
// mesmo pacote a cada nova tentativa, porque a fila so avanca quando o envio da
// certo. Com a mascara, cada destino recebe uma vez e so.
enum DestinoBit : uint8_t {
  DEST_API_LOCAL = 1U << 0,
  DEST_PLATAFORMA = 1U << 1,
};

struct Destino {
  const char* nome;
  const char* url;
  const char* apiKey;   // X-API-Key, da API Flask
  const char* bearer;   // Authorization: Bearer, da plataforma
  uint8_t bit;
  uint32_t nextAttemptMs;
  uint32_t retryMs;
  bool lastOk;
};

Destino destinos[] = {
    {"api-local", cfg::API_URL, cfg::API_KEY, "", DEST_API_LOCAL, 0, cfg::API_RETRY_BASE_MS, false},
    {"plataforma", cfg::PLATFORM_URL, "", cfg::PLATFORM_TOKEN, DEST_PLATAFORMA, 0,
     cfg::API_RETRY_BASE_MS, false},
};
constexpr uint8_t DESTINO_COUNT = sizeof(destinos) / sizeof(destinos[0]);

struct QueueEntry {
  TelemetryPacket packet;
  uint8_t pending;
};

QueueEntry queueBuffer[cfg::API_QUEUE_SIZE];
uint8_t queueHead = 0;
uint8_t queueTail = 0;
uint8_t queueCount = 0;
uint32_t dropped = 0;
uint32_t lastWifiAttemptMs = 0;
volatile bool apiOk = false;
volatile uint32_t apiSuccessCount = 0;

/** Mascara dos destinos que tem URL preenchida. Zero = a placa nao transmite. */
uint8_t destinosConfigurados() {
  uint8_t mascara = 0;
  for (uint8_t i = 0; i < DESTINO_COUNT; ++i) {
    if (destinos[i].url[0] != '\0') mascara |= destinos[i].bit;
  }
  return mascara;
}
bool ntpStarted = false;
SemaphoreHandle_t queueMutex = nullptr;
TaskHandle_t apiTaskHandle = nullptr;

void addNullable(JsonObject object, const char* key, float value, bool valid, uint8_t decimals = 2) {
  if (!valid || !std::isfinite(value)) {
    object[key] = nullptr;
    return;
  }
  float scale = 100.0F;
  if (decimals == 1) scale = 10.0F;
  if (decimals == 3) scale = 1000.0F;
  object[key] = roundf(value * scale) / scale;
}

#if !SAM_TLS_INSECURE
// Validar certificado e comparar datas, e o ESP32 acorda em 1970. Sem hora certa
// toda conexao falharia por "certificado expirado" - erro que manda quem depura
// procurar defeito no servidor, onde nao ha nenhum. NTP ja sobe em update().
bool relogioPronto() {
  return time(nullptr) > 1577836800;  // 2020-01-01
}
#endif

bool postJson(const Destino& destino, const String& payload) {
  if (destino.url[0] == '\0' || WiFi.status() != WL_CONNECTED) return false;

  const String url(destino.url);
  const bool https = url.startsWith("https://");

#if !SAM_TLS_INSECURE
  if (https && !relogioPronto()) {
    Serial.println("TLS: aguardando NTP, relogio ainda em 1970. Pacote fica na fila.");
    return false;
  }
#endif

  HTTPClient http;
  WiFiClient plainClient;
  WiFiClientSecure secureClient;

  bool begun = false;
  if (https) {
#if SAM_TLS_INSECURE
    // Cifra, mas nao confere quem esta do outro lado. Ver a nota em config.h.
    secureClient.setInsecure();
    static bool avisado = false;
    if (!avisado) {
      avisado = true;
      Serial.println("TLS: conexao cifrada SEM verificar o certificado (SAM_TLS_INSECURE=1).");
    }
#else
    secureClient.setCACert(cfg::TLS_ROOT_CA);
#endif
    http.setConnectTimeout(cfg::TLS_TIMEOUT_MS);
    http.setTimeout(cfg::TLS_TIMEOUT_MS);
    begun = http.begin(secureClient, url);
  } else {
    http.setTimeout(cfg::API_TIMEOUT_MS);
    begun = http.begin(plainClient, url);
  }
  if (!begun) {
    Serial.printf("[%s] begin() recusou a URL. Confira config.local.h.\n", destino.nome);
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("User-Agent", "SAM-001.3/2.0");
  if (destino.apiKey[0] != '\0') http.addHeader("X-API-Key", destino.apiKey);
  // Token fora da URL: o endereco inteiro entra no log de acesso do servidor.
  if (destino.bearer[0] != '\0') {
    http.addHeader("Authorization", String("Bearer ") + destino.bearer);
  }

  const int responseCode = http.POST(payload);
  const bool ok = responseCode >= 200 && responseCode < 300;
  if (!ok) {
    // O corpo da recusa e a explicacao do servidor (token invalido, dispositivo
    // nao provisionado). Sem imprimi-lo, depurar em campo vira adivinhacao.
    if (responseCode > 0) {
      Serial.printf("[%s] HTTP %d - recusado: %s\n", destino.nome, responseCode,
                    http.getString().c_str());
    } else {
      Serial.printf("[%s] falhou antes da resposta (%d): %s\n", destino.nome, responseCode,
                    HTTPClient::errorToString(responseCode).c_str());
    }
  }
  http.end();
  return ok;
}

bool copyOldest(QueueEntry& entry) {
  if (!queueMutex || xSemaphoreTake(queueMutex, pdMS_TO_TICKS(20)) != pdTRUE) return false;
  const bool hasPacket = queueCount > 0;
  if (hasPacket) entry = queueBuffer[queueTail];
  xSemaphoreGive(queueMutex);
  return hasPacket;
}

/** Grava a pendencia que sobrou e descarta o pacote quando nao falta destino. */
void settleOldest(uint32_t sequence, uint8_t pendenciaRestante) {
  if (!queueMutex || xSemaphoreTake(queueMutex, pdMS_TO_TICKS(20)) != pdTRUE) return;
  if (queueCount > 0 && queueBuffer[queueTail].packet.sequence == sequence) {
    if (pendenciaRestante == 0) {
      queueTail = (queueTail + 1U) % cfg::API_QUEUE_SIZE;
      --queueCount;
    } else {
      queueBuffer[queueTail].pending = pendenciaRestante;
    }
  }
  xSemaphoreGive(queueMutex);
}

/**
 * Uma rodada da fila: tenta o pacote mais antigo em cada destino que ainda o deve
 * e cuja espera de backoff ja venceu. Separada de `apiTask` para ser chamavel num
 * teste - o laco infinito da tarefa nao e testavel, esta funcao e.
 */
void servirFila(uint32_t now) {
  {
    if (WiFi.status() == WL_CONNECTED && destinosConfigurados() != 0) {
      QueueEntry entry;
      if (copyOldest(entry)) {
        // O payload e montado uma vez e vai igual para os dois destinos: o
        // servidor e que aprende a falar o formato do dispositivo.
        const String payload = network::toJson(entry.packet);
        uint8_t restante = entry.pending;

        for (uint8_t i = 0; i < DESTINO_COUNT; ++i) {
          Destino& d = destinos[i];
          if (!(entry.pending & d.bit)) continue;
          // Destino sem URL nao e pendencia: baixa a marca e segue, senao o
          // pacote ficaria preso para sempre esperando um envio que nunca ocorre.
          if (d.url[0] == '\0') {
            restante &= static_cast<uint8_t>(~d.bit);
            continue;
          }
          if (static_cast<int32_t>(now - d.nextAttemptMs) < 0) continue;

          const bool ok = postJson(d, payload);
          d.lastOk = ok;
          if (ok) {
            restante &= static_cast<uint8_t>(~d.bit);
            ++apiSuccessCount;
            d.retryMs = cfg::API_RETRY_BASE_MS;
            d.nextAttemptMs = millis() + 100U;
          } else {
            // Backoff por destino: a plataforma fora do ar nao pode atrasar o
            // painel local, nem o contrario.
            d.nextAttemptMs = millis() + d.retryMs;
            d.retryMs = d.retryMs >= cfg::API_RETRY_MAX_MS / 2U ? cfg::API_RETRY_MAX_MS
                                                               : d.retryMs * 2U;
          }
        }

        // Verdadeiro so quando TODO destino configurado aceitou o pacote. Um "ok"
        // que ignorasse o destino caido diria que o dado chegou onde nao chegou.
        bool todosOk = true;
        for (uint8_t i = 0; i < DESTINO_COUNT; ++i) {
          if (destinos[i].url[0] != '\0' && !destinos[i].lastOk) todosOk = false;
        }
        apiOk = todosOk;
        settleOldest(entry.packet.sequence, restante);
      }
    }
  }
}

void apiTask(void*) {
  for (;;) {
    servirFila(millis());
    vTaskDelay(pdMS_TO_TICKS(25));
  }
}
}

namespace network {
void begin() {
  queueMutex = xSemaphoreCreateMutex();
  if (cfg::WIFI_SSID[0] == '\0') return;

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(cfg::WIFI_SSID, cfg::WIFI_PASSWORD);
  lastWifiAttemptMs = millis();

  // 8 kB de pilha davam conta de HTTP puro. O aperto de mao TLS aloca buffers de
  // alguns kB na propria pilha da tarefa, entao ela dobra quando ha destino HTTPS.
  const uint32_t pilha = cfg::PLATFORM_URL[0] != '\0' ? 16384 : 8192;
  if (destinosConfigurados() != 0) {
    xTaskCreatePinnedToCore(apiTask, "sam_api", pilha, nullptr, 1, &apiTaskHandle, 0);
  }
}

void update(uint32_t now) {
  if (cfg::WIFI_SSID[0] == '\0') return;
  if (WiFi.status() == WL_CONNECTED) {
    if (!ntpStarted) {
      configTime(0, 0, "pool.ntp.org", "time.google.com");
      ntpStarted = true;
    }
    return;
  }

  apiOk = false;
  if (sammath::elapsed(now, lastWifiAttemptMs, cfg::WIFI_RETRY_MS)) {
    lastWifiAttemptMs = now;
    WiFi.disconnect();
    WiFi.begin(cfg::WIFI_SSID, cfg::WIFI_PASSWORD);
  }
}

bool connected() { return WiFi.status() == WL_CONNECTED; }
bool apiConfigured() { return destinosConfigurados() != 0; }
bool lastApiOk() { return apiOk; }
int32_t rssi() { return connected() ? WiFi.RSSI() : 0; }

uint64_t unixTime() {
  const time_t now = time(nullptr);
  return now > 1700000000 ? static_cast<uint64_t>(now) : 0;
}

void enqueue(const TelemetryPacket& packet) {
  if (!apiConfigured() || cfg::WIFI_SSID[0] == '\0' || !queueMutex) return;
  if (xSemaphoreTake(queueMutex, pdMS_TO_TICKS(20)) != pdTRUE) {
    ++dropped;
    return;
  }

  if (queueCount == cfg::API_QUEUE_SIZE) {
    queueTail = (queueTail + 1U) % cfg::API_QUEUE_SIZE;
    --queueCount;
    ++dropped;
  }
  queueBuffer[queueHead].packet = packet;
  // Nasce devendo a todo destino configurado; cada envio bem-sucedido baixa o
  // seu bit. Destino acrescentado depois nao ressuscita pacote antigo.
  queueBuffer[queueHead].pending = destinosConfigurados();
  queueHead = (queueHead + 1U) % cfg::API_QUEUE_SIZE;
  ++queueCount;
  xSemaphoreGive(queueMutex);
}

uint32_t queuedPackets() {
  if (!queueMutex || xSemaphoreTake(queueMutex, pdMS_TO_TICKS(10)) != pdTRUE) return 0;
  const uint32_t value = queueCount;
  xSemaphoreGive(queueMutex);
  return value;
}

uint32_t droppedPackets() { return dropped; }
uint32_t successCount() { return apiSuccessCount; }

String toJson(const TelemetryPacket& packet) {
  JsonDocument doc;
  doc["device_id"] = cfg::DEVICE_ID;
  doc["operator_id"] = cfg::OPERATOR_ID;
  doc["equipment_type"] = cfg::EQUIPMENT_TYPE;
  doc["firmware_version"] = cfg::FIRMWARE_VERSION;
  // Campo ou bancada. A plataforma so trata "physical" como telemetria de campo;
  // qualquer outro valor nao abre alerta na fila de ninguem.
  doc["profile"] = cfg::PROFILE;
  doc["sequence"] = packet.sequence;
  doc["uptime_ms"] = packet.uptimeMs;
  if (packet.timestampUnix != 0) doc["timestamp_unix"] = packet.timestampUnix;
  else doc["timestamp_unix"] = nullptr;

  JsonObject motor = doc["motor"].to<JsonObject>();
  motor["sensor"] = "MY18E20_1WIRE";
  motor["valid"] = packet.sensors.motorTempValid;
  addNullable(motor, "temperature_c", packet.sensors.motorTempC, packet.sensors.motorTempValid);

  JsonObject environment = doc["environment"].to<JsonObject>();
  environment["sensor"] = "DHT22_AM2302";
  environment["valid"] = packet.sensors.environmentValid;
  addNullable(environment, "temperature_c", packet.sensors.ambientTempC,
              packet.sensors.environmentValid);
  addNullable(environment, "humidity_pct", packet.sensors.humidityPct,
              packet.sensors.environmentValid, 1);

  JsonObject motion = doc["motion"].to<JsonObject>();
  motion["sensor"] = "MPU6050";
  motion["valid"] = packet.sensors.motionValid;
  addNullable(motion, "roll_deg", packet.sensors.rollDeg, packet.sensors.motionValid);
  addNullable(motion, "pitch_deg", packet.sensors.pitchDeg, packet.sensors.motionValid);
  addNullable(motion, "tilt_deg", packet.sensors.tiltDeg, packet.sensors.motionValid);
  addNullable(motion, "vibration_rms_g", packet.sensors.vibrationRmsG,
              packet.sensors.motionValid, 3);
  addNullable(motion, "impact_peak_g", packet.sensors.impactPeakG,
              packet.sensors.motionValid, 3);
  motion["impact_detected"] = packet.sensors.motionValid && packet.sensors.impactDetected;

  JsonObject pressure = doc["pressure"].to<JsonObject>();
  pressure["sensor"] = "DFROBOT_SEN0257";
  pressure["valid"] = packet.sensors.pressureValid;
  // A tensao crua do pino acompanha a reconstruida. Com as duas, um divisor
  // declarado errado deixa de exigir regravacao: o servidor refaz a conta.
  addNullable(pressure, "gpio34_v", packet.sensors.pressurePinV,
              std::isfinite(packet.sensors.pressurePinV), 3);
  addNullable(pressure, "divider_ratio", cfg::PRESSURE_DIVIDER_RATIO, true, 3);
  addNullable(pressure, "sensor_voltage_v", packet.sensors.pressureSensorV,
              std::isfinite(packet.sensors.pressureSensorV), 3);
  addNullable(pressure, "bar", packet.sensors.pressureBar, packet.sensors.pressureValid);
  pressure["limit_alarm_enabled"] = cfg::PRESSURE_LIMIT_ALARM_ENABLED;

  JsonObject can = doc["can"].to<JsonObject>();
  can["protocol"] = "J1939_DEMO";
  can["bitrate_kbps"] = cfg::CAN_BITRATE_KBPS;
  can["listen_only"] = cfg::CAN_LISTEN_ONLY;
  can["driver_ready"] = packet.can.driverReady;
  can["online"] = packet.can.busOnline;
  can["recovering"] = packet.can.recovering;
  can["frames_received"] = packet.can.frameCount;
  if (packet.can.sourceAddress != 0xFF) can["last_source_address"] = packet.can.sourceAddress;
  else can["last_source_address"] = nullptr;
  addNullable(can, "engine_rpm", packet.can.engineRpm, packet.can.engineRpmValid, 1);
  addNullable(can, "vehicle_speed_kmh", packet.can.vehicleSpeedKmh,
              packet.can.vehicleSpeedValid, 2);
  addNullable(can, "engine_hours", packet.can.engineHours, packet.can.engineHoursValid, 2);
  if (packet.can.ptoGovernorStateValid) can["pto_governor_state"] = packet.can.ptoGovernorState;
  else can["pto_governor_state"] = nullptr;

  JsonObject canDiagnostics = can["diagnostics"].to<JsonObject>();
  canDiagnostics["rx_queue_full"] = packet.can.rxQueueFullCount;
  canDiagnostics["bus_errors"] = packet.can.busErrorCount;
  canDiagnostics["error_passive"] = packet.can.errorPassiveCount;
  canDiagnostics["bus_off"] = packet.can.busOffCount;
  canDiagnostics["bus_recovered"] = packet.can.busRecoveredCount;

  // POSICAO. E este bloco que decide se a maquina aparece no terreno do gemeo
  // digital ou se cai na lista de "sem posicao": o endpoint so aceita como fix
  // real um par lat/lon que exista e nao seja (0,0). Sem fix, os campos vao
  // NULOS e o motivo vai junto - zero aqui seria a costa da Africa.
  JsonObject location = doc["location"].to<JsonObject>();
  location["enabled"] = packet.gps.enabled;
  location["fix"] = packet.gps.hasFix;
  if (packet.gps.reason && packet.gps.reason[0] != '\0') location["reason"] = packet.gps.reason;
  else location["reason"] = nullptr;
  if (packet.gps.hasFix) {
    location["latitude"] = packet.gps.latitude;
    location["longitude"] = packet.gps.longitude;
  } else {
    location["latitude"] = nullptr;
    location["longitude"] = nullptr;
  }
  addNullable(location, "altitude_m", packet.gps.altitudeM,
              std::isfinite(packet.gps.altitudeM), 1);
  addNullable(location, "speed_knots", packet.gps.speedKnots,
              packet.gps.hasFix && std::isfinite(packet.gps.speedKnots), 2);
  addNullable(location, "course_deg", packet.gps.courseDeg,
              packet.gps.hasFix && std::isfinite(packet.gps.courseDeg), 1);
  addNullable(location, "hdop", packet.gps.hdop, std::isfinite(packet.gps.hdop), 2);
  location["satellites"] = packet.gps.satellites;
  location["fix_quality"] = packet.gps.fixQuality;
  // Diagnostico da UART: distingue modulo mudo de baud errado, que na bancada
  // parecem a mesma coisa (nenhuma posicao) e pedem consertos opostos.
  JsonObject gpsDiag = location["diagnostics"].to<JsonObject>();
  gpsDiag["bytes_received"] = packet.gps.bytesReceived;
  gpsDiag["sentences_parsed"] = packet.gps.sentencesParsed;
  gpsDiag["checksum_errors"] = packet.gps.checksumErrors;

  JsonObject alert = doc["alert"].to<JsonObject>();
  alert["active"] = packet.alert.active;
  alert["level"] = alertLevelName(packet.alert.level);
  alert["code"] = alertCodeName(packet.alert.code);
  alert["pulse_code"] = packet.alert.pulseCode;
  alert["sensor_fault_mask"] = packet.alert.sensorFaultMask;
  alert["sensor_fault_count"] = packet.alert.sensorFaultCount;

  JsonObject health = doc["health"].to<JsonObject>();
  health["all_sensors"] = packet.sensors.motorTempValid &&
                            packet.sensors.environmentValid &&
                            packet.sensors.motionValid &&
                            packet.sensors.pressureValid;
  health["wifi_connected"] = packet.wifiConnected;
  health["wifi_rssi"] = packet.wifiConnected ? packet.wifiRssi : 0;
  health["api_configured"] = packet.apiConfigured;
  health["api_last_ok"] = packet.apiLastOk;
  health["queued_packets"] = packet.queuedPackets;
  health["dropped_packets"] = packet.droppedPackets;

  String output;
  serializeJson(doc, output);
  return output;
}
}
