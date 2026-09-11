#pragma once
#include <string>
#include <cstdio>
#include <cstring>
#include <cstdint>
#include <cmath>
#include <ctime>
// String propria, sem herdar de std::string: herdar traz os operator+ da libstdc++
// e cria ambiguidade que NAO existe no core do ESP32 - ruido de stub viraria erro.
class String {
 public:
  String() {}
  String(const char* s) : v_(s ? s : "") {}
  String(const std::string& s) : v_(s) {}
  bool startsWith(const String& p) const { return v_.rfind(p.v_, 0) == 0; }
  const char* c_str() const { return v_.c_str(); }
  const std::string& std_str() const { return v_; }
  String operator+(const String& o) const { return String(v_ + o.v_); }
 private:
  std::string v_;
};
extern uint32_t stubMillis;
inline uint32_t millis() { return stubMillis; }
struct SerialT {
  void begin(unsigned long) {}
  void println(const char* s) { std::printf("%s\n", s); }
  void println(const String& s) { std::printf("%s\n", s.c_str()); }
  template <class... A> void printf(const char* f, A... a) { std::printf(f, a...); }
} Serial;
inline void configTime(long, int, const char*, const char* = nullptr) {}
#define SERIAL_8N1 0x800001c
class HardwareSerial {
 public:
  HardwareSerial(int) {}
  void begin(unsigned long, uint32_t = SERIAL_8N1, int8_t = -1, int8_t = -1) {}
  int available() { return 0; }
  int read() { return -1; }
};
