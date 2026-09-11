#include <Arduino.h>
#include <ArduinoJson.h>
#include <DHTesp.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>
#include <driver/twai.h>

#include "config.h"
#include "telemetry_core.hpp"

// Pinagem final SAM-001 REV J.
constexpr uint8_t PIN_DS18B20 = 4;
constexpr uint8_t PIN_DHT22 = 23;       // GPIO16 nao existe no DevKitM-1 oficial de 34 pinos.
constexpr uint8_t PIN_I2C_SDA = 21;
constexpr uint8_t PIN_I2C_SCL = 22;
constexpr uint8_t PIN_PRESSURE = 34;
constexpr uint8_t PIN_CAN_TX = 19;
constexpr uint8_t PIN_CAN_RX = 18;
constexpr uint8_t PIN_BUZZER = 25;
constexpr uint8_t PIN_LED_ESP32 = 13;
constexpr uint8_t PIN_LED_SENSORS = 14;
constexpr uint8_t PIN_LED_COMMS = 26;
constexpr uint8_t PIN_LED_ALERT = 33;

constexpr uint32_t SENSOR_FAST_MS = 500;
constexpr uint32_t DHT_MS = 2000;
constexpr uint32_t DS_CONVERSION_MS = 800;
constexpr uint32_t TELEMETRY_MS = 2000;
constexpr uint32_t HTTP_MS = 10000;
constexpr uint32_t WIFI_RETRY_MS = 15000;

OneWire oneWire(PIN_DS18B20);
DallasTemperature ds18b20(&oneWire);
DHTesp dht;
Adafruit_MPU6050 mpu;

struct Telemetry {
  float dsTemperatureC = NAN;
  float airTemperatureC = NAN;
  float humidityPercent = NAN;
  float axG = NAN;
  float ayG = NAN;
  float azG = NAN;
  float tiltDeg = NAN;
  float vibrationG = NAN;
  int pressureAdc = 0;
  float pressurePinV = 0;
  float pressureInputV = 0;
  bool dsOk = false;
  bool dhtOk = false;
  bool imuOk = false;
  bool alert = false;
} telemetry;

bool mpuPresent = false;
bool twaiReady = false;
bool dsConverting = false;
bool buzzerMuted = false;
uint32_t dsRequestedAt = 0;
uint32_t lastFast = 0;
uint32_t lastDht = 0;
uint32_t lastTelemetry = 0;
uint32_t lastHttp = 0;
uint32_t lastWifiTry = 0;
uint32_t lastHeartbeat = 0;

static void setAlertOutputs(bool on) {
  digitalWrite(PIN_LED_ALERT, on ? HIGH : LOW);
  if (on && !buzzerMuted) {
    if (SAM_PROFILE_WOKWI) {
      tone(PIN_BUZZER, 2200);
    } else {
      digitalWrite(PIN_BUZZER, HIGH);  // buzzer ativo 5 V via Q1.
    }
  } else {
    if (SAM_PROFILE_WOKWI) noTone(PIN_BUZZER);
    digitalWrite(PIN_BUZZER, LOW);
  }
}

static void updateAlertState() {
  const bool tempAlert = (telemetry.dsOk && telemetry.dsTemperatureC >= ALERT_TEMPERATURE_C) ||
                         (telemetry.dhtOk && telemetry.airTemperatureC >= ALERT_TEMPERATURE_C);
  const bool humidityAlert = telemetry.dhtOk && telemetry.humidityPercent >= ALERT_HUMIDITY_PERCENT;
  const bool tiltAlert = telemetry.imuOk && telemetry.tiltDeg >= ALERT_TILT_DEG;
  const bool vibrationAlert = telemetry.imuOk && telemetry.vibrationG >= ALERT_VIBRATION_G;
  const bool pressureAlert = ENABLE_PRESSURE_ALERT &&
      (telemetry.pressureInputV < ALERT_PRESSURE_INPUT_V_MIN ||
       telemetry.pressureInputV > ALERT_PRESSURE_INPUT_V_MAX);

  telemetry.alert = tempAlert || humidityAlert || tiltAlert || vibrationAlert || pressureAlert;
  setAlertOutputs(telemetry.alert);
  digitalWrite(PIN_LED_SENSORS, (telemetry.dsOk && telemetry.dhtOk && telemetry.imuOk) ? HIGH : LOW);
}

static void startDsConversion() {
  ds18b20.requestTemperatures();
  dsRequestedAt = millis();
  dsConverting = true;
}

static void serviceDs18b20() {
  if (!dsConverting) {
    startDsConversion();
    return;
  }
  if (millis() - dsRequestedAt < DS_CONVERSION_MS) return;

  const float value = ds18b20.getTempCByIndex(0);
  telemetry.dsOk = value > -55.0f && value < 125.0f && value != DEVICE_DISCONNECTED_C;
  telemetry.dsTemperatureC = telemetry.dsOk ? value : NAN;
  dsConverting = false;
}

static void readDht22() {
  TempAndHumidity reading = dht.getTempAndHumidity();
  telemetry.dhtOk = isfinite(reading.temperature) && isfinite(reading.humidity);
  telemetry.airTemperatureC = telemetry.dhtOk ? reading.temperature : NAN;
  telemetry.humidityPercent = telemetry.dhtOk ? reading.humidity : NAN;
}

static void readMpu6050() {
  if (!mpuPresent) {
    telemetry.imuOk = false;
    return;
  }
  sensors_event_t acceleration, gyro, temperature;
  if (!mpu.getEvent(&acceleration, &gyro, &temperature)) {
    telemetry.imuOk = false;
    return;
  }
  constexpr float G0 = 9.80665f;
  telemetry.axG = acceleration.acceleration.x / G0;
  telemetry.ayG = acceleration.acceleration.y / G0;
  telemetry.azG = acceleration.acceleration.z / G0;
  telemetry.tiltDeg = sam001::tiltDegrees(telemetry.axG, telemetry.ayG, telemetry.azG);
  telemetry.vibrationG = sam001::vibrationG(telemetry.axG, telemetry.ayG, telemetry.azG);
  telemetry.imuOk = true;
}

static void readPressureInput() {
  telemetry.pressureAdc = analogRead(PIN_PRESSURE);
  telemetry.pressurePinV = sam001::adcVoltage(telemetry.pressureAdc);
  telemetry.pressureInputV = sam001::pressureInputVoltage(telemetry.pressureAdc, PRESSURE_DIVIDER_GAIN);
}

static String buildJson() {
  JsonDocument doc;
  doc["device"] = DEVICE_ID;
  doc["uptime_ms"] = millis();
  doc["profile"] = SAM_PROFILE_WOKWI ? "wokwi" : "physical";
  doc["wifi_rssi_dbm"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  doc["alert"] = telemetry.alert;
  doc["sensors"]["ds18b20_ok"] = telemetry.dsOk;
  doc["sensors"]["dht22_ok"] = telemetry.dhtOk;
  doc["sensors"]["mpu6050_ok"] = telemetry.imuOk;
  if (telemetry.dsOk) doc["temperature"]["ds18b20_c"] = telemetry.dsTemperatureC;
  if (telemetry.dhtOk) {
    doc["temperature"]["dht22_c"] = telemetry.airTemperatureC;
    doc["humidity_percent"] = telemetry.humidityPercent;
  }
  if (telemetry.imuOk) {
    doc["imu"]["ax_g"] = telemetry.axG;
    doc["imu"]["ay_g"] = telemetry.ayG;
    doc["imu"]["az_g"] = telemetry.azG;
    doc["imu"]["tilt_deg"] = telemetry.tiltDeg;
    doc["imu"]["vibration_g"] = telemetry.vibrationG;
  }
  doc["pressure"]["adc"] = telemetry.pressureAdc;
  doc["pressure"]["gpio34_v"] = telemetry.pressurePinV;
  doc["pressure"]["sensor_input_v_est"] = telemetry.pressureInputV;
  doc["pressure"]["engineering_unit"] = "REQUIRES_SENSOR_CALIBRATION";

  String output;
  serializeJson(doc, output);
  return output;
}

static void serviceWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiTry < WIFI_RETRY_MS) return;
  lastWifiTry = millis();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// Verdadeiro so depois que o servidor respondeu 2xx. E o que o LED de
// comunicacao passa a mostrar: Wi-Fi conectado e telemetria aceita sao coisas
// diferentes, e para quem esta com a placa na mao a segunda e a que importa.
static bool lastPostOk = false;

#if !SAM_TLS_INSECURE
// Validar certificado e comparar datas, e o ESP32 acorda em 1970. Sem hora certa
// toda conexao falharia por "certificado expirado" - erro que manda quem depura
// procurar defeito no servidor, onde nao ha nenhum. Entao: sem relogio, sem envio.
static bool clockReady() {
  static bool synced = false;
  if (synced) return true;
  // 2020-01-01. Qualquer coisa antes disso e o relogio de fabrica, nao uma data.
  synced = time(nullptr) > 1577836800;
  return synced;
}
#endif

static void postTelemetry(const String &payload) {
  if (BACKEND_URL[0] == '\0' || WiFi.status() != WL_CONNECTED) {
    lastPostOk = false;
    return;
  }

  const bool https = strncmp(BACKEND_URL, "https://", 8) == 0;

#if !SAM_TLS_INSECURE
  if (https && !clockReady()) {
    Serial.println("TLS: aguardando NTP. Relogio ainda em 1970, certificado nao pode ser validado.");
    lastPostOk = false;
    return;
  }
#endif

  WiFiClientSecure secure;
  WiFiClient plain;
  HTTPClient http;

  if (https) {
#if SAM_TLS_INSECURE
    // Cifra, mas nao confere quem esta do outro lado. Ver a nota em config.h.
    secure.setInsecure();
    static bool avisado = false;
    if (!avisado) {
      avisado = true;
      Serial.println("TLS: conexao cifrada SEM verificar o certificado (SAM_TLS_INSECURE=1).");
    }
#else
    secure.setCACert(TLS_ROOT_CA);
#endif
    http.setConnectTimeout(SAM_HTTPS_TIMEOUT_MS);
    http.setTimeout(SAM_HTTPS_TIMEOUT_MS);
  } else {
    http.setConnectTimeout(3000);
    http.setTimeout(4000);
  }

  // O begin() antigo recebia so a URL: em HTTPS ele recusa, e a placa ficava muda
  // porque o retorno era descartado sem uma linha de log.
  if (!(https ? http.begin(secure, BACKEND_URL) : http.begin(plain, BACKEND_URL))) {
    Serial.println("HTTP: begin() recusou a URL. Confira SAM_BACKEND_URL em config.local.h.");
    lastPostOk = false;
    return;
  }

  http.addHeader("Content-Type", "application/json");
  // Token no cabecalho em vez da querystring: a URL inteira entra no log de
  // acesso do servidor, o cabecalho nao. O endpoint aceita as duas formas, entao
  // quem colou a URL completa de /provisionamento segue funcionando.
  if (DEVICE_TOKEN[0] != '\0') {
    http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  }

  const int status = http.POST(payload);
  lastPostOk = status >= 200 && status < 300;
  if (lastPostOk) {
    Serial.printf("HTTP %d - pacote aceito.\n", status);
  } else if (status > 0) {
    // O corpo da recusa e a explicacao do endpoint (token errado, dispositivo nao
    // provisionado). Sem imprimi-lo, depurar em campo vira adivinhacao.
    Serial.printf("HTTP %d - recusado: %s\n", status, http.getString().c_str());
  } else {
    Serial.printf("HTTP falhou antes da resposta (%d): %s\n", status,
                  HTTPClient::errorToString(status).c_str());
  }
  http.end();
}

static bool startTwai() {
  twai_general_config_t general = TWAI_GENERAL_CONFIG_DEFAULT(
      static_cast<gpio_num_t>(PIN_CAN_TX), static_cast<gpio_num_t>(PIN_CAN_RX),
      SAM_PROFILE_WOKWI ? TWAI_MODE_NO_ACK : TWAI_MODE_NORMAL);
  general.tx_queue_len = 5;
  general.rx_queue_len = 5;
  const twai_timing_config_t timing = TWAI_TIMING_CONFIG_500KBITS();
  const twai_filter_config_t filter = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&general, &timing, &filter) != ESP_OK) return false;
  if (twai_start() != ESP_OK) {
    twai_driver_uninstall();
    return false;
  }
  return true;
}

static void sendCanTelemetry() {
  if (!twaiReady) return;
  twai_message_t message = {};
  message.identifier = 0x101;
  message.data_length_code = 8;
  const int16_t t = sam001::centiUnits(telemetry.dsTemperatureC);
  const int16_t h = sam001::centiUnits(telemetry.humidityPercent);
  message.data[0] = static_cast<uint8_t>(t >> 8);
  message.data[1] = static_cast<uint8_t>(t);
  message.data[2] = static_cast<uint8_t>(h >> 8);
  message.data[3] = static_cast<uint8_t>(h);
  message.data[4] = static_cast<uint8_t>(telemetry.pressureAdc >> 8);
  message.data[5] = static_cast<uint8_t>(telemetry.pressureAdc);
  message.data[6] = telemetry.alert ? 1 : 0;
  message.data[7] = (telemetry.dsOk ? 1 : 0) | (telemetry.dhtOk ? 2 : 0) | (telemetry.imuOk ? 4 : 0);
  twai_transmit(&message, 0);
}

static void receiveCan() {
  if (!twaiReady) return;
  twai_message_t message;
  while (twai_receive(&message, 0) == ESP_OK) {
    Serial.printf("CAN RX id=0x%03lX len=%u\n", static_cast<unsigned long>(message.identifier), message.data_length_code);
  }
}

static void serviceSerialCommands() {
  if (!Serial.available()) return;
  String command = Serial.readStringUntil('\n');
  command.trim();
  command.toLowerCase();
  if (command == "mute") {
    buzzerMuted = !buzzerMuted;
    setAlertOutputs(telemetry.alert);
    Serial.printf("Buzzer mute: %s\n", buzzerMuted ? "ON" : "OFF");
  } else if (command == "status") {
    Serial.println(buildJson());
  } else if (command == "test") {
    digitalWrite(PIN_LED_ALERT, HIGH);
    if (SAM_PROFILE_WOKWI) tone(PIN_BUZZER, 2200); else digitalWrite(PIN_BUZZER, HIGH);
    delay(200);
    setAlertOutputs(telemetry.alert);
  } else if (command == "help") {
    Serial.println("Comandos: status, mute, test, help");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_ESP32, OUTPUT);
  pinMode(PIN_LED_SENSORS, OUTPUT);
  pinMode(PIN_LED_COMMS, OUTPUT);
  pinMode(PIN_LED_ALERT, OUTPUT);
  setAlertOutputs(false);

  analogReadResolution(12);
  analogSetPinAttenuation(PIN_PRESSURE, ADC_11db);
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, 100000);
  dht.setup(PIN_DHT22, DHTesp::DHT22);
  ds18b20.begin();
  ds18b20.setWaitForConversion(false);
  mpuPresent = mpu.begin(0x68, &Wire);
  if (mpuPresent) {
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
    mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiTry = millis();
#if !SAM_TLS_INSECURE
  // Pedido ja aqui para o relogio ter tempo de fechar antes do primeiro envio.
  configTime(0, 0, NTP_SERVER);
#endif
  twaiReady = startTwai();
  startDsConversion();
  Serial.println("SAM-001 REV J iniciada. Digite 'help'.");
  if (BACKEND_URL[0] == '\0') {
    Serial.println("Sem BACKEND_URL: a placa mede e imprime, mas nao transmite. Ver config.local.h.exemplo.");
  }
}

void loop() {
  const uint32_t now = millis();
  serviceSerialCommands();
  serviceWiFi();
  serviceDs18b20();
  receiveCan();

  if (now - lastFast >= SENSOR_FAST_MS) {
    lastFast = now;
    readMpu6050();
    readPressureInput();
    updateAlertState();
  }

  if (now - lastDht >= DHT_MS) {
    lastDht = now;
    readDht22();
    updateAlertState();
  }

  if (now - lastTelemetry >= TELEMETRY_MS) {
    lastTelemetry = now;
    const String payload = buildJson();
    Serial.println(payload);
    sendCanTelemetry();
  }

  if (now - lastHttp >= HTTP_MS) {
    lastHttp = now;
    postTelemetry(buildJson());
  }

  if (now - lastHeartbeat >= 500) {
    lastHeartbeat = now;
    digitalWrite(PIN_LED_ESP32, !digitalRead(PIN_LED_ESP32));
    // Apagado: sem Wi-Fi. Piscando: o servidor aceitou o ultimo pacote. Aceso
    // fixo: rede de pe e ingestao recusando - e a hora de abrir o Serial.
    const bool transmitindo = BACKEND_URL[0] != '\0';
    if (WiFi.status() != WL_CONNECTED) digitalWrite(PIN_LED_COMMS, LOW);
    else if (!transmitindo || lastPostOk) digitalWrite(PIN_LED_COMMS, !digitalRead(PIN_LED_COMMS));
    else digitalWrite(PIN_LED_COMMS, HIGH);
  }
  delay(2);
}
