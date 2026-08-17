# SAM-001 — Sompo Agri Monitor · REV J

Fonte da verdade do hardware embarcado e do contrato que ele fala com a plataforma.
Baseado na **entrega REV J AUTOMOTIVA de 14/08/2026**, validada com ERC/DRC offline
sem erros. Se firmware, PCB ou endpoint mudarem, é este documento que se atualiza
primeiro.

> Uma revisão anterior deste arquivo trazia uma pinagem **proposta por mim**, antes
> da REV J existir. Ela foi removida por estar errada em três pontos (DHT22, GPS e
> CAN) e não pode ser usada como referência. O que vale é o que está aqui.

---

## 1. O que o SAM-001 é (e o que não é)

É o **sensor de campo**: mede, decide localmente sobre buzzer e LED, e envia por Wi-Fi.

Não é o orquestrador do banco. Ele nunca fala com o Postgres, não carrega credencial
de banco e não calcula o score oficial:

```
SAM-001 ──HTTP──> POST /api/public/telemetria ──> servidor ──> Supabase
 (mede)              (autentica, busca clima            (grava telemetria,
                      e geofence, calcula o score)       alerta e auditoria)
```

Classificação do próprio pacote: **protótipo automotivo de engenharia**, não uma ECU
homologada. Ligação real no trator depende dos ensaios listados na seção 8.

---

## 2. Pinagem REV J (definitiva)

`GPIO23` e `GPIO32` substituem `GPIO16`/`GPIO17` porque estes **não são expostos** no
módulo ESP32-DEVKITM-1 oficial de 34 pinos.

| GPIO | Net | Destino | Direção |
|---|---|---|---|
| 4 | `TEMP_DATA` | J1.2 / DS18B20 | Entrada 1-Wire |
| 23 | `DHT_DATA` | J3.2 / DHT22 | Entrada |
| 21 | `I2C_SDA` | J2.3 e J6.3 | Bidirecional |
| 22 | `I2C_SCL` | J2.4 e J6.4 | Saída |
| 34 | `PRESS_ADC` | R11/R12/C5 | Entrada ADC |
| 19 | `CAN_TX` | U4.1 | Saída TWAI |
| 18 | `CAN_RX` | U4.4 | Entrada TWAI |
| 25 | `BUZZER_CTRL` | R7/Q1 | Saída |
| 13 | `LED_ESP32_CTRL` | R3/LED2 | Saída |
| 14 | `LED_SENSOR_CTRL` | R4/LED3 | Saída |
| 26 | `LED_COMM_CTRL` | R5/LED4 | Saída |
| 33 | `LED_ALERT_CTRL` | R6/LED5 | Saída |
| 32 | `UART_TX` | J4.3 | Saída |
| 27 | `UART_RX` | J4.4 | Entrada |

### Conectores J1–J7

| Conector | Pino 1 | Pino 2 | Pino 3 | Pino 4 | Função |
|---|---|---|---|---|---|
| J1 TEMP | 3V3 | GPIO4 / TEMP_DATA | GND | NC | DS18B20; pull-up 4,7 kΩ |
| J2 IMU | 3V3 | GND | GPIO21 / SDA | GPIO22 / SCL | MPU6050 externo |
| J3 AMBIENTE | 3V3 | GPIO23 / DHT_DATA | GND | NC | DHT22; pull-up 10 kΩ |
| J4 UART EXP | +5V | GND | GPIO32 / TX | GPIO27 / RX | **Expansão futura** |
| J5 PRESSÃO | +5V | GND | PRESS_RAW | NC | Divisor 10k/10k + 100 nF |
| J6 I2C EXP | 3V3 | GND | GPIO21 / SDA | GPIO22 / SCL | Expansão I²C |
| J7 CAN | CANH | CANL | GND | — | Borne 3 vias |

## 3. Alimentação e proteção (REV J)

Cadeia de entrada: `P1 → F1 (fusível 5×20) → D4 STPS2H100UY 100 V série → VIN_PROTECTED`,
com TVS **depois** da proteção de polaridade.

- AO4407A **removido**; proteção de polaridade agora por diodo série.
- TVS `SM8S30AHM3/I` (automotivo) no lugar do P6SMB33CA.
- Buck `TL2575HV-05QKTTRQ1` (substitui o "LM2596" genérico), com D2, L1 330 µH/3,1 A e C1 100 µF/100 V.
- PCB 2 camadas, 120 × 90 mm, 4 furos M3, keepout de antena, 3.782 segmentos e 82 vias.

---

## 4. O que o firmware REV J realmente envia

Payload **JSON**, via `POST` com `Content-Type: application/json`, a cada 10 s
(`HTTP_MS`). O destino é `BACKEND_URL` em `config.h`, hoje **vazio**.

```json
{
  "device": "SAM-001",
  "uptime_ms": 123456,
  "profile": "physical",
  "wifi_rssi_dbm": -62,
  "alert": false,
  "sensors": { "ds18b20_ok": true, "dht22_ok": true, "mpu6050_ok": true },
  "temperature": { "ds18b20_c": 41.2, "dht22_c": 31.0 },
  "humidity_percent": 55.0,
  "imu": { "ax_g": 0.01, "ay_g": 0.02, "az_g": 0.99,
           "tilt_deg": 1.7, "vibration_g": 0.012 },
  "pressure": { "adc": 2048, "gpio34_v": 1.65,
                "sensor_input_v_est": 3.30,
                "engineering_unit": "REQUIRES_SENSOR_CALIBRATION" }
}
```

Limiares de alerta local (`config.h`): 60 °C, 95 % UR, 30° de inclinação, 0,80 g.
`ENABLE_PRESSURE_ALERT` está **desligado** até o sensor ser escolhido e calibrado.

Matemática do `telemetry_core.hpp` — boa e vale registrar por quê:

- `tiltDegrees = atan2(√(ax²+ay²), |az|)` → ângulo em relação à vertical.
- `vibrationG = |‖a‖ − 1 g|` → separa vibração de inclinação estática. Usar a
  magnitude horizontal crua acusaria "vibração" num trator apenas parado numa rampa,
  porque a gravidade se projeta em X/Y.

---

## 5. Divergências entre a REV J e a plataforma (estado atual)

O endpoint `/api/public/telemetria` foi construído para um contrato diferente. Nada
disso é defeito da REV J — são decisões de escopo do hardware que a plataforma
precisa acompanhar.

| # | Assunto | REV J | Plataforma espera | Impacto |
|---|---|---|---|---|
| 1 | Formato | JSON aninhado (`temperature.ds18b20_c`) | querystring / JSON plano (`tmotor`) | **Bloqueante** — nenhum campo casa |
| 2 | Autenticação | nenhuma | `token` por dispositivo (SHA-256 no banco) | **Bloqueante** — 401 |
| 3 | GPS | não existe (J4 é expansão futura) | `lat`/`lon` | Coberto: o servidor cai para a sede da fazenda e marca `posicao_fallback` |
| 4 | Pressão | ADC bruto + tensão, sem calibração | `pressao` em bar | Feature fica neutra até calibrar |
| 5 | CAN | **transmite** quadro próprio `0x101` @500 kbit/s; RX só loga | **lê** J1939 da ECU (RPM, carga, DTC) | Sem RPM/carga/DTC reais |
| 6 | Identidade | `device` no corpo | `id` na query | Mapear |
| 7 | TLS | `http.begin(url)` sem cliente seguro | endpoint é HTTPS | Precisa `WiFiClientSecure` |

Ou seja: **o firmware REV J, como está, não consegue entregar telemetria na
plataforma.** Falta a camada de adaptação — que pode ficar no servidor (aceitar o
JSON nativo da REV J) ou no firmware (montar o contrato atual). A decisão está em
aberto.

---

## 6. Contrato atual do endpoint (para referência)

`POST /api/public/telemetria` — autenticado por token de dispositivo (query `token=`
ou header `Authorization: Bearer`). Campos aceitos hoje: `id`, `token`, `lat`, `lon`,
`vel`/`speed`, `timestamp`, `bearing`, `altitude`, `sat`, `hdop`, `fix`, `fallback`,
`tmotor`, `pressao`, `incl`, `vib`/`vibg`, `impacto`, `tamb`, `umid`, `rpm`, `carga`,
`comb`, `hmotor`, `horas`, `dtc`, `vbat`, `rssi`, `fw`, `score_disp`, `classe`.

Resposta: `{ ok, score, faixa, scoreAmbiental, scoreMecanico, driverDominante,
recomendacao, narrativaCondutor, alertaAberto, degradado, motivoDegradacao }`.

---

## 7. Decisões de modelagem do score (servidor)

- **Dois eixos combinados por noisy-or**: ambiental (água, chuva, solo, declive) e
  embarcado (inclinação, motor, pressão, vibração, CAN). Um trator pode se perder
  atolando na margem *ou* fundindo o motor — um risco nunca cancela o outro.
- **Inclinação tem a maior severidade (95)**: tombamento é o sinistro de maior perda
  em máquina agrícola e o único que também é risco de vida.
- **O eixo embarcado agrega por noisy-or, não por média.** Numa média, um motor a
  120 °C ficaria diluído por sete sensores saudáveis e o score sairia "baixo".
- **Código de falha da ECU não entra no score** — é afirmação do fabricante, não
  estimativa nossa: vira alerta próprio.
- **Sensor ausente nunca vira zero**: usa valor neutro documentado
  (`MECANICAS_NEUTRAS`). Zero bar de pressão é emergência, não "sem dado".
- **O score do firmware nunca substitui o do servidor** — só o servidor vê clima e
  geofence. O valor de bordo fica gravado para conferência.

---

## 8. Pendências declaradas na própria entrega REV J

1. repetir ERC/DRC nativos no EasyEDA Pro após qualquer edição;
2. conferir a pinagem E-B-C do lote de 2N2222A comprado;
3. **escolher e calibrar o sensor de pressão** (sem isso não há leitura em bar);
4. cotar os Gerbers com endereço/frete reais;
5. primeiro teste com fonte de bancada limitada em corrente;
6. ensaios de transientes e temperatura antes da ligação veicular;
7. terminação CAN de 120 Ω (JP1) só fechada se a placa estiver na ponta do barramento.

## 9. Limitações do modelo (declarar, não esconder)

- Sem topografia real: `declividadePct` do eixo ambiental usa valor neutro fixo.
- Sem GPS na REV J: toda posição é a sede da fazenda, com o pacote marcado como
  degradado — a distância de água não é medida de verdade ainda.
- Sem buffer offline no firmware: pacote perdido sem Wi-Fi é pacote perdido.
- Sem rate limit na ingestão; mitigado em parte pela dedupe de alertas (15 min).
- Coeficientes calibrados sobre dados **sintéticos**. Nenhuma sinistralidade real da
  Sompo foi usada; toda avaliação carrega `dadosSinteticos: true`.

---

## 10. Onde estão os arquivos

Versionado neste repositório, em `firmware/sam-001-rev-j/`:

- `sketch.ino`, `config.h`, `telemetry_core.hpp`, `libraries.txt` — firmware físico;
- `wokwi/` — `diagram.json` (15 componentes, 29 conexões), `config.h` e README;
- `validacao/` — relatório de validação, alterações da REV J, README da entrega,
  manifesto SHA-256, BOM e posições.

Fora do repositório, no pacote de entrega (binários grandes, não versionados):
projeto EasyEDA `.epro2`, Gerbers + furação, relatórios técnico e de custos em
DOCX/PDF, planilha de BOM/custos e diagramas PNG.
