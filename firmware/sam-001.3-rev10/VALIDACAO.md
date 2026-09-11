# Validação do pacote final

Data: 10 de setembro de 2026.

## Testes concluídos

- estrutura completa do projeto Arduino IDE e nomes corretos das duas pastas de sketch;
- auditoria da pinagem fixa da PCB SAM-001.3;
- teste C++ dos cálculos do SEN0257 e divisor R11/R12;
- teste C++ da decodificação dos PGNs J1939 usados no simulador;
- quatro testes da API: saúde, validação, chave opcional, armazenamento CSV/JSONL e leitura do último pacote;
- validação sintática do código Python.

## Resultado

Todos os testes acima passaram.

A compilação cruzada completa da ESP32 não foi concluída neste ambiente porque o espelho da ferramenta Xtensa apresentou divergência de checksum. A instalação foi interrompida, sem ignorar a verificação de integridade. Portanto, antes de gravar a placa, execute **Verificar** na Arduino IDE com o núcleo oficial da Espressif e as bibliotecas indicadas.

Isso foi uma limitação segura do ambiente de validação, não um erro de compilação emitido pelo firmware.
