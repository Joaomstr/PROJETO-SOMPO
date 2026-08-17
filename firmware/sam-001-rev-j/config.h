#pragma once

#define SAM_PROFILE_WOKWI 0

static const char WIFI_SSID[] = "PREENCHER_SSID";
static const char WIFI_PASSWORD[] = "PREENCHER_SENHA";
static const char BACKEND_URL[] = "";
static const char DEVICE_ID[] = "SAM-001";

constexpr float ALERT_TEMPERATURE_C = 60.0f;
constexpr float ALERT_HUMIDITY_PERCENT = 95.0f;
constexpr float ALERT_TILT_DEG = 30.0f;
constexpr float ALERT_VIBRATION_G = 0.80f;
constexpr float PRESSURE_DIVIDER_GAIN = 2.0f;
constexpr bool ENABLE_PRESSURE_ALERT = false;
constexpr float ALERT_PRESSURE_INPUT_V_MIN = 0.25f;
constexpr float ALERT_PRESSURE_INPUT_V_MAX = 4.75f;

