# Protocolo CAN da demonstração

Configuração: CAN clássico, 250 kbit/s, identificadores estendidos de 29 bits e codificação compatível com os três PGNs J1939 abaixo.

| ID estendido | PGN | Período do simulador | Dado usado pela SAM |
|---:|---:|---:|---|
| `0x0CF00400` | 61444 / EEC1 | 100 ms | RPM em bytes 4–5, little-endian, resolução 0,125 rpm/bit |
| `0x18FEF100` | 65265 / CCVS1 | 100 ms | velocidade em bytes 2–3, little-endian, resolução 1/256 km/h/bit; estado PTO nos 5 bits inferiores do byte 7 |
| `0x18FEE500` | 65253 / HOURS | 1 s | horas do motor em bytes 1–4, little-endian, resolução 0,05 h/bit |

Os números dos bytes acima seguem a notação humana começando em 1. No código C/C++, os índices correspondentes começam em 0.

O endereço de origem do simulador é `0x00`. Os quadros têm oito bytes; campos que não fazem parte desta demonstração são enviados como `0xFF`.

## Diagnóstico rápido

| Sintoma | Verificação |
|---|---|
| Simulador diz que envia, SAM recebe zero quadros | CANH/CANL invertidos, falta de GND comum, bitrate ou cristal errado |
| MCP2515 entra em erro após alguns segundos | nenhum nó está dando ACK; na bancada deixe `CAN_LISTEN_ONLY=false` |
| Valores aparecem absurdos | IDs ou posições de bytes diferentes desta tabela |
| CANH–CANL mede ~120 Ω desligado | há apenas uma terminação |
| CANH–CANL mede ~40 Ω desligado | há três terminações; remova uma |
| CANH–CANL mede ~60 Ω desligado | duas terminações em paralelo, valor esperado |
