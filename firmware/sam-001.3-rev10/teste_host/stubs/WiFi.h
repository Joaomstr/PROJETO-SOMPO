#pragma once
#include "Arduino.h"
#define WL_CONNECTED 3
#define WIFI_STA 1
struct WiFiT {
  int status(){ return WL_CONNECTED; }
  int RSSI(){ return -52; }
  void mode(int){} void begin(const char*,const char*){} void disconnect(){}
  void setAutoReconnect(bool){}
} WiFi;
