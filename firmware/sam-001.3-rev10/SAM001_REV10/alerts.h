#pragma once

#include <Arduino.h>
#include "telemetry.h"

namespace alerts {
void begin();
void update(uint32_t now, const SensorSnapshot& sensors);
AlertSnapshot snapshot();
void pulseCommunication(uint32_t now);
void testBuzzer(uint32_t now, uint32_t durationMs = 800);
}
