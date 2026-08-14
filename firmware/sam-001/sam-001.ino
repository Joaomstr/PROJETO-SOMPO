/* =====================================================================
 * SAM-001 · SOMPO AGRI MONITOR
 * Firmware de campo — ESP32-DEVKITM-1
 *
 * O que este firmware faz:
 *   1. lê os sensores do trator (motor, hidráulico, chassi, cabine);
 *   2. lê o barramento CAN da ECU (RPM, carga, combustível, horímetro, DTC);
 *   3. lê a posição pelo GPS NEO-6M;
 *   4. calcula um score LOCAL só para acionar buzzer/LED sem depender da rede;
 *   5. envia tudo por Wi-Fi para POST /api/public/telemetria;
 *   6. usa a resposta do servidor (que enxerga clima e geofences) como veredito
 *      final do alerta — o score local é apenas a rede de segurança offline.
 *
 * IMPORTANTE: o ESP32 não fala com o banco de dados. Ele não guarda nenhuma
 * credencial de banco — só o token do próprio dispositivo. Se alguém abrir a
 * caixa no trator, não leva acesso a nada além deste rastreador, que pode ser
 * revogado em /dispositivos.
 *
 * Bibliotecas (Gerenciador de Bibliotecas do Arduino IDE):
 *   - DHT sensor library for ESPx  (beegee_tokyo)   → DHTesp
 *   - OneWire (Paul Stoffregen) + DallasTemperature (Miles Burton)
 *   - Adafruit MPU6050 + Adafruit Unified Sensor
 *   - TinyGPSPlus (Mikal Hart)
 *   O driver TWAI (CAN) já vem no core ESP32 — não precisa instalar nada.
 * ===================================================================== */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <DHTesp.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <TinyGPSPlus.h>
#include "driver/twai.h"

// =====================================================================
// 1. CONFIGURAÇÃO — é só isto que muda de um trator para outro
// =====================================================================

const char* WIFI_SSID  = "Wokwi-GUEST";   // no Wokwi use "Wokwi-GUEST" com senha ""
const char* WIFI_SENHA = "";

// Endereço do sistema (sem barra no final).
const char* SERVIDOR = "https://projeto-sompo.vercel.app";

// Gerados em /provisionamento. O token aparece UMA única vez — copie na hora.
const char* DEVICE_ID = "SAM-001";
const char* TOKEN     = "agr_cole_seu_token_aqui";

const char* FIRMWARE_VERSAO = "2.0.0";

// Intervalo entre envios. 30 s é o padrão de campo; no teste de bancada
// pode baixar para 5000, mas não deixe abaixo disso em produção.
const unsigned long INTERVALO_ENVIO_MS = 30000;

// A ECU do trator tem CAN? Em bancada, deixe false para não travar esperando quadro.
const bool CAN_HABILITADO = false;

// =====================================================================
// 2. PINAGEM SAM-001
//    ADC apenas em GPIO34/35 (ADC1): o ADC2 do ESP32 não funciona com
//    Wi-Fi ligado, e este firmware vive conectado.
// =====================================================================

#define PIN_DS18B20     4    // J1 — temperatura do motor (pull-up 4k7)
#define PIN_DHT22       27   // J3 — temperatura/umidade ambiente (pull-up 10k)
#define SDA_PIN         21   // J2 (MPU6050) e J6 (expansão)
#define SCL_PIN         22
#define PIN_GPS_RX      16   // J4 — recebe o TX do NEO-6M
#define PIN_GPS_TX      17   // J4 — vai para o RX do NEO-6M
#define PIN_PRESSAO     34   // J5 — sensor 0–10 bar (via divisor resistivo)
#define PIN_VIN_SENSE   35   // leitura da alimentação 12–24 V (via divisor)
#define PIN_CAN_TX      5    // SN65HVD230
#define PIN_CAN_RX      18

#define LED_ESP32       13
#define LED_SENSORES    14
#define LED_COM         26
#define LED_ALERTA      33
#define BUZZER_PIN      25   // via 2N2222

// Divisores resistivos — ajuste se mudar os resistores da PCB.
// Pressão: sensor industrial entrega 0,5–4,5 V; o ESP32 lê no máximo 3,3 V.
//   R1 = 10 kΩ (série) / R2 = 20 kΩ (para GND)  →  fator 0,667
const float DIVISOR_PRESSAO = 0.667f;
// Alimentação: 24 V precisa cair para ~3,1 V.
//   R1 = 100 kΩ / R2 = 15 kΩ  →  fator 0,130
const float DIVISOR_VIN = 0.130f;

const float GRAVIDADE = 9.80665f;

// =====================================================================
// 3. OBJETOS
// =====================================================================

DHTesp dht;
OneWire oneWire(PIN_DS18B20);
DallasTemperature ds18b20(&oneWire);
Adafruit_MPU6050 mpu;
TinyGPSPlus gps;
HardwareSerial serialGPS(2);

bool mpuOk = false;
bool canOk = false;
unsigned long ultimoEnvio = 0;

// Leituras do CAN (persistem entre ciclos: a ECU não repete tudo a cada quadro)
float canRpm            = NAN;
float canCargaPct       = NAN;
float canCombustivelPct = NAN;
float canHorasMotor     = NAN;
String canDtc           = "";

// =====================================================================
// 4. SETUP
// =====================================================================

void setup() {
  Serial.begin(115200);
  delay(200);

  pinMode(LED_ESP32, OUTPUT);
  pinMode(LED_SENSORES, OUTPUT);
  pinMode(LED_COM, OUTPUT);
  pinMode(LED_ALERTA, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  digitalWrite(LED_ESP32, HIGH);     // placa viva
  digitalWrite(LED_SENSORES, LOW);
  digitalWrite(LED_COM, LOW);        // só acende quando o Wi-Fi conectar de fato
  digitalWrite(LED_ALERTA, LOW);

  Serial.println();
  Serial.println("=========================================");
  Serial.println("     SOMPO AGRI MONITOR - SAM-001");
  Serial.print  ("     firmware ");
  Serial.println(FIRMWARE_VERSAO);
  Serial.println("=========================================");

  dht.setup(PIN_DHT22, DHTesp::DHT22);
  ds18b20.begin();
  serialGPS.begin(9600, SERIAL_8N1, PIN_GPS_RX, PIN_GPS_TX);
  Wire.begin(SDA_PIN, SCL_PIN);

  if (mpu.begin()) {
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
    mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
    mpuOk = true;
  } else {
    // Falha de sensor não derruba o rastreador: ele segue enviando o que tem,
    // e o servidor marca a avaliação como degradada por falta desse bloco.
    Serial.println("AVISO: MPU6050 nao encontrado — seguindo sem vibracao/inclinacao.");
  }
  digitalWrite(LED_SENSORES, mpuOk ? HIGH : LOW);

  if (CAN_HABILITADO) iniciarCAN();
  conectarWiFi();

  Serial.println("Sistema iniciado.");
  Serial.println();
}

// =====================================================================
// 5. REDE
// =====================================================================

void conectarWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Conectando ao Wi-Fi ");
  Serial.print(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_SENHA);

  unsigned long inicio = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - inicio < 20000) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();

  bool conectado = (WiFi.status() == WL_CONNECTED);
  digitalWrite(LED_COM, conectado ? HIGH : LOW);

  if (conectado) {
    Serial.print("Conectado. IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Sem Wi-Fi. O rastreador continua medindo e alertando localmente.");
  }
}

// =====================================================================
// 6. BARRAMENTO CAN (J1939 — 250 kbit/s)
//    Os PGNs abaixo são o padrão J1939. Se a ECU do trator usar outro
//    mapeamento, é aqui que se ajusta.
// =====================================================================

void iniciarCAN() {
  twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT(
      (gpio_num_t)PIN_CAN_TX, (gpio_num_t)PIN_CAN_RX, TWAI_MODE_LISTEN_ONLY);
  twai_timing_config_t t = TWAI_TIMING_CONFIG_250KBITS();
  twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();

  if (twai_driver_install(&g, &t, &f) == ESP_OK && twai_start() == ESP_OK) {
    canOk = true;
    Serial.println("CAN: barramento em modo escuta (250 kbit/s).");
  } else {
    Serial.println("AVISO: falha ao iniciar o barramento CAN.");
  }
}

void lerCAN() {
  if (!canOk) return;

  twai_message_t msg;
  // Drena o que chegou desde o ciclo anterior, sem bloquear.
  for (int i = 0; i < 60 && twai_receive(&msg, 0) == ESP_OK; i++) {
    if (!msg.extd) continue;
    uint32_t pgn = (msg.identifier >> 8) & 0x1FFFF;

    switch (pgn) {
      case 0xF004:  // EEC1 — rotação do motor (bytes 4-5, 0,125 rpm/bit)
        if (msg.data_length_code >= 5)
          canRpm = ((msg.data[4] << 8) | msg.data[3]) * 0.125f;
        break;

      case 0xF003:  // EEC2 — carga do motor (byte 3, 1 %/bit)
        if (msg.data_length_code >= 3) canCargaPct = msg.data[2];
        break;

      case 0xFEFC:  // Fluidos — nível de combustível (byte 2, 0,4 %/bit)
        if (msg.data_length_code >= 2) canCombustivelPct = msg.data[1] * 0.4f;
        break;

      case 0xFEE5:  // Horímetro total do motor (bytes 1-4, 0,05 h/bit)
        if (msg.data_length_code >= 4) {
          uint32_t bruto = ((uint32_t)msg.data[3] << 24) | ((uint32_t)msg.data[2] << 16) |
                           ((uint32_t)msg.data[1] << 8)  |  (uint32_t)msg.data[0];
          canHorasMotor = bruto * 0.05f;
        }
        break;

      case 0xFECA: {  // DM1 — código de falha ativo (SPN + FMI)
        if (msg.data_length_code >= 6) {
          uint32_t spn = ((uint32_t)(msg.data[4] & 0xE0) << 11) |
                         ((uint32_t)msg.data[3] << 8) | msg.data[2];
          uint8_t  fmi = msg.data[4] & 0x1F;
          canDtc = (spn > 0) ? ("SPN" + String(spn) + "-FMI" + String(fmi)) : "";
        }
        break;
      }
      default: break;
    }
  }
}

// =====================================================================
// 7. LEITURA DOS SENSORES
// =====================================================================

float lerPressaoBar() {
  // Média de 8 amostras: o circuito hidráulico pulsa e uma leitura solta mente.
  uint32_t soma = 0;
  for (int i = 0; i < 8; i++) { soma += analogReadMilliVolts(PIN_PRESSAO); delay(2); }
  float vAdc = (soma / 8.0f) / 1000.0f;
  float vSensor = vAdc / DIVISOR_PRESSAO;       // desfaz o divisor resistivo
  float bar = (vSensor - 0.5f) / 4.0f * 10.0f;  // 0,5 V = 0 bar · 4,5 V = 10 bar
  if (bar < 0) bar = 0;
  return bar;
}

float lerTensaoAlimentacao() {
  return (analogReadMilliVolts(PIN_VIN_SENSE) / 1000.0f) / DIVISOR_VIN;
}

/**
 * Vibração e inclinação a partir do MPU6050.
 *
 * Cuidado que vale o comentário: a magnitude horizontal crua (sqrt(ax²+ay²))
 * NÃO é vibração — um trator parado numa rampa registra "vibração" alta só
 * porque a gravidade se projeta nos eixos X/Y. Aqui separamos as duas coisas:
 *   - inclinação = ângulo do chassi em relação à vertical (risco de tombamento);
 *   - vibração   = quanto a aceleração TOTAL foge de 1 g (o que de fato sacode).
 */
void lerMPU(float& vibracaoG, float& inclinacaoGraus) {
  vibracaoG = 0;
  inclinacaoGraus = 0;
  if (!mpuOk) return;

  const int AMOSTRAS = 20;
  float picoVib = 0, somaRoll = 0, somaPitch = 0;

  for (int i = 0; i < AMOSTRAS; i++) {
    sensors_event_t a, g, t;
    mpu.getEvent(&a, &g, &t);

    float ax = a.acceleration.x, ay = a.acceleration.y, az = a.acceleration.z;
    float modulo = sqrtf(ax * ax + ay * ay + az * az);

    float desvio = fabsf(modulo - GRAVIDADE) / GRAVIDADE;  // em g
    if (desvio > picoVib) picoVib = desvio;

    somaRoll  += atan2f(ay, az) * 180.0f / PI;
    somaPitch += atan2f(-ax, sqrtf(ay * ay + az * az)) * 180.0f / PI;
    delay(5);
  }

  vibracaoG = picoVib;
  float roll  = fabsf(somaRoll  / AMOSTRAS);
  float pitch = fabsf(somaPitch / AMOSTRAS);
  inclinacaoGraus = (roll > pitch) ? roll : pitch;  // o pior dos dois eixos
}

void alimentarGPS() {
  // O NEO-6M fala sozinho o tempo todo; consumimos o que chegou no buffer.
  while (serialGPS.available() > 0) gps.encode(serialGPS.read());
}

// =====================================================================
// 8. SCORE LOCAL (rede de segurança)
//    Proposital e assumidamente mais simples que o do servidor: aqui não
//    há clima nem geofence. Serve para o buzzer tocar mesmo sem Wi-Fi.
// =====================================================================

int scoreLocal(float tMotor, float pressao, float vibG, float incl, float tAmb) {
  int s = 0;
  if (!isnan(tMotor)) { if (tMotor > 95)  s += 25; if (tMotor > 105) s += 25; }
  if (!isnan(pressao)) { if (pressao < 2.5f) s += 30; if (pressao > 7.5f) s += 15; }
  if (incl > 12) s += 20;
  if (incl > 20) s += 25;
  if (vibG > 0.8f) s += 15;
  if (!isnan(tAmb) && tAmb > 40) s += 5;
  if (canDtc.length() > 0) s += 20;
  return (s > 100) ? 100 : s;
}

String classificar(int score) {
  if (score < 30) return "NORMAL";
  if (score < 70) return "ATENCAO";
  return "CRITICO";
}

// =====================================================================
// 9. ENVIO
// =====================================================================

void anexar(String& url, const char* chave, float valor, int casas = 2) {
  if (isnan(valor)) return;   // sensor sem leitura NÃO vira zero
  url += "&" + String(chave) + "=" + String(valor, casas);
}

bool enviarTelemetria(float tMotor, float tAmb, float umid, float pressao,
                      float vibG, float incl, int scoreDisp, String classe) {
  if (WiFi.status() != WL_CONNECTED) return false;

  String url = String(SERVIDOR) + "/api/public/telemetria";
  url += "?id=" + String(DEVICE_ID);
  url += "&fw=" + String(FIRMWARE_VERSAO);

  // ---- posição (só se o GPS tiver fix; sem fix o servidor usa a sede da fazenda) ----
  if (gps.location.isValid()) {
    url += "&lat=" + String(gps.location.lat(), 6);
    url += "&lon=" + String(gps.location.lng(), 6);
    url += "&fix=1";
    if (gps.speed.isValid())      url += "&vel="      + String(gps.speed.kmph(), 1);
    if (gps.course.isValid())     url += "&bearing="  + String(gps.course.deg(), 0);
    if (gps.altitude.isValid())   url += "&altitude=" + String(gps.altitude.meters(), 0);
    if (gps.satellites.isValid()) url += "&sat="      + String(gps.satellites.value());
    if (gps.hdop.isValid())       url += "&hdop="     + String(gps.hdop.hdop(), 1);
  } else {
    url += "&fix=0";
  }

  // ---- sensores do equipamento ----
  anexar(url, "tmotor",  tMotor, 1);
  anexar(url, "tamb",    tAmb, 1);
  anexar(url, "umid",    umid, 1);
  anexar(url, "pressao", pressao, 2);
  anexar(url, "vib",     vibG * GRAVIDADE, 3);   // o servidor aceita m/s² e converte
  anexar(url, "incl",    incl, 1);

  // ---- barramento CAN ----
  anexar(url, "rpm",    canRpm, 0);
  anexar(url, "carga",  canCargaPct, 0);
  anexar(url, "comb",   canCombustivelPct, 0);
  anexar(url, "hmotor", canHorasMotor, 1);
  if (canDtc.length() > 0) url += "&dtc=" + canDtc;

  // ---- dispositivo ----
  anexar(url, "vbat", lerTensaoAlimentacao(), 2);
  url += "&rssi="       + String(WiFi.RSSI());
  url += "&score_disp=" + String(scoreDisp);
  url += "&classe="     + classe;
  if (gps.time.isValid() && gps.date.isValid()) url += "&timestamp=" + String(unixDoGPS());

  WiFiClientSecure cliente;
  // Sem validação de certificado: o token no header é o que autentica o
  // dispositivo, e o ESP32 não tem relógio confiável para validar cadeia TLS.
  // Para produção com dado sensível, embutir o certificado raiz aqui.
  cliente.setInsecure();

  HTTPClient http;
  http.setTimeout(12000);
  if (!http.begin(cliente, url)) {
    Serial.println("HTTP: falha ao montar a requisicao.");
    return false;
  }
  // O token vai no header, não na URL: assim ele não aparece em log de proxy.
  http.addHeader("Authorization", String("Bearer ") + TOKEN);

  int codigo = http.POST("");
  String resposta = http.getString();
  http.end();

  Serial.print("HTTP ");
  Serial.print(codigo);
  Serial.print(" -> ");
  Serial.println(resposta);

  if (codigo == 200) {
    // O veredito do servidor manda: ele viu chuva, solo e proximidade de água.
    if (resposta.indexOf("\"faixa\":\"critico\"") >= 0 || resposta.indexOf("\"faixa\":\"alto\"") >= 0) {
      acionarAlerta(true);
    } else {
      acionarAlerta(false);
    }
    return true;
  }
  return false;
}

unsigned long unixDoGPS() {
  // Conversão simples de data/hora UTC do GPS para epoch.
  struct tm t = {};
  t.tm_year = gps.date.year() - 1900;
  t.tm_mon  = gps.date.month() - 1;
  t.tm_mday = gps.date.day();
  t.tm_hour = gps.time.hour();
  t.tm_min  = gps.time.minute();
  t.tm_sec  = gps.time.second();
  return (unsigned long)(mktime(&t));
}

void acionarAlerta(bool ligado) {
  digitalWrite(LED_ALERTA, ligado ? HIGH : LOW);
  if (ligado) tone(BUZZER_PIN, 1000, 300);
  else noTone(BUZZER_PIN);
}

// =====================================================================
// 10. LOOP
// =====================================================================

void loop() {
  alimentarGPS();   // precisa rodar sempre, não só na hora do envio
  lerCAN();

  if (millis() - ultimoEnvio < INTERVALO_ENVIO_MS) return;
  ultimoEnvio = millis();

  if (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED_COM, LOW);
    conectarWiFi();
  }

  ds18b20.requestTemperatures();
  float tMotor = ds18b20.getTempCByIndex(0);
  if (tMotor <= -100) tMotor = NAN;            // DS18B20 desconectado

  TempAndHumidity amb = dht.getTempAndHumidity();
  float tAmb = (dht.getStatus() == DHTesp::ERROR_NONE) ? amb.temperature : NAN;
  float umid = (dht.getStatus() == DHTesp::ERROR_NONE) ? amb.humidity    : NAN;

  float vibG = 0, incl = 0;
  lerMPU(vibG, incl);

  float pressao = lerPressaoBar();

  int score = scoreLocal(tMotor, pressao, vibG, incl, tAmb);
  String classe = classificar(score);

  // Alerta local imediato: não espera a resposta do servidor para avisar o
  // condutor. Se houver rede, a resposta do servidor corrige o veredito.
  if (score >= 70) acionarAlerta(true);

  Serial.println("-----------------------------------------");
  Serial.print("SAM-001 | "); Serial.println(DEVICE_ID);
  Serial.print("Motor: ");      Serial.print(tMotor, 1);  Serial.println(" C");
  Serial.print("Ambiente: ");   Serial.print(tAmb, 1);    Serial.print(" C / "); Serial.print(umid, 1); Serial.println(" %");
  Serial.print("Pressao: ");    Serial.print(pressao, 2); Serial.println(" bar");
  Serial.print("Vibracao: ");   Serial.print(vibG, 3);    Serial.println(" g");
  Serial.print("Inclinacao: "); Serial.print(incl, 1);    Serial.println(" graus");
  if (!isnan(canRpm))  { Serial.print("RPM (CAN): "); Serial.println(canRpm, 0); }
  if (canDtc.length()) { Serial.print("DTC (CAN): "); Serial.println(canDtc); }
  if (gps.location.isValid()) {
    Serial.print("GPS: "); Serial.print(gps.location.lat(), 6);
    Serial.print(", ");    Serial.println(gps.location.lng(), 6);
  } else {
    Serial.print("GPS: sem fix ("); Serial.print(gps.satellites.value()); Serial.println(" satelites)");
  }
  Serial.print("Score local: "); Serial.print(score); Serial.print("/100 · "); Serial.println(classe);

  bool enviado = enviarTelemetria(tMotor, tAmb, umid, pressao, vibG, incl, score, classe);
  digitalWrite(LED_COM, enviado ? HIGH : LOW);
}
