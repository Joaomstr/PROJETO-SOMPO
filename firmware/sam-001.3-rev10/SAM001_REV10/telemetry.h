#pragma once

#include <Arduino.h>
#include <cmath>

enum class AlertLevel : uint8_t { NORMAL = 0, WARNING = 1, CRITICAL = 2 };

enum class AlertCode : uint8_t {
  NONE = 0,
  AMBIENT_TEMP_HIGH,
  MOTOR_TEMP_HIGH,
  EXCESSIVE_TILT,
  IMPACT_DETECTED,
  PRESSURE_HIGH,
  MOTOR_TEMP_SENSOR_FAULT,
  ENVIRONMENT_SENSOR_FAULT,
  MOTION_SENSOR_FAULT,
  PRESSURE_SENSOR_FAULT,
  MULTIPLE_SENSOR_FAULT
};

enum SensorFaultBit : uint8_t {
  FAULT_MOTOR_TEMP = 1U << 0,
  FAULT_ENVIRONMENT = 1U << 1,
  FAULT_MOTION = 1U << 2,
  FAULT_PRESSURE = 1U << 3
};

struct SensorSnapshot {
  bool motorTempValid = false;
  bool environmentValid = false;
  bool motionValid = false;
  bool pressureValid = false;

  float motorTempC = NAN;
  float ambientTempC = NAN;
  float humidityPct = NAN;
  float rollDeg = NAN;
  float pitchDeg = NAN;
  float tiltDeg = NAN;
  float vibrationRmsG = NAN;
  float impactPeakG = NAN;
  bool impactDetected = false;
  /* Tensao medida NO PINO, antes de desfazer o divisor. Vai crua no pacote de
   * proposito: se a razao R11/R12 estiver errada, o conserto vira um numero no
   * servidor em vez de uma regravacao da placa - e hoje ha duas fontes em
   * conflito sobre R11 (a BOM diz 10 k, o relatorio de sensores diz 12 k). */
  float pressurePinV = NAN;
  float pressureSensorV = NAN;
  float pressureBar = NAN;
};

struct CanSnapshot {
  bool driverReady = false;
  bool busOnline = false;
  bool recovering = false;
  bool engineRpmValid = false;
  bool vehicleSpeedValid = false;
  bool engineHoursValid = false;
  bool ptoGovernorStateValid = false;

  float engineRpm = NAN;
  float vehicleSpeedKmh = NAN;
  float engineHours = NAN;
  uint8_t ptoGovernorState = 31;
  uint8_t sourceAddress = 0xFF;

  uint32_t frameCount = 0;
  uint32_t lastFrameMs = 0;
  uint32_t rxQueueFullCount = 0;
  uint32_t busErrorCount = 0;
  uint32_t errorPassiveCount = 0;
  uint32_t busOffCount = 0;
  uint32_t busRecoveredCount = 0;
};

/*
 * GPS em J4. A PCB sempre teve o conector, a alimentacao e os pinos 32/27
 * reservados; ate a REV10 nenhum firmware lia. Sem isto o endpoint marca o
 * pacote como posicao_fallback e o gemeo digital EXCLUI a maquina do terreno -
 * ela some da cena e aparece na lista de "sem posicao".
 */
struct GpsSnapshot {
  bool enabled = false;
  bool hasFix = false;
  double latitude = NAN;
  double longitude = NAN;
  float altitudeM = NAN;
  float speedKnots = NAN;
  float courseDeg = NAN;
  float hdop = NAN;
  uint8_t satellites = 0;
  uint8_t fixQuality = 0;
  uint32_t bytesReceived = 0;
  uint32_t sentencesParsed = 0;
  uint32_t checksumErrors = 0;
  /* Por que nao ha posicao. Vazio quando ha. Distingue os casos que na bancada
   * parecem iguais: modulo mudo, fio trocado, baud errado, ceu encoberto. */
  const char* reason = "";
};

struct AlertSnapshot {
  bool active = false;
  AlertLevel level = AlertLevel::NORMAL;
  AlertCode code = AlertCode::NONE;
  uint8_t pulseCode = 0;
  uint8_t sensorFaultMask = 0;
  uint8_t sensorFaultCount = 0;
  bool buzzerRequested = false;
};

struct TelemetryPacket {
  uint32_t sequence = 0;
  uint32_t uptimeMs = 0;
  uint64_t timestampUnix = 0;
  SensorSnapshot sensors;
  CanSnapshot can;
  GpsSnapshot gps;
  AlertSnapshot alert;
  bool wifiConnected = false;
  bool apiConfigured = false;
  bool apiLastOk = false;
  int32_t wifiRssi = 0;
  uint32_t queuedPackets = 0;
  uint32_t droppedPackets = 0;
};

inline const char* alertLevelName(AlertLevel level) {
  switch (level) {
    case AlertLevel::WARNING: return "warning";
    case AlertLevel::CRITICAL: return "critical";
    default: return "normal";
  }
}

inline const char* alertCodeName(AlertCode code) {
  switch (code) {
    case AlertCode::AMBIENT_TEMP_HIGH: return "AMBIENT_TEMP_HIGH";
    case AlertCode::MOTOR_TEMP_HIGH: return "MOTOR_TEMP_HIGH";
    case AlertCode::EXCESSIVE_TILT: return "EXCESSIVE_TILT";
    case AlertCode::IMPACT_DETECTED: return "IMPACT_DETECTED";
    case AlertCode::PRESSURE_HIGH: return "PRESSURE_HIGH";
    case AlertCode::MOTOR_TEMP_SENSOR_FAULT: return "MOTOR_TEMP_SENSOR_FAULT";
    case AlertCode::ENVIRONMENT_SENSOR_FAULT: return "ENVIRONMENT_SENSOR_FAULT";
    case AlertCode::MOTION_SENSOR_FAULT: return "MOTION_SENSOR_FAULT";
    case AlertCode::PRESSURE_SENSOR_FAULT: return "PRESSURE_SENSOR_FAULT";
    case AlertCode::MULTIPLE_SENSOR_FAULT: return "MULTIPLE_SENSOR_FAULT";
    default: return "NONE";
  }
}
