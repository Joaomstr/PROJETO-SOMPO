# SAM-001.3 — pacote final para Arduino IDE

Este pacote contém três programas separados:

1. `SAM001_REV10/SAM001_REV10.ino` — firmware principal da PCB com ESP32;
2. `SAM001_CAN_SIM/SAM001_CAN_SIM.ino` — simulador CAN para Arduino Uno/Nano + MCP2515;
3. `API_PC/app.py` — API local e painel web executados no computador.

## 1. Firmware principal da ESP32

1. Instale a **Arduino IDE 2.x**.
2. No Gerenciador de Placas, instale **esp32 by Espressif Systems**.
3. No Gerenciador de Bibliotecas, instale as bibliotecas listadas em `BIBLIOTECAS.md`.
4. Abra somente `SAM001_REV10/SAM001_REV10.ino`. As outras abas `.cpp` e `.h` serão abertas e compiladas automaticamente.
5. **Não edite `config.h`.** Ele é versionado e só define padrões. Copie
   `config.local.h.exemplo` para `config.local.h` (o git ignora esse arquivo) e
   preencha lá a rede, o deviceId, o token e os destinos. Senha de Wi-Fi e token
   não podem viver num arquivo versionado.
6. Selecione **ESP32 Dev Module** e clique primeiro em **Verificar**.
7. Depois de resolver a ligação segura de gravação, selecione a porta correta e clique em **Carregar**.
8. Abra o Monitor Serial em **115200 baud**.

O firmware inicia mesmo sem `config.local.h`: sensores, LEDs, buzzer, Serial, CAN
e GPS continuam funcionando, e ele avisa no Serial que não vai transmitir.

**Há dois destinos, não um.** `SAM_API_URL` é o painel Flask local (HTTP) e
`SAM_PLATFORM_URL` é a plataforma na Vercel (HTTPS). O mesmo pacote vai para os
dois, cada um com sua própria fila de pendência, então um fora do ar não duplica
pacote no outro. Qualquer um dos dois pode ficar vazio.

## 2. Pinagem fixa da PCB fabricada

| Função | GPIO |
|---|---:|
| Temperatura 1-Wire J1 | 4 |
| DHT22 J3 | 23 |
| I2C SDA / SCL J2/J6 | 21 / 22 |
| Pressão J5 | 34 |
| CAN TX / RX | 19 / 18 |
| Buzzer | 25 |
| LEDs controlados | 13, 14, 26 e 33 |
| J4 — GPS NMEA | TX 32 / RX 27 |

Não altere esses GPIOs para tentar corrigir falhas de montagem. J4 passou a ser
lido pelo firmware: é a UART do GPS, e é ela que põe a máquina no lugar certo do
gêmeo digital. J4 continua **não** sendo usado para gravar a ESP32.

## 3. Segurança de alimentação durante a gravação

- Não conecte simultaneamente o Micro-USB da ESP32 e a alimentação pelo P1.
- Com U5 instalado, a opção conservadora é usar um USB-UART com lógica de 3,3 V.
- Alimente a PCB somente pelo P1 e deixe o pino VCC/5V/3V3 do adaptador desconectado; use apenas GND e UART0.
- Não faça alterações ou medições de continuidade com a placa energizada.

## 4. API no computador

No Windows, abra `API_PC` e execute `iniciar_api_windows.bat`. Depois acesse:

`http://127.0.0.1:5000`

O ESP32 e o computador precisam estar na mesma rede. Em `config.local.h`,
`SAM_API_URL` deve usar o IPv4 do computador, por exemplo:

`http://192.168.1.50:5000/telemetry`

Não utilize `localhost` no código da ESP32.

## 5. Simulador CAN

O Arduino Uno/Nano precisa de um módulo MCP2515 com transceptor CAN. Abra e grave `SAM001_CAN_SIM/SAM001_CAN_SIM.ino` separadamente. Confira se o cristal do módulo é 8 MHz ou 16 MHz antes de compilar.

## 6. Comandos do Monitor Serial da SAM

- `STATUS` — resumo dos sensores, CAN, Wi-Fi e API;
- `JSON` — envia um pacote JSON imediatamente;
- `ZERO_IMU` — define a posição atual como referência de inclinação;
- `BUZZER_TEST` — testa o buzzer;
- `PINOS` — mostra a pinagem;
- `HELP` — mostra os comandos.

Antes da demonstração, apoie a placa na posição normal e envie `ZERO_IMU`.
