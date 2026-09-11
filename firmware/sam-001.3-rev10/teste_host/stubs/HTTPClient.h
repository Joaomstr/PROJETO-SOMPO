#pragma once
#include "Arduino.h"
#include "WiFiClient.h"
#include <map>
extern std::map<std::string,int> stubPostCount;   // quantos POST cada URL recebeu
extern std::map<std::string,int> stubResposta;    // codigo que cada URL devolve
struct HTTPClient {
  std::string url_;
  void setTimeout(int){} void setConnectTimeout(int){}
  bool begin(WiFiClient&, const String& u){ url_ = u.std_str(); return true; }
  void addHeader(const char*, const String&){}
  void addHeader(const char*, const char*){}
  int POST(const String&){
    stubPostCount[url_]++;
    auto it = stubResposta.find(url_);
    return it == stubResposta.end() ? 200 : it->second;
  }
  String getString(){ return String("corpo de teste"); }
  void end(){}
  static String errorToString(int){ return String("erro"); }
};
