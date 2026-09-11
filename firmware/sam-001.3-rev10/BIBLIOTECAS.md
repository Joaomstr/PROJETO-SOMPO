# Bibliotecas para Arduino IDE

## Firmware SAM001_REV10 — ESP32

Instale pelo Gerenciador de Bibliotecas:

- `DHT sensor library` — Adafruit, versão 1.4.6 ou compatível;
- `Adafruit Unified Sensor` — Adafruit;
- `Adafruit BusIO` — Adafruit;
- `OneWire` — Paul Stoffregen;
- `DallasTemperature` — Miles Burton;
- `Adafruit MPU6050` — Adafruit;
- `ArduinoJson` — Benoit Blanchon, versão 7.

Também instale o pacote de placas `esp32 by Espressif Systems`. `WiFi`, `HTTPClient`, `Wire`, `SPI` e o driver TWAI/CAN já fazem parte do respectivo núcleo da placa.

## Simulador SAM001_CAN_SIM — Arduino Uno/Nano

- `MCP_CAN_lib` — Cory J. Fowler.

Abra e compile cada projeto separadamente. A biblioteca MCP2515 não é usada no firmware da SAM, pois a PCB possui o transceptor SN65HVD230 ligado diretamente ao controlador TWAI interno da ESP32.
