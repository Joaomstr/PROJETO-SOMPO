#pragma once

#include <cmath>
#include <cstdint>
#include <climits>

namespace sam001 {

inline float adcVoltage(int raw, float fullScale = 3.3f, int adcMax = 4095) {
  if (raw < 0) raw = 0;
  if (raw > adcMax) raw = adcMax;
  return (static_cast<float>(raw) * fullScale) / static_cast<float>(adcMax);
}

inline float pressureInputVoltage(int raw, float dividerGain) {
  return adcVoltage(raw) * dividerGain;
}

inline float vectorMagnitude(float x, float y, float z) {
  return std::sqrt(x * x + y * y + z * z);
}

inline float tiltDegrees(float ax, float ay, float az) {
  constexpr float RAD_TO_DEG_F = 57.2957795131f;
  return std::atan2(std::sqrt(ax * ax + ay * ay), std::fabs(az)) * RAD_TO_DEG_F;
}

inline float vibrationG(float ax, float ay, float az) {
  return std::fabs(vectorMagnitude(ax, ay, az) - 1.0f);
}

inline int16_t centiUnits(float value) {
  if (!std::isfinite(value)) return INT16_MIN;
  if (value > 327.67f) value = 327.67f;
  if (value < -327.67f) value = -327.67f;
  return static_cast<int16_t>(std::lround(value * 100.0f));
}

}  // namespace sam001
