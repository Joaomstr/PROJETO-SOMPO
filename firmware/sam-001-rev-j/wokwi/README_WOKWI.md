# SAM-001 REV J no Wokwi

Abra um projeto ESP32 no Wokwi e envie `diagram.json`, `sketch.ino`, `config.h`,
`telemetry_core.hpp` e `libraries.txt`. O simulador representa os sensores externos
nos conectores J1, J2, J3 e J5; o estágio automotivo de 12–24 V e o transceiver CAN
não são simulados eletricamente pelo Wokwi.

## Interação

- DS18B20, DHT22 e MPU6050: clique no componente e altere os valores.
- PRESSÃO: o potenciômetro gera 0–3,3 V diretamente no GPIO34. No perfil Wokwi,
  `PRESSURE_DIVIDER_GAIN` é 1. Na placa física, selecione `SAM_PROFILE_WOKWI 0`
  para considerar o divisor 10k/10k.
- Serial Monitor: 115200 bit/s. Comandos `status`, `mute`, `test`, `help`.
- Wi-Fi Wokwi: `Wokwi-GUEST`, sem senha.
- Backend: preencha `BACKEND_URL` em `config.h`; vazio mantém somente Serial/CAN.

## Limitação deliberada

O código não converte a entrada de pressão em bar ou MPa porque o sensor ainda não
foi definido. Fazer essa conversão sem a curva do fabricante produziria medições
incorretas. O firmware publica ADC, tensão no GPIO e tensão estimada do sensor.

