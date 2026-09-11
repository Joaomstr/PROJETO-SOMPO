#pragma once
#include "Arduino.h"
// Stub minimo: so o que network.cpp usa (doc["k"]=v e doc["k"].to<JsonObject>()).
struct JsonObject;
struct JsonRef {
  JsonRef& operator=(const char*){return *this;}
  JsonRef& operator=(const String&){return *this;}
  JsonRef& operator=(bool){return *this;}
  JsonRef& operator=(float){return *this;}
  JsonRef& operator=(double){return *this;}
  JsonRef& operator=(int){return *this;}
  JsonRef& operator=(unsigned){return *this;}
  JsonRef& operator=(long){return *this;}
  JsonRef& operator=(unsigned long){return *this;}
  JsonRef& operator=(long long){return *this;}
  JsonRef& operator=(unsigned long long){return *this;}
  JsonRef& operator=(decltype(nullptr)){return *this;}
  template<class T> T to();
};
struct JsonObject { JsonRef operator[](const char*){ return JsonRef(); } };
template<> inline JsonObject JsonRef::to<JsonObject>(){ return JsonObject(); }
struct JsonDocument { JsonRef operator[](const char*){ return JsonRef(); } };
inline void serializeJson(const JsonDocument&, String& out){ out = String("{}"); }
