#pragma once

#include <cmath>
#include <cstdint>

namespace sammath {
inline bool elapsed(uint32_t now, uint32_t before, uint32_t period) {
  return static_cast<uint32_t>(now - before) >= period;
}

inline float clampf(float value, float low, float high) {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

inline float reconstructSensorVoltage(float adcVoltage, float dividerRatio) {
  return dividerRatio > 0.0F ? adcVoltage / dividerRatio : NAN;
}

inline bool pressureVoltageValid(float sensorV, float minV, float maxV, float tolerance = 0.20F) {
  return std::isfinite(sensorV) && sensorV >= minV - tolerance && sensorV <= maxV + tolerance;
}

inline float pressureBar(float sensorV, float minV, float maxV, float maxBar) {
  if (!(maxV > minV) || !(maxBar > 0.0F) || !std::isfinite(sensorV)) return NAN;
  return clampf((sensorV - minV) / (maxV - minV) * maxBar, 0.0F, maxBar);
}

inline uint16_t u16le(const uint8_t* p) {
  return static_cast<uint16_t>(p[0]) | (static_cast<uint16_t>(p[1]) << 8U);
}

inline uint32_t u32le(const uint8_t* p) {
  return static_cast<uint32_t>(p[0]) |
         (static_cast<uint32_t>(p[1]) << 8U) |
         (static_cast<uint32_t>(p[2]) << 16U) |
         (static_cast<uint32_t>(p[3]) << 24U);
}

inline uint32_t j1939Pgn(uint32_t id) {
  const uint8_t pf = static_cast<uint8_t>((id >> 16U) & 0xFFU);
  uint32_t pgn = (id >> 8U) & 0x3FFFFU;
  if (pf < 240U) pgn &= 0x3FF00U;
  return pgn;
}

inline uint8_t j1939SourceAddress(uint32_t id) {
  return static_cast<uint8_t>(id & 0xFFU);
}

inline bool decodeEngineRpm(const uint8_t data[8], float& rpm) {
  const uint16_t raw = u16le(&data[3]);
  if (raw > 0xFAFFU) return false;
  rpm = raw * 0.125F;
  return true;
}

inline bool decodeVehicleSpeed(const uint8_t data[8], float& kmh) {
  const uint16_t raw = u16le(&data[1]);
  if (raw > 0xFAFFU) return false;
  kmh = raw / 256.0F;
  return true;
}

inline bool decodeEngineHours(const uint8_t data[8], float& hours) {
  const uint32_t raw = u32le(&data[0]);
  if (raw > 0xFAFFFFFFUL) return false;
  hours = raw * 0.05F;
  return true;
}

inline bool decodePtoGovernorState(const uint8_t data[8], uint8_t& state) {
  state = data[6] & 0x1FU;
  return state <= 17U;
}
}
