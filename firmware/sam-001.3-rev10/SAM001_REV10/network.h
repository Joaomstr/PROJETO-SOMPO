#pragma once

#include <Arduino.h>
#include "telemetry.h"

namespace network {
void begin();
void update(uint32_t now);
bool connected();
bool apiConfigured();
bool lastApiOk();
int32_t rssi();
uint64_t unixTime();
void enqueue(const TelemetryPacket& packet);
uint32_t queuedPackets();
uint32_t droppedPackets();
uint32_t successCount();
String toJson(const TelemetryPacket& packet);
}
