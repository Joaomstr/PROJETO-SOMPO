#pragma once

#include <Arduino.h>
#include "telemetry.h"

/*
 * GPS em J4 (UART). O conector, a alimentacao de 3,3 V e os pinos 32/27 ja
 * existiam na PCB, reservados; o que faltava era o firmware ler.
 */
namespace gps {
void begin();
void update(uint32_t now);
const GpsSnapshot& snapshot();
}
