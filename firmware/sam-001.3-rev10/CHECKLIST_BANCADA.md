# Checklist curto — apresentação SAM-001.3

## Antes de energizar

- [ ] P1 e USB não estão conectados ao mesmo tempo.
- [ ] Sem ponte de solda visível; polaridades conferidas.
- [ ] Resistência entre GND–5 V e GND–3,3 V não indica curto permanente.
- [ ] J1/J2/J3 em 3,3 V; J5 em 5 V.
- [ ] Para CAN com dois nós, CANH–CANL mede aproximadamente 60 Ω desligado.

## Firmware e sensores

- [ ] Arduino IDE compila e grava o firmware REV10.
- [ ] `STATUS` mostra MY18E20, DHT22, MPU6050 e SEN0257 válidos.
- [ ] `ZERO_IMU` foi executado com a placa na posição de referência.
- [ ] `BUZZER_TEST` e LEDs foram conferidos.
- [ ] Pressão faz sentido; alarme de limite continua desativado até calibração.

## API e CAN

- [ ] Computador e ESP32 estão na mesma rede.
- [ ] `API_URL` usa o IPv4 do computador, não `localhost`.
- [ ] Painel abre em `http://127.0.0.1:5000`.
- [ ] CSV recebe novas linhas.
- [ ] Simulador usa 250 kbit/s e o clock correto do MCP2515.
- [ ] `STATUS` da SAM mostra CAN `ONLINE` e contador de quadros subindo.

## Plano B

- [ ] Levar fonte de bancada/cabo correto, multímetro e fios CAN curtos.
- [ ] Levar capturas do painel e um CSV já preenchido.
- [ ] Não testar no CAN real do carro durante a apresentação.
