#pragma once

// 1 = simulacao Wokwi; 0 = placa SAM-001 fisica.
#define SAM_PROFILE_WOKWI 1

// Rede padrao do Wokwi. Na placa fisica, altere apenas estas constantes.
static const char WIFI_SSID[] = "Wokwi-GUEST";
static const char WIFI_PASSWORD[] = "";

// Deixe vazio para somente imprimir a telemetria no Serial Monitor.
// Exemplo: "http://192.168.1.10:8080/api/telemetry"
static const char BACKEND_URL[] = "";

// Identificacao enviada no JSON e no CAN.
static const char DEVICE_ID[] = "SAM-001";

// Limites academicos iniciais. Ajustar com o responsavel tecnico e com o trator real.
constexpr float ALERT_TEMPERATURE_C = 60.0f;
constexpr float ALERT_HUMIDITY_PERCENT = 95.0f;
constexpr float ALERT_TILT_DEG = 30.0f;
constexpr float ALERT_VIBRATION_G = 0.80f;

// O sensor de pressao ainda nao foi especificado. Por isso o firmware informa
// ADC e tensoes, mas NAO inventa conversao para bar/MPa.
// Na placa fisica o divisor 10k/10k tem ganho aproximado 2:1.
constexpr float PRESSURE_DIVIDER_GAIN = SAM_PROFILE_WOKWI ? 1.0f : 2.0f;

// Selecione true somente depois de definir a faixa/curva do sensor real.
constexpr bool ENABLE_PRESSURE_ALERT = false;
constexpr float ALERT_PRESSURE_INPUT_V_MIN = 0.25f;
constexpr float ALERT_PRESSURE_INPUT_V_MAX = 4.75f;

