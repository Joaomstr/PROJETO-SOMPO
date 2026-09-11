#pragma once

#include <Arduino.h>
#include "telemetry.h"

namespace canbus {
bool begin();
void update(uint32_t now);
CanSnapshot snapshot(uint32_t now);
}
