/*
 * Simulador CAN/J1939 para a bancada SAM-001.3
 * Placa: Arduino Uno ou Nano + modulo MCP2515 com transceptor CAN.
 * Biblioteca: "MCP_CAN_lib" de Cory J. Fowler.
 *
 * ATENCAO: confira o cristal do seu modulo MCP2515.
 * Se estiver marcado 16.000, troque MCP_8MHZ por MCP_16MHZ abaixo.
 */

#include <SPI.h>
#include <mcp_can.h>

#define MCP2515_CLOCK MCP_8MHZ

constexpr uint8_t CAN_CS_PIN = 10;
constexpr uint8_t STATUS_LED_PIN = LED_BUILTIN;

constexpr unsigned long ID_EEC1 = 0x0CF00400UL;  // PGN 61444
constexpr unsigned long ID_CCVS1 = 0x18FEF100UL; // PGN 65265
constexpr unsigned long ID_HOURS = 0x18FEE500UL; // PGN 65253

MCP_CAN canController(CAN_CS_PIN);

enum class DemoMode : uint8_t { AUTO, STOPPED, MOVING, PTO };
DemoMode mode = DemoMode::AUTO;
String serialCommand;
uint32_t lastFastFrameMs = 0;
uint32_t lastHoursFrameMs = 0;
uint32_t ledOffAtMs = 0;
uint32_t sentFrames = 0;
uint32_t failedFrames = 0;
float engineHours = 1234.0F;

void putU16Le(byte* target, uint16_t value) {
  target[0] = static_cast<byte>(value & 0xFFU);
  target[1] = static_cast<byte>((value >> 8U) & 0xFFU);
}

void putU32Le(byte* target, uint32_t value) {
  target[0] = static_cast<byte>(value & 0xFFUL);
  target[1] = static_cast<byte>((value >> 8U) & 0xFFUL);
  target[2] = static_cast<byte>((value >> 16U) & 0xFFUL);
  target[3] = static_cast<byte>((value >> 24U) & 0xFFUL);
}

bool sendExtended(unsigned long id, const byte data[8]) {
  const byte status = canController.sendMsgBuf(id, 1, 8, data);
  if (status == CAN_OK) {
    ++sentFrames;
    digitalWrite(STATUS_LED_PIN, HIGH);
    ledOffAtMs = millis() + 30U;
    return true;
  }
  ++failedFrames;
  return false;
}

void currentValues(float& rpm, float& speedKmh, uint8_t& ptoState) {
  if (mode == DemoMode::STOPPED) {
    rpm = 0.0F;
    speedKmh = 0.0F;
    ptoState = 0;
    return;
  }
  if (mode == DemoMode::MOVING) {
    rpm = 1850.0F;
    speedKmh = 18.5F;
    ptoState = 0;
    return;
  }
  if (mode == DemoMode::PTO) {
    rpm = 2100.0F;
    speedKmh = 4.0F;
    ptoState = 5; // "set"
    return;
  }

  // AUTO: rampa de 0 a 30 km/h e volta, em um ciclo de 20 segundos.
  const float phase = (millis() % 20000UL) / 10000.0F;
  const float ramp = phase <= 1.0F ? phase : (2.0F - phase);
  speedKmh = ramp * 30.0F;
  rpm = 800.0F + ramp * 1700.0F;
  ptoState = ramp > 0.65F ? 5 : 0;
}

void sendFastFrames() {
  float rpm = 0.0F;
  float speedKmh = 0.0F;
  uint8_t ptoState = 0;
  currentValues(rpm, speedKmh, ptoState);

  byte eec1[8] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
  const uint16_t rpmRaw = static_cast<uint16_t>(rpm / 0.125F + 0.5F);
  putU16Le(&eec1[3], rpmRaw);
  sendExtended(ID_EEC1, eec1);

  byte ccvs1[8] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
  const uint16_t speedRaw = static_cast<uint16_t>(speedKmh * 256.0F + 0.5F);
  putU16Le(&ccvs1[1], speedRaw);
  ccvs1[6] = ptoState & 0x1FU;
  sendExtended(ID_CCVS1, ccvs1);
}

void sendHoursFrame() {
  byte hours[8] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
  const uint32_t hoursRaw = static_cast<uint32_t>(engineHours / 0.05F + 0.5F);
  putU32Le(&hours[0], hoursRaw);
  sendExtended(ID_HOURS, hours);
  engineHours += 1.0F / 3600.0F;
}

const __FlashStringHelper* modeName() {
  switch (mode) {
    case DemoMode::STOPPED: return F("PARADO");
    case DemoMode::MOVING: return F("MOVIMENTO");
    case DemoMode::PTO: return F("PTO");
    default: return F("AUTO");
  }
}

void printHelp() {
  Serial.println(F("COMANDOS: AUTO | PARADO | MOVIMENTO | PTO | STATUS | HELP"));
}

void processCommand(String command) {
  command.trim();
  command.toUpperCase();
  if (command == "AUTO") mode = DemoMode::AUTO;
  else if (command == "PARADO") mode = DemoMode::STOPPED;
  else if (command == "MOVIMENTO") mode = DemoMode::MOVING;
  else if (command == "PTO") mode = DemoMode::PTO;
  else if (command == "STATUS") {
    Serial.print(F("STATUS;MODO="));
    Serial.print(modeName());
    Serial.print(F(";ENVIADOS="));
    Serial.print(sentFrames);
    Serial.print(F(";FALHAS="));
    Serial.println(failedFrames);
    return;
  } else if (command == "HELP") {
    printHelp();
    return;
  } else if (command.length() > 0) {
    Serial.println(F("ERRO: comando desconhecido"));
    return;
  }
  Serial.print(F("OK;MODO="));
  Serial.println(modeName());
}

void serviceSerial() {
  while (Serial.available() > 0) {
    const char character = static_cast<char>(Serial.read());
    if (character == '\n' || character == '\r') {
      if (serialCommand.length() > 0) processCommand(serialCommand);
      serialCommand = "";
    } else if (serialCommand.length() < 32) {
      serialCommand += character;
    }
  }
}

void setup() {
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);
  Serial.begin(115200);
  while (!Serial && millis() < 2000) {}

  Serial.println(F("SAM-001 CAN SIM - iniciando MCP2515 em 250 kbit/s"));
  const byte status = canController.begin(MCP_ANY, CAN_250KBPS, MCP2515_CLOCK);
  if (status != CAN_OK) {
    Serial.println(F("ERRO: MCP2515 nao iniciou. Confira 5V/GND/SPI e cristal 8/16 MHz."));
    while (true) {
      digitalWrite(STATUS_LED_PIN, !digitalRead(STATUS_LED_PIN));
      delay(250);
    }
  }
  canController.setMode(MCP_NORMAL);
  Serial.println(F("OK: CAN iniciado. Modo AUTO."));
  printHelp();
}

void loop() {
  const uint32_t now = millis();
  serviceSerial();

  if (static_cast<uint32_t>(now - lastFastFrameMs) >= 100U) {
    lastFastFrameMs = now;
    sendFastFrames();
  }
  if (static_cast<uint32_t>(now - lastHoursFrameMs) >= 1000U) {
    lastHoursFrameMs = now;
    sendHoursFrame();
  }
  if (digitalRead(STATUS_LED_PIN) == HIGH && static_cast<int32_t>(now - ledOffAtMs) >= 0) {
    digitalWrite(STATUS_LED_PIN, LOW);
  }
}
