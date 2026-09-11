#include "alerts.h"

#include <cmath>

#include "config.h"
#include "pins.h"
#include "sam_math.h"

namespace {
struct FaultTimer {
  bool tracking = false;
  uint32_t sinceMs = 0;
};

FaultTimer motorFaultTimer;
FaultTimer environmentFaultTimer;
FaultTimer motionFaultTimer;
FaultTimer pressureFaultTimer;
AlertSnapshot current;

bool ambientHigh = false;
bool motorHigh = false;
bool tiltHigh = false;
bool pressureHigh = false;
uint32_t impactLatchedUntil = 0;
uint32_t communicationPulseUntil = 0;
uint32_t buzzerTestUntil = 0;

bool beforeDeadline(uint32_t deadline, uint32_t now) {
  return static_cast<int32_t>(deadline - now) > 0;
}

bool confirmedFault(bool valid, FaultTimer& timer, uint32_t now) {
  if (valid) {
    timer.tracking = false;
    timer.sinceMs = 0;
    return false;
  }
  if (!timer.tracking) {
    timer.tracking = true;
    timer.sinceMs = now;
    return false;
  }
  return sammath::elapsed(now, timer.sinceMs, cfg::SENSOR_FAULT_CONFIRM_MS);
}

uint8_t bitCount(uint8_t value) {
  uint8_t count = 0;
  while (value != 0) {
    count += static_cast<uint8_t>(value & 1U);
    value >>= 1U;
  }
  return count;
}

uint8_t faultPulseCode(uint8_t mask) {
  if (bitCount(mask) > 1) return 5;
  if (mask & FAULT_MOTOR_TEMP) return 1;
  if (mask & FAULT_ENVIRONMENT) return 2;
  if (mask & FAULT_MOTION) return 3;
  if (mask & FAULT_PRESSURE) return 4;
  return 0;
}

bool codedPulse(uint32_t now, uint8_t count) {
  if (count == 0) return false;
  const uint32_t phase = now % cfg::ALERT_CODE_CYCLE_MS;
  const uint32_t slot = cfg::ALERT_PULSE_ON_MS + cfg::ALERT_PULSE_OFF_MS;
  if (phase >= static_cast<uint32_t>(count) * slot) return false;
  return (phase % slot) < cfg::ALERT_PULSE_ON_MS;
}

void updateHysteresis(const SensorSnapshot& sensors) {
  if (sensors.environmentValid) {
    if (!ambientHigh && sensors.ambientTempC >= cfg::AMBIENT_WARN_ON_C) ambientHigh = true;
    else if (ambientHigh && sensors.ambientTempC <= cfg::AMBIENT_WARN_OFF_C) ambientHigh = false;
  } else {
    ambientHigh = false;
  }

  if (sensors.motorTempValid) {
    if (!motorHigh && sensors.motorTempC >= cfg::MOTOR_WARN_ON_C) motorHigh = true;
    else if (motorHigh && sensors.motorTempC <= cfg::MOTOR_WARN_OFF_C) motorHigh = false;
  } else {
    motorHigh = false;
  }

  if (sensors.motionValid) {
    if (!tiltHigh && sensors.tiltDeg >= cfg::TILT_CRITICAL_ON_DEG) tiltHigh = true;
    else if (tiltHigh && sensors.tiltDeg <= cfg::TILT_CRITICAL_OFF_DEG) tiltHigh = false;
  } else {
    tiltHigh = false;
  }

  if (cfg::PRESSURE_LIMIT_ALARM_ENABLED && sensors.pressureValid) {
    pressureHigh = sensors.pressureBar >= cfg::PRESSURE_LIMIT_BAR;
  } else {
    pressureHigh = false;
  }
}

void chooseAlert(bool impactActive, uint8_t faultMask) {
  current.active = false;
  current.level = AlertLevel::NORMAL;
  current.code = AlertCode::NONE;
  current.pulseCode = 0;

  const uint8_t faults = bitCount(faultMask);
  if (faults > 1) {
    current.active = true;
    current.level = AlertLevel::CRITICAL;
    current.code = AlertCode::MULTIPLE_SENSOR_FAULT;
    current.pulseCode = 5;
  } else if (impactActive) {
    current.active = true;
    current.level = AlertLevel::CRITICAL;
    current.code = AlertCode::IMPACT_DETECTED;
    current.pulseCode = 3;
  } else if (tiltHigh) {
    current.active = true;
    current.level = AlertLevel::CRITICAL;
    current.code = AlertCode::EXCESSIVE_TILT;
    current.pulseCode = 3;
  } else if (faultMask != 0) {
    current.active = true;
    current.level = AlertLevel::WARNING;
    current.pulseCode = faultPulseCode(faultMask);
    if (faultMask & FAULT_MOTOR_TEMP) current.code = AlertCode::MOTOR_TEMP_SENSOR_FAULT;
    else if (faultMask & FAULT_ENVIRONMENT) current.code = AlertCode::ENVIRONMENT_SENSOR_FAULT;
    else if (faultMask & FAULT_MOTION) current.code = AlertCode::MOTION_SENSOR_FAULT;
    else current.code = AlertCode::PRESSURE_SENSOR_FAULT;
  } else if (pressureHigh) {
    current.active = true;
    current.level = AlertLevel::WARNING;
    current.code = AlertCode::PRESSURE_HIGH;
    current.pulseCode = 4;
  } else if (motorHigh) {
    current.active = true;
    current.level = AlertLevel::WARNING;
    current.code = AlertCode::MOTOR_TEMP_HIGH;
    current.pulseCode = 2;
  } else if (ambientHigh) {
    current.active = true;
    current.level = AlertLevel::WARNING;
    current.code = AlertCode::AMBIENT_TEMP_HIGH;
    current.pulseCode = 1;
  }

  current.buzzerRequested = current.active;
}

void applyOutputs(uint32_t now) {
  // LED do sistema: heartbeat lento.
  digitalWrite(pins::LED_SYSTEM, ((now / 500U) % 2U) ? HIGH : LOW);

  // LED de sensores: aceso quando normal; codigo de pulsos quando ha alerta/falha.
  digitalWrite(pins::LED_SENSOR,
               current.active ? (codedPulse(now, current.pulseCode) ? HIGH : LOW) : HIGH);

  // LED de comunicacao: somente pulsos de atividade real (CAN recebido ou POST aceito).
  digitalWrite(pins::LED_COMM, beforeDeadline(communicationPulseUntil, now) ? HIGH : LOW);

  bool alertLedOn = false;
  if (current.level == AlertLevel::WARNING) alertLedOn = ((now / 500U) % 2U) != 0;
  if (current.level == AlertLevel::CRITICAL) alertLedOn = ((now / 150U) % 2U) != 0;
  digitalWrite(pins::LED_ALERT, alertLedOn ? HIGH : LOW);

  const bool testActive = beforeDeadline(buzzerTestUntil, now);
  const bool alarmPulse = current.buzzerRequested && codedPulse(now, current.pulseCode);
  digitalWrite(pins::BUZZER, (testActive || alarmPulse) ? HIGH : LOW);
}
}

namespace alerts {
void begin() {
  pinMode(pins::LED_SYSTEM, OUTPUT);
  pinMode(pins::LED_SENSOR, OUTPUT);
  pinMode(pins::LED_COMM, OUTPUT);
  pinMode(pins::LED_ALERT, OUTPUT);
  pinMode(pins::BUZZER, OUTPUT);

  digitalWrite(pins::LED_SYSTEM, LOW);
  digitalWrite(pins::LED_SENSOR, LOW);
  digitalWrite(pins::LED_COMM, LOW);
  digitalWrite(pins::LED_ALERT, LOW);
  digitalWrite(pins::BUZZER, LOW);
}

void update(uint32_t now, const SensorSnapshot& sensors) {
  updateHysteresis(sensors);
  if (sensors.impactDetected) impactLatchedUntil = now + cfg::IMPACT_LATCH_MS;
  const bool impactActive = beforeDeadline(impactLatchedUntil, now);

  uint8_t faultMask = 0;
  if (now >= cfg::ALERT_STARTUP_GRACE_MS) {
    if (confirmedFault(sensors.motorTempValid, motorFaultTimer, now)) faultMask |= FAULT_MOTOR_TEMP;
    if (confirmedFault(sensors.environmentValid, environmentFaultTimer, now)) faultMask |= FAULT_ENVIRONMENT;
    if (confirmedFault(sensors.motionValid, motionFaultTimer, now)) faultMask |= FAULT_MOTION;
    if (confirmedFault(sensors.pressureValid, pressureFaultTimer, now)) faultMask |= FAULT_PRESSURE;
  }

  current.sensorFaultMask = faultMask;
  current.sensorFaultCount = bitCount(faultMask);
  chooseAlert(impactActive, faultMask);
  applyOutputs(now);
}

AlertSnapshot snapshot() { return current; }

void pulseCommunication(uint32_t now) {
  communicationPulseUntil = now + 100U;
}

void testBuzzer(uint32_t now, uint32_t durationMs) {
  buzzerTestUntil = now + durationMs;
}
}
