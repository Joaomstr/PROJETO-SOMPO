#pragma once

#include <Arduino.h>

// Pinagem conferida contra a PCB SAM-001.3 fabricada.
// Nao altere estes numeros para "tentar fazer funcionar": primeiro confira a fiacao.
namespace pins {
constexpr uint8_t TEMP_1WIRE = 4;     // J1 pino 2 - MY18E20/DS18B20 compativel
constexpr uint8_t DHT_DATA = 23;      // J3 pino 2 - DHT22/AM2302
constexpr uint8_t I2C_SDA = 21;       // J2/J6 pino 3
constexpr uint8_t I2C_SCL = 22;       // J2/J6 pino 4
constexpr uint8_t PRESSURE_ADC = 34;  // J5 pino 3, depois do divisor R11/R12
constexpr uint8_t CAN_TX = 19;        // ESP32 -> U4 SN65HVD230
constexpr uint8_t CAN_RX = 18;        // U4 SN65HVD230 -> ESP32
constexpr uint8_t BUZZER = 25;
constexpr uint8_t LED_SYSTEM = 13;
constexpr uint8_t LED_SENSOR = 14;
constexpr uint8_t LED_COMM = 26;
constexpr uint8_t LED_ALERT = 33;
constexpr uint8_t UART_TX = 32;       // J4 pino 3 (reservado/GPS futuro)
constexpr uint8_t UART_RX = 27;       // J4 pino 4 (reservado/GPS futuro)
}
