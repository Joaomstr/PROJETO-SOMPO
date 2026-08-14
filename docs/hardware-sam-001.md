# SAM-001 — Sompo Agri Monitor

Especificação do rastreador embarcado e do contrato que ele fala com a plataforma.
Este documento é a fonte da verdade para qualquer mudança no firmware, na PCB ou
no endpoint de ingestão: se um dos três mudar, os outros dois se ajustam a partir daqui.

---

## 1. O que o SAM-001 é (e o que não é)

É o **sensor de campo**: mede, decide localmente o que fazer com buzzer e LED, e envia.

Não é o orquestrador do banco de dados. Ele nunca fala com o Postgres, nunca carrega
credencial de banco, e não calcula o score oficial. O caminho é sempre:

```
SAM-001 ──HTTPS──> POST /api/public/telemetria ──> servidor ──> Supabase
 (mede)              (autentica por token,              (grava telemetria,
                      busca clima e geofence,            alerta e auditoria)
                      calcula o score real)
```

Isso é deliberado: se a caixa for aberta no trator, o que se leva é um token
revogável em `/dispositivos` — não acesso ao banco da seguradora.

---

## 2. Sensores e módulos externos

Ficam fora da PCB, instalados nos pontos adequados do trator, ligados por chicote.

| Conector | Sensor | Modelo | Mede | Pinos |
|---|---|---|---|---|
| J1 | Temperatura do motor | DS18B20 | Motor / arrefecimento | 3 |
| J2 | Acelerômetro + giroscópio | MPU6050 | Vibração, inclinação, movimento anormal | 4 |
| J3 | Temperatura e umidade | DHT22 / AM2302 | Condições ambientais | 3 |
| J4 | GPS | NEO-6M | Localização e deslocamento | 4 |
| J5 | Pressão | 0–10 bar, saída analógica | Hidráulico / óleo | 4 |
| J6 | Expansão | I²C | Sensor futuro | 4 |

## 3. Componentes da PCB

| Grupo | Componente | Modelo | Função |
|---|---|---|---|
| Controle | ESP32 | ESP32-DEVKITM-1 | Processamento, regras de risco e Wi-Fi |
| Alimentação | Borne 2P | KF301-2P | Entrada 12–24 V |
| Proteção | Fusível | 5×20 mm | Sobrecorrente |
| Proteção | TVS | SMBJ33CA | Transientes/surtos |
| Proteção | MOSFET P | AO4407A | Polaridade reversa |
| Conversão | Regulador buck | LM2596S-5.0 | 12–24 V → 5 V |
| Conversão | Diodo Schottky | SS34 | Conversor buck |
| Conversão | Indutor | L1 | Conversor buck |
| Filtragem | Capacitores | 470 µF / 10 µF / 100 nF | Estabilização |
| CAN | Transceptor | SN65HVD230 | ESP32 ↔ barramento CAN |
| CAN | Borne 3P | Terminal Block 3P | CANH, CANL, GND |
| CAN | Resistor | 120 Ω | Terminação |
| CAN | Jumper | Header 1×2 | Ativa/desativa terminação |
| Alerta | Transistor | 2N2222 | Aciona buzzer sem sobrecarregar GPIO |
| Alerta | Buzzer | Buzzer 5 V | Alerta sonoro |
| Status | LED verde ×4 | — | Power, ESP32, sensores, comunicação |
| Status | LED vermelho ×1 | — | Alerta/falha |
| Sensores | Resistor 4,7 kΩ | — | Pull-up DS18B20 |
| Sensores | Resistor 10 kΩ | — | Pull-up DHT22 |
| LEDs | Resistores 1 kΩ | — | Limitação |
| Buzzer | Resistor 10 kΩ | — | Pull-down do transistor |
| Conectores | 3P ×2 / 4P ×4 | — | J1, J3 / J2, J4, J5, J6 |

---

## 4. Pinagem adotada pelo firmware

Escolhida para não brigar com o Wi-Fi nem com os pinos de strapping do ESP32.

| GPIO | Função | Observação |
|---|---|---|
| 4 | DS18B20 (J1) | Pull-up 4,7 kΩ |
| 21 / 22 | I²C SDA / SCL | MPU6050 (J2) e expansão (J6) no mesmo barramento |
| 27 | DHT22 (J3) | Pull-up 10 kΩ |
| 16 / 17 | UART2 RX / TX | GPS NEO-6M (J4), 9600 baud |
| 34 | Pressão (J5) | **ADC1**, entrada apenas |
| 35 | Leitura da alimentação | **ADC1**, divisor para 12–24 V |
| 5 / 18 | CAN TX / RX | SN65HVD230, 250 kbit/s |
| 13 / 14 / 26 / 33 | LEDs ESP32 / sensores / comunicação / alerta | 1 kΩ em série |
| 25 | Buzzer | Via 2N2222 |

**Três regras que essa pinagem respeita:**

1. **Leitura analógica só em GPIO 32–39 (ADC1).** O ADC2 do ESP32 fica indisponível
   quando o Wi-Fi está ligado — e este firmware vive conectado. Pressão em 34 e
   alimentação em 35 nunca conflitam.
2. **O DHT22 saiu do GPIO16.** Ele ocupava o RX padrão da UART2, que agora é do GPS.
3. **Nada em GPIO 0, 2, 12 e 15** (strapping): um sensor puxando esses pinos no boot
   impede a placa de iniciar.

---

## 5. Pontos elétricos a resolver antes de energizar

- **Divisor no sensor de pressão (obrigatório).** Sensor industrial 0–10 bar entrega
  **0,5–4,5 V**; o ADC do ESP32 satura em 3,3 V e passa a queimar acima disso.
  Usar R1 = 10 kΩ em série e R2 = 20 kΩ para GND (fator 0,667 → 4,5 V vira 3,0 V).
  O firmware já desfaz esse divisor e trata o offset de 0,5 V — se mudar os
  resistores, ajustar `DIVISOR_PRESSAO` no `.ino`.
- **Divisor na leitura de alimentação.** R1 = 100 kΩ / R2 = 15 kΩ (fator 0,130):
  24 V viram ~3,1 V. Constante `DIVISOR_VIN`.
- **Remoção do AMS1117** (já mapeada por você): faz sentido se o LM2596 alimenta o
  DEVKITM-1 pelo pino 5 V, porque a própria devkit regula para 3,3 V. Atenção: se
  em algum momento migrar para o módulo ESP32-MINI-1 nu, o 3,3 V volta a ser
  responsabilidade da PCB.
- **J2, J4, J5 e J6 de 3 para 4 pinos** (já mapeado por você): necessário — MPU e
  expansão precisam de SDA+SCL, o GPS precisa de TX+RX, e J5 ganha o retorno de
  blindagem do chicote.
- **Terminação CAN de 120 Ω** só fechada se a SAM-001 estiver em uma das pontas do
  barramento. No meio da rede, jumper aberto — duas terminações a mais derrubam o
  barramento inteiro.
- **NEO-6M em 3,3 V.** Muitos módulos aceitam 5 V na alimentação mas entregam TX em
  nível 3,3 V; conferir a variante antes de ligar no 5 V.

---

## 6. Contrato: do sensor até o modelo de risco

Tudo o que o SAM-001 envia, e onde cada coisa vai parar.

| Sensor / origem | Parâmetro HTTP | Unidade | Coluna no banco | Entra no score? |
|---|---|---|---|---|
| — | `id` | texto | `device_id` | autenticação |
| — | `token` (ou header `Authorization: Bearer`) | texto | *nunca gravado* | autenticação |
| NEO-6M | `lat`, `lon` | graus decimais | `lat`, `lon` | sim — distância de água |
| NEO-6M | `vel` (ou `speed` em nós) | km/h | `velocidade_kmh` | sim |
| NEO-6M | `bearing`, `altitude`, `sat`, `hdop` | numéricos | idem | contexto |
| NEO-6M | `timestamp` | epoch (s) | `medido_em` | — |
| NEO-6M | `fix`, `fallback` | "1"/"0" | `fix_valido`, `posicao_fallback` | confiança |
| DS18B20 | `tmotor` | °C | `temperatura_motor_c` | **sim — peso 34** |
| Pressão 0–10 bar | `pressao` | bar | `pressao_bar` | **sim — peso 26** |
| MPU6050 | `incl` | graus | `inclinacao_graus` | **sim — peso 38** |
| MPU6050 | `vib` (m/s²) ou `vibg` (g) | — | `vibracao_g` | **sim — peso 22** |
| MPU6050 | `impacto` | g | `pico_impacto_g` | sim |
| DHT22 | `tamb` | °C | `temperatura_ambiente_c` | sim — peso 10 |
| DHT22 | `umid` | % | `umidade_ar_pct` | sim — peso 8 |
| CAN | `rpm` | rpm | `rpm_motor` | sim — peso 12 |
| CAN | `carga` | % | `carga_motor_pct` | sim — peso 10 |
| CAN | `comb` | % | `nivel_combustivel_pct` | não — contexto |
| CAN | `hmotor` | h | `horas_motor` | não — contexto |
| CAN | `horas` | h contínuas | — | sim — jornada |
| CAN | `dtc` | texto | `codigo_falha_can` | **não — vira alerta direto** |
| Divisor Vin | `vbat` | V | `bateria_v` | não |
| ESP32 | `rssi`, `fw` | — | `rssi_wifi`, `firmware` | não |
| ESP32 | `score_disp`, `classe` | — | `score_dispositivo`, `classificacao_dispositivo` | não — conferência |

### Resposta do servidor

```json
{ "ok": true, "score": 72.4, "faixa": "alto",
  "scoreAmbiental": 31.0, "scoreMecanico": 60.1,
  "driverDominante": "Temperatura do motor",
  "recomendacao": "...", "narrativaCondutor": "...",
  "alertaAberto": true, "degradado": false, "motivoDegradacao": null }
```

O firmware usa `faixa` para decidir buzzer e LED de alerta.

---

## 7. Decisões de modelagem que valem explicar na banca

- **Dois eixos de risco, combinados por "noisy-or".** Ambiental (água, chuva, solo,
  declive) e embarcado (motor, óleo, inclinação, vibração, CAN). Um trator pode se
  perder atolando na margem *ou* fundindo o motor — um risco nunca cancela o outro,
  e dois riscos médios somam para um risco alto.
- **Inclinação é o maior peso do bloco embarcado (38).** Tombamento é o sinistro de
  maior severidade em máquina agrícola e o único que também é risco de vida.
- **Código de falha da ECU não entra no score.** É uma afirmação do fabricante, não
  uma probabilidade estimada por nós: vira alerta próprio, com severidade própria.
  Diluí-lo como "mais um peso" seria desonesto com a evidência.
- **Sensor ausente nunca vira zero.** Falta de leitura usa valor neutro documentado
  (`MECANICAS_NEUTRAS`), que normaliza para zero de agravamento. Zero bar de pressão
  é uma emergência real — não pode ser confundido com "sem dado".
- **O score do firmware nunca substitui o do servidor.** Fica gravado só para
  conferência: o servidor enxerga clima e geofence, o ESP32 não.
- **Sem fix de GPS, a posição cai para a sede da fazenda** cadastrada no
  provisionamento, com o pacote marcado como `posicao_fallback` e a avaliação como
  degradada, com motivo explícito. Nunca uma coordenada inventada sem aviso.

---

## 8. Limitações conhecidas (declarar, não esconder)

1. **Sem topografia real.** `declividadePct` do eixo ambiental usa valor neutro fixo;
   a inclinação medida pelo MPU6050 cobre o risco de tombamento, mas não substitui um
   modelo digital de elevação.
2. **Mapeamento CAN é o padrão J1939 genérico.** Cada fabricante pode divergir nos
   PGNs — validar contra a ECU real do trator do piloto antes do teste em campo.
3. **TLS sem validação de certificado** (`setInsecure()`). O que autentica o
   dispositivo é o token; para produção com dado sensível, embutir o certificado raiz.
4. **Sem buffer offline.** Pacote perdido sem Wi-Fi é pacote perdido. Próximo passo
   natural: fila em SPIFFS/NVS com reenvio.
5. **Sem rate limit no endpoint.** Um token vazado pode inundar a base. Mitigado
   parcialmente pela deduplicação de alertas (janela de 15 min), não pela ingestão.
6. **Coeficientes calibrados sobre dados sintéticos.** Nenhuma sinistralidade real da
   Sompo foi usada. Toda avaliação carrega `dadosSinteticos: true`.
