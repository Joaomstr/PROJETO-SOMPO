#include "sensors.h"

#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <DallasTemperature.h>
#include <DHT.h>
#include <OneWire.h>
#include <Wire.h>
#include <cmath>

#include "config.h"
#include "pins.h"
#include "sam_math.h"

namespace {
constexpr float GRAVITY_MS2 = 9.80665F;
constexpr uint8_t MPU_ADDR_PRIMARY = 0x68;
constexpr uint8_t MPU_ADDR_SECONDARY = 0x69;

DHT dht(pins::DHT_DATA, DHT22);
OneWire oneWire(pins::TEMP_1WIRE);
DallasTemperature oneWireTemp(&oneWire);
Adafruit_MPU6050 mpu;

SensorSnapshot current;
bool mpuPresent = false;
uint8_t activeMpuAddress = 0;
bool oneWirePending = false;
uint32_t lastMpuMs = 0;
uint32_t lastDhtMs = 0;
uint32_t lastOneWireActionMs = 0;
uint32_t lastMotorTempValidMs = 0;
uint32_t lastEnvironmentValidMs = 0;
uint32_t lastMotionValidMs = 0;
uint32_t lastPressureMs = 0;
uint32_t lastMpuHealthMs = 0;
float rollOffsetDeg = 0.0F;
float pitchOffsetDeg = 0.0F;
float lastRawRollDeg = 0.0F;
float lastRawPitchDeg = 0.0F;
float vibrationSquaredSum = 0.0F;
float impactPeakG = 0.0F;
uint32_t vibrationSamples = 0;

bool i2cAck(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

bool configureMpuAt(uint8_t address) {
  if (!i2cAck(address)) return false;
  if (!mpu.begin(address, &Wire)) return false;
  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  mpu.setGyroRange(MPU6050_RANGE_500_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  activeMpuAddress = address;
  return true;
}

bool configureMpu() {
  if (configureMpuAt(MPU_ADDR_PRIMARY)) return true;
  return configureMpuAt(MPU_ADDR_SECONDARY);
}

void serviceMpuHealth(uint32_t now) {
  if (lastMpuHealthMs != 0 && !sammath::elapsed(now, lastMpuHealthMs, 500)) return;
  lastMpuHealthMs = now;

  const bool acknowledged = activeMpuAddress != 0 && i2cAck(activeMpuAddress);
  if (mpuPresent && !acknowledged) {
    mpuPresent = false;
    activeMpuAddress = 0;
    current.motionValid = false;
    vibrationSquaredSum = 0.0F;
    vibrationSamples = 0;
    impactPeakG = 0.0F;
  }
  if (!mpuPresent) mpuPresent = configureMpu();
}

void serviceOneWire(uint32_t now) {
  if (!oneWirePending) {
    oneWireTemp.requestTemperatures();
    oneWirePending = true;
    lastOneWireActionMs = now;
    return;
  }
  if (!sammath::elapsed(now, lastOneWireActionMs, cfg::ONEWIRE_CONVERSION_MS)) return;

  const float value = oneWireTemp.getTempCByIndex(0);
  if (value != DEVICE_DISCONNECTED_C && std::isfinite(value) && value >= -55.0F && value <= 125.0F) {
    current.motorTempC = value;
    current.motorTempValid = true;
    lastMotorTempValidMs = now;
  }
  oneWirePending = false;
}

void serviceDht(uint32_t now) {
  if (lastDhtMs != 0 && !sammath::elapsed(now, lastDhtMs, cfg::DHT_INTERVAL_MS)) return;
  lastDhtMs = now;
  const float temperature = dht.readTemperature();
  const float humidity = dht.readHumidity();
  if (std::isfinite(temperature) && std::isfinite(humidity) &&
      temperature >= -40.0F && temperature <= 80.0F &&
      humidity >= 0.0F && humidity <= 100.0F) {
    current.ambientTempC = temperature;
    current.humidityPct = humidity;
    current.environmentValid = true;
    lastEnvironmentValidMs = now;
  }
}

void serviceMpu(uint32_t now) {
  serviceMpuHealth(now);
  if (!mpuPresent || !sammath::elapsed(now, lastMpuMs, cfg::IMU_INTERVAL_MS)) return;
  lastMpuMs = now;

  sensors_event_t acceleration;
  sensors_event_t gyroscope;
  sensors_event_t dieTemperature;
  mpu.getEvent(&acceleration, &gyroscope, &dieTemperature);

  const float ax = acceleration.acceleration.x;
  const float ay = acceleration.acceleration.y;
  const float az = acceleration.acceleration.z;
  if (!std::isfinite(ax) || !std::isfinite(ay) || !std::isfinite(az)) {
    current.motionValid = false;
    return;
  }

  const float accelerationG = sqrtf(ax * ax + ay * ay + az * az) / GRAVITY_MS2;
  const float dynamicG = fabsf(accelerationG - 1.0F);
  vibrationSquaredSum += dynamicG * dynamicG;
  ++vibrationSamples;
  if (dynamicG > impactPeakG) impactPeakG = dynamicG;

  lastRawRollDeg = atan2f(ay, az) * 180.0F / PI;
  lastRawPitchDeg = atan2f(-ax, sqrtf(ay * ay + az * az)) * 180.0F / PI;
  current.rollDeg = lastRawRollDeg - rollOffsetDeg;
  current.pitchDeg = lastRawPitchDeg - pitchOffsetDeg;
  current.tiltDeg = fmaxf(fabsf(current.rollDeg), fabsf(current.pitchDeg));
  current.motionValid = true;
  lastMotionValidMs = now;
}

void servicePressure(uint32_t now) {
  if (lastPressureMs != 0 && !sammath::elapsed(now, lastPressureMs, cfg::PRESSURE_INTERVAL_MS)) return;
  lastPressureMs = now;

  uint32_t sumMillivolts = 0;
  for (uint8_t i = 0; i < cfg::PRESSURE_ADC_SAMPLES; ++i) {
    sumMillivolts += analogReadMilliVolts(pins::PRESSURE_ADC);
  }
  const float adcV = (sumMillivolts / static_cast<float>(cfg::PRESSURE_ADC_SAMPLES)) / 1000.0F;
  const float sensorV = sammath::reconstructSensorVoltage(adcV, cfg::PRESSURE_DIVIDER_RATIO);

  current.pressurePinV = adcV;
  current.pressureSensorV = sensorV;
  current.pressureValid = sammath::pressureVoltageValid(
      sensorV, cfg::PRESSURE_SENSOR_MIN_V, cfg::PRESSURE_SENSOR_MAX_V);
  current.pressureBar = current.pressureValid
      ? sammath::pressureBar(sensorV, cfg::PRESSURE_SENSOR_MIN_V,
                            cfg::PRESSURE_SENSOR_MAX_V, cfg::PRESSURE_MAX_BAR)
      : NAN;
}
}

namespace sensors {
void begin() {
  Wire.begin(pins::I2C_SDA, pins::I2C_SCL);
  dht.begin();
  oneWireTemp.begin();
  oneWireTemp.setResolution(10);
  oneWireTemp.setWaitForConversion(false);
  mpuPresent = configureMpu();

  analogReadResolution(12);
  analogSetPinAttenuation(pins::PRESSURE_ADC, ADC_11db);
}

void update(uint32_t now) {
  serviceOneWire(now);
  serviceDht(now);
  serviceMpu(now);
  servicePressure(now);
}

SensorSnapshot snapshot(uint32_t now, bool resetMotionWindow) {
  if (current.motorTempValid && sammath::elapsed(now, lastMotorTempValidMs, 3500)) {
    current.motorTempValid = false;
  }
  if (current.environmentValid && sammath::elapsed(now, lastEnvironmentValidMs, 8000)) {
    current.environmentValid = false;
  }
  if (current.motionValid && sammath::elapsed(now, lastMotionValidMs, 1200)) {
    current.motionValid = false;
  }

  current.vibrationRmsG = current.motionValid && vibrationSamples > 0
      ? sqrtf(vibrationSquaredSum / vibrationSamples)
      : NAN;
  current.impactPeakG = current.motionValid ? impactPeakG : NAN;
  current.impactDetected = current.motionValid && std::isfinite(impactPeakG) &&
                           impactPeakG >= cfg::IMPACT_THRESHOLD_G;

  const SensorSnapshot result = current;
  if (resetMotionWindow) {
    vibrationSquaredSum = 0.0F;
    vibrationSamples = 0;
    impactPeakG = 0.0F;
  }
  return result;
}

bool zeroImu() {
  if (!current.motionValid) return false;
  rollOffsetDeg = lastRawRollDeg;
  pitchOffsetDeg = lastRawPitchDeg;
  return true;
}

uint8_t mpuAddress() { return activeMpuAddress; }
}
