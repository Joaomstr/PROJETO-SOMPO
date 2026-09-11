#pragma once

#include <Arduino.h>
#include "telemetry.h"

namespace sensors {
void begin();
void update(uint32_t now);
SensorSnapshot snapshot(uint32_t now, bool resetMotionWindow = false);
bool zeroImu();
uint8_t mpuAddress();
}
