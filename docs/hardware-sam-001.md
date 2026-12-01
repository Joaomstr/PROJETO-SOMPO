# SAM-001 — Sompo Agri Monitor · REV J

Fonte da verdade do hardware embarcado e do contrato que ele fala com a plataforma.
Baseado na **entrega REV J AUTOMOTIVA de 14/08/2026**, validada com ERC/DRC offline
sem erros. Se firmware, PCB ou endpoint mudarem, é este documento que se atualiza
primeiro.

> Uma revisão anterior deste arquivo trazia uma pinagem **proposta por mim**, antes
> da REV J existir. Ela foi removida por estar errada em três pontos (DHT22, GPS e
> CAN) e não pode ser usada como referência. O que vale é o que está aqui.

> **O firmware da placa física hoje é o REV11 RC2** (`2.1.0-rev11-rc2`, schema
> `sam-telemetry-1.0`), que **não é versionado aqui** — ele vive no ZIP de entrega.
> Existem RC3 (`2.1.0-rev11-rc3-bench`) e RC4 (`2.1.0-rev11-rc4-api-fix`) prontas,
> ainda não gravadas. **A RC4 é a revisão de referência do painel** (decisão do dono
> do projeto em 15/09/2026): é nos números dela que a tela fala, e quando o pacote
> declara outra revisão o painel diz qual, em vez de calar a diferença
> (`regrasDoFirmware`, em `src/dominio/saude-placa.ts`). Três números mudam entre
> as revisões:
>
> |                                    | RC2                           | RC3                | RC4                  |
> | ---------------------------------- | ----------------------------- | ------------------ | -------------------- |
> | Aviso de temperatura do motor (J1) | liga a 24 °C, desliga a 23 °C | 40 °C / 37 °C      | 40 °C / 37 °C        |
> | Aviso de temperatura do ar (J3)    | 24 °C / 23 °C                 | 35 °C / 33 °C      | 35 °C / 33 °C        |
> | Ciclo do grupo de bipes            | 6 s                           | 3 s                | 3 s                  |
> | Envio para a plataforma            | toda amostra (1 s)            | toda amostra (1 s) | 1 amostra a cada 5 s |
>
> São limiares de demonstração, não limites certificados de segurança de máquina.
> O resto do alarme não mudou: tombamento crítico a 80°, com histerese em 70°;
> impacto a 2,5 g retido por 5 s; falha de sensor confirmada em 3 s, com tolerância
> na inicialização; alarme de pressão desligado até o J5 ser calibrado. A RC4
> envia menos pacotes de propósito, então **salto de `sequence` no banco não é
> descarte** — o painel diz isso na linha do Wi-Fi.
>
> Enquanto a bancada continuar na RC2, o buzzer dela apita a 24 °C e a cada 6 s,
> e o painel mostra "a placa declarou RC2" ao lado dos limiares da RC4.
> O que este repositório guarda da REV11 é o tradutor (`src/dominio/rev11.ts`), o
> pacote canônico de teste (`scripts/fixtures/sam-telemetry-1.0.json`) e a âncora
> TLS (`firmware/ca-raiz-plataforma.pem`). O REV10 segue em
> `firmware/sam-001.3-rev10/`.
> A REV J segue versionada como o registro validado de agosto, e a pinagem,
> a alimentação e os conectores descritos aqui valem para as duas: a PCB é a
> mesma. O que mudou foi o software de bordo — o REV10 é modular, lê J1939 de
> verdade, tem fila com backoff e manda o mesmo pacote para o painel local e
> para a plataforma. O delta em relação ao ZIP entregue está em
> `firmware/sam-001.3-rev10/ALTERACOES_NO_REPOSITORIO.md`.

> Para a gravação da apresentação, com o GPS dentro de um carro fazendo o papel
> do trator, o roteiro com os três números que precisam estar certos antes está
> em `docs/gravacao-apresentacao.md`.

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

| GPIO | Net               | Destino        | Direção        |
| ---- | ----------------- | -------------- | -------------- |
| 4    | `TEMP_DATA`       | J1.2 / DS18B20 | Entrada 1-Wire |
| 23   | `DHT_DATA`        | J3.2 / DHT22   | Entrada        |
| 21   | `I2C_SDA`         | J2.3 e J6.3    | Bidirecional   |
| 22   | `I2C_SCL`         | J2.4 e J6.4    | Saída          |
| 34   | `PRESS_ADC`       | R11/R12/C5     | Entrada ADC    |
| 19   | `CAN_TX`          | U4.1           | Saída TWAI     |
| 18   | `CAN_RX`          | U4.4           | Entrada TWAI   |
| 25   | `BUZZER_CTRL`     | R7/Q1          | Saída          |
| 13   | `LED_ESP32_CTRL`  | R3/LED2        | Saída          |
| 14   | `LED_SENSOR_CTRL` | R4/LED3        | Saída          |
| 26   | `LED_COMM_CTRL`   | R5/LED4        | Saída          |
| 33   | `LED_ALERT_CTRL`  | R6/LED5        | Saída          |
| 32   | `UART_TX`         | J4.3           | Saída          |
| 27   | `UART_RX`         | J4.4           | Entrada        |

### Conectores J1–J7

| Conector    | Pino 1 | Pino 2            | Pino 3       | Pino 4       | Função                         |
| ----------- | ------ | ----------------- | ------------ | ------------ | ------------------------------ |
| J1 TEMP     | 3V3    | GPIO4 / TEMP_DATA | GND          | NC           | DS18B20; pull-up 4,7 kΩ        |
| J2 IMU      | 3V3    | GND               | GPIO21 / SDA | GPIO22 / SCL | MPU6050 externo                |
| J3 AMBIENTE | 3V3    | GPIO23 / DHT_DATA | GND          | NC           | DHT22; pull-up 10 kΩ           |
| J4 UART EXP | +5V    | GND               | GPIO32 / TX  | GPIO27 / RX  | **GPS NMEA** (lido pela REV10) |
| J5 PRESSÃO  | +5V    | GND               | PRESS_RAW    | NC           | Divisor 10k/10k + 100 nF       |
| J6 I2C EXP  | 3V3    | GND               | GPIO21 / SDA | GPIO22 / SCL | Expansão I²C                   |
| J7 CAN      | CANH   | CANL              | GND          | —            | Borne 3 vias                   |

## 2.1 Custo (BOM REV J, consulta de 14/08/2026 · câmbio 5,23 BRL/USD)

| Categoria                   | Custo         |
| --------------------------- | ------------- |
| Eletrônica da PCB           | R$ 182,63     |
| Sensores externos           | R$ 86,90      |
| PCB + logística (lote de 5) | R$ 31,38      |
| **Total estimado**          | **R$ 300,91** |
| Meta do projeto             | R$ 250,00     |

**O BOM está 20,4 % acima da meta (R$ 50,91).** Onde o dinheiro se concentra:

| Item                  | Custo    | Observação                         |
| --------------------- | -------- | ---------------------------------- |
| U2 ESP32-DEVKITM-1    | R$ 41,84 | maior item isolado                 |
| S3 DHT22              | R$ 45,00 | sensor mais caro do conjunto       |
| L1 Würth 7447065      | R$ 30,75 | indutor 330 µH/3,1 A               |
| S2 MPU6050/GY-521     | R$ 28,10 | **marcado como esgotado na fonte** |
| D1 SM8S30AHM3/I       | R$ 26,67 | TVS automotivo AEC-Q101            |
| U1 TL2575HV-05QKTTRQ1 | R$ 26,73 | buck AEC-Q100                      |

Dois pontos de atenção que a planilha já sinaliza: itens genéricos são **estimativa de
lote** e precisam ser recotados antes da compra; e o MPU6050 está **esgotado** na fonte
consultada, então o preço e o prazo podem mudar.

Vale registrar que boa parte do estouro vem justamente das peças automotivas
(TVS AEC-Q101, buck AEC-Q100, Schottky 100 V) que a REV J adotou para resolver as
falhas de margem da revisão anterior. É um custo comprado conscientemente, não um
descuido de orçamento.

## 3. Alimentação e proteção (REV J)

Cadeia de entrada: `P1 → F1 (fusível 5×20) → D4 STPS2H100UY 100 V série → VIN_PROTECTED`,
com TVS **depois** da proteção de polaridade.

- AO4407A **removido** (margem de −30 V era insuficiente); polaridade reversa agora por diodo série de 100 V.
- TVS `SM8S30AHM3/I` (AEC-Q101, standoff 30 V, clamp 48,4 V, classe load-dump) no lugar do P6SMB33CA.
- Buck `TL2575HV-05QKTTRQ1` (60 V, 5 V/1 A, AEC-Q100) — substitui o "LM2596" genérico e ambíguo.
- `D2` STPS2H100UY 100 V AEC-Q101 no lugar do SS34; `C1` 100 µF/100 V/105 °C; `L1` Würth 7447065 330 µH/3,1 A.
- PCB 2 camadas, 120 × 90 mm, 4 furos M3 NPTH, keepout de antena, 3.782 segmentos e 82 vias.
  Trilhas: alimentação 1,0 mm · 3V3 0,4 mm · sinais 0,25 mm; planos de GND nas duas faces.

**Dimensionamento do indutor** (do relatório técnico): com VIN 60 V, VOUT 5 V,
L 330 µH e 42 kHz conservadores, ΔIL ≈ 0,33 A; a 1 A de carga o pico fica em ≈ 1,17 A,
bem abaixo dos 3,1 A nominais. Falta confirmar termicamente no protótipo.

**Por que o AMS1117 saiu:** o +5 V entra no pino VIN/5V do DevKitM-1 e a própria
DevKit gera os 3,3 V. Não há USB, BOOT nem RESET externos na placa.

**Condicionamento de pressão:** `J5.3 → R11 10 kΩ → PRESS_ADC`, com `R12` 10 kΩ para GND
(divisor 2:1) e `C5` 100 nF de filtro. Um sensor de 5,0 V nominais chega ao GPIO34 como
≈ 2,5 V. O valor vem da BOM da placa fabricada, que lista `R9-R12, 10 kohm, 4`.

**A divergência não morreu, e hoje ela está no firmware que vai gravado.** O REV10
chegou declarando `10k/(12k+10k)` e foi corrigido no servidor. A REV11 RC2 voltou a
declarar 12 kΩ: `config.h` traz `PRESSURE_DIVIDER_RATIO = 10.0F / 22.0F`, e a
auditoria do próprio pacote (`04_Testes_Logica/static_audit.py`) afirma em voz alta
"divisor 12k/10k" como critério de aprovação. Ou seja, o firmware e a BOM discordam,
e quem está gravado na placa é o firmware.

O sinal do erro importa. Se R11 for de fato 10 kΩ, o firmware reconstrói a tensão do
sensor 10% **para cima** — com a curva do SEN0257 (0,5–4,5 V para 0–16 bar), 8 bar
reais seriam reportados como ≈ 9 bar. Se R11 for 12 kΩ, o firmware está certo e é a
BOM que está errada.

**Medir R11 no multímetro encerra o assunto** — a placa é a única fonte que decide.
Até lá, nada se perde: o pacote leva `pressure.adc_voltage_v`, a tensão crua no pino
antes de desfazer o divisor, então o servidor consegue refazer a conta sem regravar
firmware. É exatamente para isso que o campo cru existe. Sensor de **4–20 mA exige condicionamento diferente** (resistor shunt) — não
basta ligar em J5.

**Risco declarado pelos próprios autores:** J2/J6 não têm pull-ups I²C adicionais, para
não duplicar os dos breakouts. Cabo I²C longo dentro de um trator continua sendo risco
de integridade de sinal.

---

## 4. O que o firmware REV J realmente envia

Payload **JSON**, via `POST` com `Content-Type: application/json`, a cada 10 s
(`HTTP_MS`). O destino é `SAM_BACKEND_URL`, definido em `config.local.h` — fora do
git. Sem esse arquivo o destino fica vazio e a placa mede sem transmitir.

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
  "imu": { "ax_g": 0.01, "ay_g": 0.02, "az_g": 0.99, "tilt_deg": 1.7, "vibration_g": 0.012 },
  "pressure": {
    "adc": 2048,
    "gpio34_v": 1.65,
    "sensor_input_v_est": 3.3,
    "engineering_unit": "REQUIRES_SENSOR_CALIBRATION"
  }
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

## 5. Integração REV J ↔ plataforma (resolvida no servidor)

**A adaptação ficou no servidor, não no firmware.** O pacote REV J passou por
validação e está pronto para fabricação; alterá-lo para acomodar o backend seria
trocar risco de software — barato de testar e reverter — por risco de hardware, que
só aparece em bancada. Então o servidor aprendeu a falar o formato do dispositivo.

O tradutor vive em `src/dominio/rev-j.ts` e é reconhecido automaticamente pelo
formato do corpo, sem flag nem cabeçalho extra.

| #   | Assunto      | Como ficou                                                                                                                                                                                                             |
| --- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Formato      | O endpoint detecta o JSON aninhado e o traduz para o contrato interno. Zero mudança no firmware.                                                                                                                       |
| 2   | Autenticação | O firmware manda o token em `Authorization: Bearer`, fora da URL, para não deixá-lo no log de acesso. O endpoint também aceita `token=` na querystring, então a URL pronta da tela de provisionamento continua válida. |
| 3   | GPS          | Sem `lat`/`lon`, a posição usa a sede da fazenda do dispositivo, com `posicao_fallback` e avaliação degradada, com motivo explícito.                                                                                   |
| 4   | Pressão      | Gravada como veio (ADC, tensão no GPIO, tensão estimada no sensor). Vira bar **só** com a calibração cadastrada no dispositivo; sem ela, fica fora do score.                                                           |
| 5   | CAN          | Sem RPM/carga/DTC: essas features usam o neutro documentado. Provisionar com `tem_can = false` deixa isso explícito na tela.                                                                                           |
| 6   | Identidade   | `device` do corpo serve como `id` quando a query não traz.                                                                                                                                                             |
| 7   | TLS          | **Ponto aberto** — ver abaixo.                                                                                                                                                                                         |

### Mapeamento de campos

| REV J                   | Contrato interno              | Coluna no banco                                                         |
| ----------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `device`                | `id`                          | `device_id`                                                             |
| `temperature.ds18b20_c` | `tmotor`                      | `temperatura_motor_c`                                                   |
| `temperature.dht22_c`   | `tamb`                        | `temperatura_ambiente_c`                                                |
| `humidity_percent`      | `umid`                        | `umidade_ar_pct`                                                        |
| `imu.tilt_deg`          | `incl`                        | `inclinacao_graus`                                                      |
| `imu.vibration_g`       | `vibg`                        | `vibracao_g`                                                            |
| `imu.ax_g/ay_g/az_g`    | —                             | `accel_x_g/y_g/z_g`                                                     |
| `wifi_rssi_dbm`         | `rssi`                        | `rssi_wifi`                                                             |
| `pressure.*`            | `pressao` (só com calibração) | `pressao_adc`, `pressao_gpio_v`, `pressao_entrada_v`, `pressao_unidade` |
| `sensors.*_ok`          | —                             | `ds18b20_ok`, `dht22_ok`, `mpu6050_ok`                                  |
| `alert`                 | —                             | `alerta_dispositivo`                                                    |
| `profile`               | —                             | `perfil`                                                                |
| `uptime_ms`             | —                             | `uptime_ms`                                                             |

### Três regras de honestidade embutidas na tradução

1. **`profile: "wokwi"` não é dado de campo.** O pacote entra com `origem: simulado`,
   a auditoria marca `dados_sinteticos`, e o alerta gerado não vai para a fila de
   quem está no trator. Bancada nunca se disfarça de operação.
2. **Sensor com falha não vira zero.** O firmware omite o valor quando `*_ok` é
   falso; a feature correspondente usa o neutro documentado e a avaliação sai
   degradada com o motivo ("DS18B20 sem leitura").
3. **Tensão não vira bar sem calibração.** Converter sem conhecer o sensor
   produziria um número plausível e errado — que entraria no score como se fosse
   medida. Fora da faixa elétrica (fio partido ou curto, os limiares 0,25 V/4,75 V
   do próprio `config.h`), também não há leitura.

### Como ligar o dispositivo

1. Provisione em `/provisionamento` — deixe **GPS e CAN desmarcados** (a REV J não
   tem nenhum dos dois) e marque a calibração de pressão só quando o sensor for
   escolhido. A tela mostra o token **uma única vez**.
2. Crie a configuração local, que o git ignora:

   ```bash
   cd firmware/sam-001-rev-j
   cp config.local.h.exemplo config.local.h
   ```

3. Preencha `SAM_WIFI_SSID`, `SAM_WIFI_PASSWORD`, `SAM_DEVICE_ID` (o mesmo
   deviceId do provisionamento) e `SAM_DEVICE_TOKEN`. O `SAM_BACKEND_URL` já vem
   apontado para produção.
4. Grave e ligue. O primeiro pacote aparece em `/dispositivos`, com a saúde dos três
   sensores e o selo `campo` ou `bancada`.

**Por que a senha e o token não ficam em `config.h`.** Aquele arquivo é versionado.
O token é a credencial que deixa escrever telemetria no lugar do dispositivo, e
publicá-lo num push é um acidente de um comando só. `config.h` agora só define
padrões; `config.local.h` sobrepõe o que interessa e está no `.gitignore`.

Sem `config.local.h` a placa **compila e liga** — apenas não transmite, e diz isso
no Serial ao subir. É o comportamento certo para um clone recém-baixado.

### Leitura do LED de comunicação

Ele deixou de significar "Wi-Fi conectado", que era a pergunta errada: rede de pé
com ingestão recusando parecia sucesso.

| LED COMMS  | Significado                                                                |
| ---------- | -------------------------------------------------------------------------- |
| Apagado    | Sem Wi-Fi.                                                                 |
| Piscando   | O servidor aceitou o último pacote.                                        |
| Aceso fixo | Rede de pé e ingestão recusando. Abra o Serial: o corpo da recusa está lá. |

### TLS: resolvido no firmware

Era ponto aberto e virou código. `postTelemetry()` chamava `http.begin(BACKEND_URL)`
sem `WiFiClientSecure`, e o endpoint é HTTPS: o `begin()` recusava a URL, o retorno
era descartado sem log e a placa ficava **muda** — sem pacote e sem erro para olhar.

O que passou a existir:

- `WiFiClientSecure` quando a URL é `https://`, com timeout de 8 s, porque o aperto
  de mão TLS não cabe nos 3 s que bastavam para HTTP puro;
- cada desfecho do POST é impresso: aceito, recusado **com o corpo da resposta**
  (é onde o endpoint explica token inválido ou dispositivo não provisionado), ou
  falha de rede com o erro traduzido;
- o token vai em `Authorization: Bearer` em vez da querystring, porque a URL
  inteira entra no log de acesso do servidor e o cabeçalho não. O endpoint já
  aceitava as duas formas, então quem colou a URL completa da tela não perde nada.

**`SAM_TLS_INSECURE` vem `1`, e isso é uma escolha, não um descuido.** A conexão é
cifrada mas não confere a identidade do servidor: protege o token de quem escuta a
rede, não de quem consegue se passar pelo host. Serve à subida de bancada, e o
firmware anuncia no Serial no primeiro envio — furo declarado é diferente de furo
silencioso.

Para campo, ponha `SAM_TLS_INSECURE 0` e cole o certificado raiz da CA em
`SAM_TLS_ROOT_CA` (o `.exemplo` traz o comando `openssl` que o extrai). Aí o relógio
passa a importar, porque validar certificado é comparar datas e o ESP32 acorda em
1970: o firmware sincroniza por NTP e **se recusa a transmitir** enquanto a hora não
fechar, em vez de deixar o erro parecer defeito do servidor.

### TLS na REV11: a âncora existe, e é uma só

A REV J subiu com `SAM_TLS_INSECURE 1`. A REV11 inverteu isso:
`SAM_TLS_ALLOW_INSECURE_FOR_TEST` vem `0` e a placa **se recusa a transmitir sem
âncora**, devolvendo `HTTP=-1001` (`HTTP_TLS_CA_MISSING`) no Serial. Não é defeito:
é o firmware dizendo que não vai mandar o token para um servidor que não conseguiu
identificar. Enquanto faltou o certificado, foi isso que travou a placa.

A raiz está em `firmware/ca-raiz-plataforma.pem` e vai para
`SAM_PLATFORM_ROOT_CA` no `config.local.h`:

|            |                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Autoridade | GTS Root R1 — Google Trust Services LLC                                                           |
| SHA-256    | `D9:47:43:2A:BD:E7:B7:FA:90:FC:2E:6B:59:10:1B:12:80:E0:E1:C7:E4:E4:0F:A3:C6:88:7F:FF:57:A7:F4:CF` |
| Validade   | 22/06/2016 a **22/06/2036**                                                                       |
| Cadeia     | `*.vercel.app` ← `GTS WR1` ← `GTS Root R1`                                                        |

**Por que não a que o servidor manda.** A Vercel envia três certificados, e o
terceiro é a GTS Root R1 **cross-assinada pela GlobalSign**, que expira em
**28/01/2028**. Ela valida hoje e pararia de validar em menos de dois anos, numa
placa embarcada num trator, com um sintoma idêntico ao de rede caída. A raiz
self-signed tem a mesma chave pública e dura até 2036 — é a mesma âncora, com oito
anos a mais de vida.

**Extrair não é verificar.** A âncora acima foi conferida refazendo o handshake
contra `projeto-sompo.vercel.app` confiando **somente** nela, com validação de
hostname, em TLS 1.2 e TLS 1.3 — os dois, porque o mbedTLS do ESP32 costuma
negociar 1.2 enquanto o `openssl` de mesa negocia 1.3, e um teste só em 1.3 não
diria nada sobre a placa.

**Reextrair exige rede limpa.** `scripts/extrair-ca-raiz.sh` existe porque um
ambiente atrás de proxy que intercepta TLS devolve o certificado do proxy, não o
da Vercel — e colar aquele PEM faria a placa recusar o servidor de verdade. Rode
numa rede sem interceptação e confira a impressão digital acima.

### Divergência declarada com o manifesto SHA-256

`validacao/MANIFEST_SHA256.txt` foi assinado sobre a REV J validada, e `sketch.ino`
e `config.h` não batem mais com ele. É deliberado: a assinatura atesta o que foi
validado em agosto, não o que está gravado na placa hoje.

| Arquivo      | SHA-256 no manifesto  | SHA-256 atual       |
| ------------ | --------------------- | ------------------- |
| `sketch.ino` | `7712a0b9…43a2244`    | `439111e9…3eb9033b` |
| `config.h`   | `e7328370…5fee8d90af` | `f2ab45a4…2db9ebb`  |

`telemetry_core.hpp` **não foi tocado** e segue idêntico ao manifesto
(`7e87102e…cd88fe11`) — as contas de tensão, inclinação e vibração são exatamente as
que passaram nos 7/7 testes de núcleo. A mudança ficou toda na camada de rede.

Nada disto foi compilado com o toolchain do ESP32 aqui: `config.h` e a função de
envio foram compilados isolados, com stubs da API do Arduino, nos três caminhos
(sem verificação, com verificação e relógio certo, com verificação e relógio em
1970). Compilar o sketch inteiro exige a placa e o core instalados.

---

## 5.1 Integração REV10 ↔ plataforma

O REV10 fala um JSON próprio, que não se parece com o da REV J em campo nenhum:
`motor.temperature_c` onde a REV J dizia `temperature.ds18b20_c`, `pressure.bar`
onde dizia `pressure.adc`. A tradução mora em `src/dominio/rev10.ts`, separada da
da REV J — juntar as duas faria um emaranhado de `??` onde hoje há duas leituras
claras.

### A ordem dos detectores não é preferência

`ehPacoteRevJ()` aceita **qualquer** corpo que tenha um objeto `pressure`, e o
pacote REV10 tem um. Testado depois, o REV10 cairia na tradução da REV J, não
acharia nenhum campo esperado e seria gravado **vazio**, marcado como degradado.
Aceito, silencioso e inútil — exatamente o tipo de falha que o resto do projeto
evita. Por isso o endpoint testa REV10 primeiro, e `bun run verificar` trava essa
ordem com um caso que afirma, em voz alta, que o detector da REV J engoliria o
pacote novo.

### Mapeamento

| REV10                                        | contrato         | observação                                              |
| -------------------------------------------- | ---------------- | ------------------------------------------------------- |
| `device_id`                                  | `id`             | mesma chave do provisionamento                          |
| `motor.temperature_c`                        | `tmotor`         |                                                         |
| `environment.temperature_c` / `humidity_pct` | `tamb` / `umid`  |                                                         |
| `motion.tilt_deg` / `vibration_rms_g`        | `incl` / `vibg`  | mesma convenção do modelo                               |
| `motion.impact_peak_g`                       | `impacto`        | pico separado do RMS, o que a REV J não distinguia      |
| `can.engine_rpm` / `engine_hours`            | `rpm` / `hmotor` |                                                         |
| `can.vehicle_speed_kmh`                      | `vel`            | km/h direto, **não** passa pela conversão de nós do GPS |
| `pressure.sensor_voltage_v`                  | `pressao`        | só depois da curva cadastrada no dispositivo            |
| `health.wifi_rssi`                           | `rssi`           |                                                         |
| `firmware_version`                           | `fw`             |                                                         |
| `alert.level`                                | `classe`         |                                                         |

Roll, pitch, estado do PTO e os diagnósticos do barramento não têm coluna própria
e **não se perdem**: o endpoint guarda o pacote inteiro em `bruto`, sob a chave
`rev10`. Nenhuma migração foi necessária para receber o REV10.

### O bar do firmware não vira o bar do score

O REV10 calcula pressão em bar a bordo. Esse número fica **fora** do score, pelo
mesmo motivo que o score que a REV J calculava a bordo ficava: quem sabe qual
sensor foi instalado e aferido é o cadastro do dispositivo, não o firmware. O
servidor refaz a conta a partir de `sensor_voltage_v` e da curva cadastrada.

Isso não é cerimônia. Os dois números discordarem é justamente o sinal de que o
divisor ou a calibração estão errados — e foi assim que o `10k/12k` apareceu.

### Campo ou bancada

O REV10 manda `profile`, que vem `bancada` por padrão. Só `physical` conta como
telemetria de campo; qualquer outro valor, e a ausência do campo, entram como
simulado e não abrem alerta na fila de ninguém. A regra é a mesma da REV J, e
deliberadamente invertida: errar para o lado de "isto é bancada" é reversível,
deixar dado de mesa passar por campo não é.

Placa real sobre a mesa continua sendo bancada. O que a plataforma precisa saber
não é se o hardware existe, é se alguém deve ser acionado pelo alerta.

### Pressão: a curva do SEN0257

O sensor deixou de ser indefinido. O DFRobot SEN0257 entrega 0,5–4,5 V para
0–16 bar, e `/provisionamento` já vem com esses quatro números marcados. É a curva
do **datasheet**, não uma aferição: enquanto não houver comparação contra um
manômetro conhecido, o bar é uma conversão plausível. Desmarcar a calibração
devolve a pressão para fora do score, que era o estado anterior.

---

## 6. Contrato do endpoint

`POST /api/public/telemetria` — autenticado por token de dispositivo (query `token=`
ou header `Authorization: Bearer`). Dois formatos aceitos:

- **`sam-001-rev-j`** — JSON nativo do firmware, detectado automaticamente.
- **`contrato-plano`** — querystring ou JSON plano, para firmwares próprios e testes
  com `curl`: `id`, `token`, `lat`, `lon`, `vel`/`speed`, `timestamp`, `bearing`,
  `altitude`, `sat`, `hdop`, `fix`, `fallback`, `tmotor`, `pressao`, `incl`,
  `vib`/`vibg`, `impacto`, `tamb`, `umid`, `rpm`, `carga`, `comb`, `hmotor`, `horas`,
  `dtc`, `vbat`, `rssi`, `fw`, `score_disp`, `classe`.

Resposta: `{ ok, score, faixa, scoreAmbiental, scoreMecanico, driverDominante,
recomendacao, narrativaCondutor, alertaAberto, perfil, origem, avisos, degradado,
motivoDegradacao, comandos }`.

`GET` no mesmo endereço devolve o contrato vigente, já documentado.

### Comandos: bloqueio remoto (desligar / ligar a máquina)

A plataforma não abre conexão com a placa; a placa é quem fala. Por isso o comando
de corte de ignição viaja **na resposta** do próprio POST de telemetria, e a
confirmação vem **no POST seguinte**:

| Sentido            | Onde                              | Formato                                                  |
| ------------------ | --------------------------------- | -------------------------------------------------------- |
| plataforma → placa | corpo da resposta 2xx, `comandos` | `[{ "id": "<uuid>", "tipo": "desligar" \| "ligar", "criadoEm": "<ISO>" }]` |
| placa → plataforma | querystring do próximo POST       | `cmd_ack=<id>[,<id>]` e/ou `bloqueio=1\|0` (estado do imobilizador) |

Regras que o firmware precisa honrar:

- **Executar com a máquina parada.** `desligar` é corte de ignição pelo relé; a
  placa espera velocidade zero (ou aciona a inibição de partida) — nunca mata um
  motor em movimento.
- **Confirmar.** `cmd_ack=<id>` no POST seguinte ao que executou. Reenviar o mesmo
  ack é seguro: a plataforma ignora repetição. Sem ack, `bloqueio=1` (ou `0`) também
  confirma o comando entregue cujo tipo bate com o estado.
- **Esperar repetição.** O comando em curso vem em **toda** resposta até ser
  confirmado ou cancelado; uma resposta perdida não perde o comando.
- **Um comando por vez.** Um pedido novo cancela o anterior ainda não executado;
  a placa só vê o vigente.

Estados na plataforma: `pendente` (pedido) → `entregue` (saiu numa resposta) →
`confirmado` (ack). A ficha do equipamento só mostra **Bloqueada** depois do ack —
nunca porque alguém clicou.

Situação por firmware: a **REV10** e a **REV11** ignoram o corpo das respostas 2xx
(`network.cpp` só imprime o corpo em recusa) e não têm relé de ignição — recebem o
comando, mas não executam nem confirmam; a ficha para em "entregue ao rastreador".
O **simulador /campo-3d** implementa o contrato inteiro (executa, reporta
`bloqueio` e manda `cmd_ack`), e é a referência para a próxima revisão da placa.

### Verificado contra a produção, não contra o documento

`scripts/testar-ingestao.sh` exercita o endpoint publicado com o pacote canônico de
`scripts/fixtures/`. Rodou 7/7 em 14/09/2026 contra `projeto-sompo.vercel.app`:

```bash
SAM_TOKEN=agr_... ./scripts/testar-ingestao.sh
```

| Código                   | Significado                                    | O que o firmware faz |
| ------------------------ | ---------------------------------------------- | -------------------- |
| `202`                    | pacote novo, **já gravado**                    | tira da fila         |
| `200` + `duplicate:true` | reenvio reconhecido, nada gravado de novo      | tira da fila         |
| `401`                    | sem token                                      | reenviar não adianta |
| `403`                    | token errado, ou cabeçalho divergindo do corpo | regravar o token     |
| `404`                    | dispositivo não provisionado                   | provisionar a placa  |
| `415`                    | Content-Type não suportado                     | corrigir o cabeçalho |
| `503`                    | não foi possível gravar                        | **reenviar**         |

**O teste que não dá para fazer só pelo HTTP.** Duas requisições concorrentes com a
mesma `(device_id, boot_id, sequence)` responderam uma `202` e uma `200`, e o banco
ficou com **uma** linha. É a diferença entre a dedupe ser garantida pelo índice único
e ser "garantida" pela consulta prévia — pela consulta, as duas passariam. O script
imprime a query de conferência ao final justamente porque o código HTTP sozinho não
distingue os dois casos.

**Os pacotes de teste vão como `bancada`, de propósito.** A regra de que pacote de
bancada não se disfarça de campo vale para quem testa também: marcados como
`physical`, os seis testes abririam alerta na fila de quem está em operação.

---

## 7. Decisões de modelagem do score (servidor)

- **Dois eixos combinados por noisy-or**: ambiental (água, chuva, solo, declive) e
  embarcado (inclinação, motor, pressão, vibração, CAN). Um trator pode se perder
  atolando na margem _ou_ fundindo o motor — um risco nunca cancela o outro.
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

1. repetir ERC/DRC **nativos** no EasyEDA Pro após qualquer edição — o que rodou foi
   verificador offline do gerador, que não equivale a ensaio elétrico;
2. conferir a pinagem E-B-C do lote de 2N2222A comprado;
3. **escolher e calibrar o sensor de pressão** (sem isso não há leitura em bar);
4. cotar os Gerbers com endereço/frete reais;
5. primeiro teste com fonte de bancada limitada em corrente;
6. ensaios de transientes e temperatura antes da ligação veicular;
7. terminação CAN de 120 Ω (JP1) só fechada se a placa estiver na ponta do barramento;
8. recotar os itens genéricos do BOM e resolver o MPU6050 esgotado.

### Plano de primeiro teste (relatório técnico, seção 12)

| Etapa        | Critério                                                       |
| ------------ | -------------------------------------------------------------- |
| Inspeção     | polaridade e orientação de D1–D4, U1, U4, Q1 e capacitores     |
| Continuidade | sem curto entre VIN/GND, 5V/GND e 3V3/GND                      |
| Energização  | fonte de bancada limitada, começar em 12 V **sem o ESP32**     |
| Saída        | confirmar +5 V, medir ripple, verificar aquecimento            |
| Módulo       | instalar o ESP32 desligado; conferir 3V3 e consumo             |
| Sensores     | conectar **um chicote por vez**                                |
| CAN          | testar com analisador ou nó conhecido, terminação correta      |
| 24 V         | só depois de 12 V estável; repetir temperatura e ripple        |
| Transientes  | laboratório e engenheiro responsável, ISO 7637-2 e ISO 16750-2 |

A ordem importa: energizar sem o ESP32 evita levar o módulo junto se o buck estiver
com defeito de montagem, e um chicote por vez isola qual sensor derruba o barramento.

## 8.1 Campo 3D — simulador dirigível (`/campo-3d`)

Um campo agrícola navegável em 3D que exercita a SAM-001 de ponta a ponta antes
de existir hardware montado. Não é maquete: a física alimenta os mesmos sensores,
o pacote gerado é idêntico ao do `buildJson()` do firmware, e com o envio ligado
ele percorre o pipeline real — endpoint, tradutor, modelo de risco, banco e telas.

**Riscos que dá para provocar dirigindo:** encosta (inclinação de tombamento),
margem do lago e do córrego (distância de água e várzea encharcada), trecho
pedregoso (vibração acima de 0,80 g), carga sustentada (superaquecimento), e por
injeção: vazamento hidráulico, DS18B20/DHT22/MPU6050 mudos e perda de Wi-Fi.

**Uma fonte de verdade para o relevo.** A mesma `alturaEm(x,z)` gera a malha que
se vê e a inclinação que o MPU6050 reporta. Se fossem duas, o trator poderia
parecer plano na tela enquanto o sensor acusasse 20°, e a demonstração perderia
o sentido.

**Perfil `simulador-3d`.** Os pacotes declaram esse perfil, e o servidor trata
como campo apenas o que vier como `physical`. Dado de demonstração entra marcado
como simulado, com auditoria `dados_sinteticos`, e não polui a fila de alertas de
quem está no trator.

### Achado do simulador: `ALERT_TEMPERATURE_C = 60` é baixo demais

Com a física calibrada para um diesel agrícola — ~78 °C em marcha lenta, ~90 °C em
trabalho de campo — o limiar de 60 °C do `config.h` **dispara permanentemente**.
Com o DS18B20 no bloco do motor, o buzzer tocaria o turno inteiro e o condutor
aprenderia a ignorá-lo, que é o pior resultado possível para um alarme.

Sugestão: 95 °C para atenção e 105 °C para crítico. Não alterei o `config.h` —
mudá-lo invalidaria a assinatura da entrega validada, e o número certo depende de
onde o sensor for fixado. O simulador exibe o aviso no painel enquanto o limiar
estiver nessa faixa.

## 9. Limitações do modelo (declarar, não esconder)

- Sem topografia real: `declividadePct` do eixo ambiental usa valor neutro fixo.
- Sem GPS na REV J: toda posição é a sede da fazenda, com o pacote marcado como
  degradado — a distância de água não é medida de verdade ainda.
- Sem buffer offline no firmware: pacote perdido sem Wi-Fi é pacote perdido.
- Sem rate limit na ingestão; mitigado em parte pela dedupe de alertas (15 min).
- O campo 3D é uma simulação plausível, não um gêmeo digital: os modelos térmico
  e hidráulico são de primeira ordem e têm constantes de tempo encurtadas para
  caber numa demonstração. Servem para exercitar o pipeline e treinar leitura de
  risco, não para prever o comportamento de um motor específico.
- Coeficientes calibrados sobre dados **sintéticos**. Nenhuma sinistralidade real da
  seguradora foi usada; toda avaliação carrega `dadosSinteticos: true`.

---

## 10. Onde estão os arquivos

Âncora TLS da plataforma, em `firmware/ca-raiz-plataforma.pem` — a raiz que o
`SAM_PLATFORM_ROOT_CA` do `config.local.h` carrega. Serve a qualquer revisão do
firmware que fale com `projeto-sompo.vercel.app`.

Versionado neste repositório, em `firmware/sam-001-rev-j/`:

Firmware ativo da placa física, em `firmware/sam-001.3-rev10/`:

- `SAM001_REV10/` — sketch modular para Arduino IDE: sensores, CAN J1939, alertas
  e a camada de rede de dois destinos;
- `SAM001_CAN_SIM/` — simulador J1939 para Arduino Uno/Nano com MCP2515;
- `API_PC/` — API Flask e painel local da bancada;
- `teste_host/` — compila e testa a fila no PC, sem placa (`rodar.sh`);
- `ALTERACOES_NO_REPOSITORIO.md` — o que mudou em relação ao ZIP entregue;
- `config.local.h.exemplo` — modelo da configuração local; o `config.local.h` de
  verdade guarda senha e token e **não é versionado**.

Registro validado da REV J, em `firmware/sam-001-rev-j/`:

- `sketch.ino`, `config.h`, `telemetry_core.hpp`, `libraries.txt` — firmware físico;
- `config.local.h.exemplo` — modelo da configuração local; o `config.local.h` de
  verdade guarda senha e token e **não é versionado**;
- `wokwi/` — `diagram.json` (15 componentes, 29 conexões), `config.h` e README;
- `validacao/` — relatório de validação, alterações da REV J, README da entrega,
  manifesto SHA-256, BOM e posições.

Fora do repositório, no pacote de entrega (binários grandes, não versionados):
projeto EasyEDA `.epro2`, Gerbers + furação, relatórios técnico e de custos em
DOCX/PDF, planilha de BOM/custos e diagramas PNG.
