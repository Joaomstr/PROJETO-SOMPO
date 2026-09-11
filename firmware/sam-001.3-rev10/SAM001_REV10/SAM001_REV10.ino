/*
 * SAM-001.3 REV10 - firmware fisico para Arduino IDE
 *
 * PCB confirmada:
 *   J1 MY18E20/1-Wire, J2 MPU6050, J3 DHT22, J5 SEN0257,
 *   U4 SN65HVD230/J7 CAN e quatro LEDs de diagnostico.
 *
 * J4 passou a ser usado: GPS NMEA por UART, que e o que poe a maquina no lugar
 * certo do gemeo digital. Sem posicao real o endpoint cai na sede da fazenda e a
 * maquina some da cena 3D.
 */

#include "alerts.h"
#include "can_reader.h"
#include "config.h"
#include "gps.h"
#include "network.h"
#include "pins.h"
#include "sam_math.h"
#include "sensors.h"
#include "telemetry.h"

namespace {
uint32_t sequenceNumber = 0;
uint32_t lastTelemetryMs = 0;
uint32_t previousCanFrameCount = 0;
uint32_t previousApiSuccessCount = 0;
String serialCommand;

SensorSnapshot sensorData;
CanSnapshot canData;
AlertSnapshot alertData;

TelemetryPacket makePacket(uint32_t now) {
  TelemetryPacket packet;
  packet.sequence = ++sequenceNumber;
  packet.uptimeMs = now;
  packet.timestampUnix = network::unixTime();
  packet.sensors = sensorData;
  packet.can = canData;
  packet.gps = gps::snapshot();
  packet.alert = alertData;
  packet.wifiConnected = network::connected();
  packet.apiConfigured = network::apiConfigured();
  packet.apiLastOk = network::lastApiOk();
  packet.wifiRssi = network::rssi();
  packet.queuedPackets = network::queuedPackets();
  packet.droppedPackets = network::droppedPackets();
  return packet;
}

void printPinout() {
  Serial.println("PINOS;J1_DATA=GPIO4;J2_SDA=GPIO21;J2_SCL=GPIO22;J3_DATA=GPIO23;J5_ADC=GPIO34");
  Serial.println("PINOS;CAN_TX=GPIO19;CAN_RX=GPIO18;BUZZER=GPIO25;LEDS=13,14,26,33;J4_GPS_TX=32;J4_GPS_RX=27");
}

void printStatus() {
  Serial.printf(
      "STATUS;MOTOR=%s,%.2fC;DHT=%s,%.2fC,%.1f%%;MPU=%s,ROLL=%.2f,PITCH=%.2f;PRESSAO=%s,%.2fbar;CAN=%s,FRAMES=%lu;WIFI=%s;API=%s;ALERTA=%s/%s\n",
      sensorData.motorTempValid ? "OK" : "FALHA", sensorData.motorTempC,
      sensorData.environmentValid ? "OK" : "FALHA", sensorData.ambientTempC,
      sensorData.humidityPct,
      sensorData.motionValid ? "OK" : "FALHA", sensorData.rollDeg, sensorData.pitchDeg,
      sensorData.pressureValid ? "OK" : "FALHA", sensorData.pressureBar,
      canData.busOnline ? "ONLINE" : "OFF", static_cast<unsigned long>(canData.frameCount),
      network::connected() ? "OK" : "OFF",
      !network::apiConfigured() ? "DESATIVADA" : (network::lastApiOk() ? "OK" : "SEM_RESPOSTA"),
      alertLevelName(alertData.level), alertCodeName(alertData.code));
}

void printHelp() {
  Serial.println("COMANDOS;STATUS|JSON|ZERO_IMU|BUZZER_TEST|PINOS|HELP");
}

void processCommand(String command, uint32_t now) {
  command.trim();
  command.toUpperCase();

  if (command == "STATUS") {
    printStatus();
  } else if (command == "JSON") {
    Serial.println(network::toJson(makePacket(now)));
  } else if (command == "ZERO_IMU") {
    Serial.println(sensors::zeroImu() ? "OK;ZERO_IMU" : "ERRO;MPU_SEM_LEITURA_VALIDA");
  } else if (command == "BUZZER_TEST") {
    alerts::testBuzzer(now);
    Serial.println("OK;BUZZER_TEST");
  } else if (command == "PINOS") {
    printPinout();
  } else if (command == "HELP") {
    printHelp();
  } else if (command.length() > 0) {
    Serial.println("ERRO;COMANDO_DESCONHECIDO;DIGITE=HELP");
  }
}

void serviceSerial(uint32_t now) {
  while (Serial.available() > 0) {
    const char character = static_cast<char>(Serial.read());
    if (character == '\n' || character == '\r') {
      if (serialCommand.length() > 0) processCommand(serialCommand, now);
      serialCommand = "";
    } else if (serialCommand.length() < 64) {
      serialCommand += character;
    }
  }
}
}

void setup() {
  alerts::begin();
  Serial.begin(cfg::SERIAL_BAUD);
  delay(150);

  Serial.println();
  Serial.printf("BOOT;%s;FW=%s\n", cfg::DEVICE_ID, cfg::FIRMWARE_VERSION);
  printPinout();

  sensors::begin();
  gps::begin();
  const bool canStarted = canbus::begin();
  network::begin();

  Serial.printf("INIT;MPU_ENDERECO=0x%02X;CAN=%s;%ukbps;MODO=%s;WIFI=%s;GPS=%s;PERFIL=%s\n",
                sensors::mpuAddress(), canStarted ? "OK" : "FALHA",
                cfg::CAN_BITRATE_KBPS, cfg::CAN_LISTEN_ONLY ? "LISTEN_ONLY" : "NORMAL_ACK",
                cfg::WIFI_SSID[0] == '\0' ? "DESATIVADO" : "CONFIGURADO",
                SAM_GPS_ENABLED ? "J4_UART" : "DESLIGADO", cfg::PROFILE);
  printHelp();
}

void loop() {
  const uint32_t now = millis();

  sensors::update(now);
  gps::update(now);
  canbus::update(now);
  network::update(now);

  sensorData = sensors::snapshot(now);
  canData = canbus::snapshot(now);
  alerts::update(now, sensorData);
  alertData = alerts::snapshot();

  if (canData.frameCount != previousCanFrameCount) {
    previousCanFrameCount = canData.frameCount;
    alerts::pulseCommunication(now);
  }

  const uint32_t apiSuccesses = network::successCount();
  if (apiSuccesses != previousApiSuccessCount) {
    previousApiSuccessCount = apiSuccesses;
    alerts::pulseCommunication(now);
  }

  serviceSerial(now);

  if (lastTelemetryMs == 0 || sammath::elapsed(now, lastTelemetryMs, cfg::TELEMETRY_INTERVAL_MS)) {
    lastTelemetryMs = now;
    sensorData = sensors::snapshot(now, true);
    alerts::update(now, sensorData);
    alertData = alerts::snapshot();

    const TelemetryPacket packet = makePacket(now);
    const String json = network::toJson(packet);
    Serial.println(json);
    network::enqueue(packet);
  }

  delay(1);
}
