# SAM-001 — SOMPO AGRI MONITOR — Entrega REV J

Data da consolidação: 14/08/2026.

## Resultado

Esta pasta reúne a nova versão do projeto EasyEDA Pro, fabricação, Wokwi,
firmware, relatórios, planilha de custos, diagramas, fontes e validação.
O arquivo original não foi sobrescrito.

Classificação: **protótipo automotivo de engenharia**. O pacote passou pelos
verificadores offline, mas não é uma ECU homologada. A liberação para ligação
real no trator depende dos testes físicos descritos no relatório técnico.

## Pastas

- `01_EasyEDA`: projeto REV J e cópia identificada do original.
- `02_Fabricacao`: Gerbers, furação, BOM, posições e pré-visualização.
- `03_Wokwi`: `diagram.json`, sketch e bibliotecas para importação no Wokwi.
- `04_Firmware`: projeto da placa física, configuração e testes de núcleo.
- `05_Documentos`: relatórios técnico e de custos em DOCX/PDF.
- `06_Planilhas`: BOM/custos, pinagens, fontes e verificações em XLSX.
- `07_Diagramas`: arquitetura, alimentação, conectores e firmware.
- `08_Fontes`: CSVs com URLs e data de consulta.
- `09_Validacao`: resultados ERC/DRC offline e verificação final.

## Arquivos principais

1. `01_EasyEDA/ProPrj_SAM-001_FINAL_REV_J_AUTOMOTIVA.epro2`
2. `02_Fabricacao/SAM-001_GERBERS_REV_J_AUTOMOTIVA.zip`
3. `SAM-001_Wokwi_REV_J.zip`
4. `04_Firmware/SAM-001_Firmware_Fisico_REV_J.zip`
5. `05_Documentos/SAM-001_Relatorio_Tecnico_REV_J.pdf`
6. `05_Documentos/SAM-001_Relatorio_Custos_REV_J.pdf`
7. `06_Planilhas/SAM-001_BOM_Custos_REV_J.xlsx`

## Correções centrais

- AO4407A removido; D4 STPS2H100UY de 100 V em série.
- TVS movido para depois da proteção de polaridade.
- P6SMB33CA substituído por SM8S30AHM3/I automotivo.
- LM2596 ambíguo substituído pelo TL2575HV-05QKTTRQ1 exato.
- Capacitor de entrada alterado para 100 µF/100 V.
- Indutor fechado em 330 µH/3,1 A com verificação de ripple.
- GPIO23 substitui GPIO16 e GPIO32 substitui GPIO17 no módulo oficial de 34 pinos.
- Pressão preparada por divisor 10k/10k e 100 nF, sem conversão inventada para bar.
- Wokwi e firmware usam a mesma lógica com perfis de simulação/físico.

## Verificações concluídas

- ERC offline: 0 erros.
- DRC offline: 0 erros.
- Integridade do `.epro2` e Gerber ZIP: aprovada.
- `diagram.json`: 15 componentes, 29 conexões e pinos oficiais validados.
- Firmware core: 7/7 testes aprovados.
- DOCX/PDF/XLSX: renderizados e revisados visualmente.

## Pendências que não podem ser resolvidas apenas em arquivo

- repetir ERC/DRC nativos no EasyEDA Pro depois de qualquer edição;
- conferir a pinagem E-B-C do lote de 2N2222A comprado;
- escolher e calibrar o sensor de pressão;
- cotar os Gerbers com endereço/frete reais;
- testar primeiro com fonte de bancada limitada em corrente;
- realizar ensaios de transientes/temperatura antes de ligação veicular.

