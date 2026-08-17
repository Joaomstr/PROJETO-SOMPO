# Alterações realizadas — SAM-001 REV J

## Esquemático e energia

- arquitetura de entrada corrigida para `P1 → F1 → D4 → VIN_PROTECTED`;
- D1 TVS conectado de VIN_PROTECTED a GND após o diodo série;
- U1 definido como TL2575HV-05QKTTRQ1, com pinos VIN, SW, GND, FB e ON/OFF;
- D2, L1 e capacitores conectados ao buck conforme a topologia recomendada;
- C1 elevado a 100 V e L1 fechado em 330 µH/3,1 A;
- sensores externos mantidos somente em J1–J6;
- CAN, terminação selecionável, buzzer, LEDs e pressão revisados.

## PCB

- PCB de duas camadas, 120 × 90 mm;
- planos de GND, trilhas de alimentação mais largas e 4 furos M3;
- keepout da antena do ESP32 e afastamento do buck;
- CAN junto ao borne, conectores na borda e serigrafia funcional;
- 3.782 segmentos de trilha e 82 vias.

## Software e documentação

- `diagram.json` Wokwi completo;
- firmware C++ com sensores, ADC, alertas, LEDs, buzzer, TWAI, Wi-Fi, HTTP e JSON;
- perfis Wokwi/placa física sem duplicação da lógica de controle;
- relatórios técnico e de custos, planilha, diagramas e arquivos de fontes;
- validação final automatizada com zero erros no pacote.

