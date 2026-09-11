# REV10 no repositório — o que mudou em relação ao ZIP entregue

O pacote `SAM001_ARDUINO_IDE_FINAL_REV10_20260910.zip` entrou aqui como veio.
**Dois arquivos foram alterados depois**, e este documento existe para que a
diferença não precise ser redescoberta lendo diff.

`sha256sum -c MANIFEST_SHA256_ENTREGA.txt` confirma: 23 dos 25 arquivos seguem
idênticos bit a bit; só `SAM001_REV10/config.h` e `SAM001_REV10/network.cpp`
divergem. O manifesto é o registro do que foi entregue, não do que está gravado
na placa hoje.

| Arquivo | SHA-256 na entrega | SHA-256 atual |
| --- | --- | --- |
| `SAM001_REV10/config.h` | `69f675fd…3ed1dccf` | `2a3f0f42…8e69b1ba` |
| `SAM001_REV10/network.cpp` | `e716f5a9…8dfb107d6e` | `1f0337ad…3b480aca` |

---

## 0. GPS em J4 — o elo que faltava para o gêmeo digital

O firmware entregue dizia, no cabeçalho, "GPS permanece adiado. J4 nao e usado
por este firmware", e mandava `location: {enabled: false, reason: "GPS_ADIADO"}`.

**Isso sozinho impediria a placa de aparecer no gêmeo digital.** Não por
degradação: por exclusão explícita. Sem `lat`/`lon` o endpoint usa a sede da
fazenda e marca o pacote como `posicao_fallback`; `src/simulador/gemeo/frota.ts`
tem um `continue` para exatamente esse selo, que joga a máquina na lista de "sem
posição". Ela nunca entraria no terreno 3D.

O que passou a existir:

- `nmea.h` — parser NMEA puro, sem Arduino: checksum XOR, extração de campos,
  conversão `ddmm.mmmm` → graus decimais, GGA e RMC. Fica separado do resto pelo
  mesmo motivo que `sam_math.h` fica: parser de texto é onde erro se esconde, e
  coordenada errada não parece errada, continua sendo um número plausível.
- `gps.h` / `gps.cpp` — `HardwareSerial(2)` em J4, RX no GPIO 27 e TX no GPIO 32,
  9600 baud. Aceita qualquer talker (`GP`, `GN`, `GL`), porque receptor
  multi-GNSS emite `GN` e casar só com `GP` faz o módulo parecer mudo enquanto
  ele fala o tempo todo.
- **Fix velho não é fix.** Passados 10 s sem posição nova, o snapshot volta a
  dizer que não tem. Mostrar a última posição conhecida como atual deixa a
  máquina parada onde ela não está, e no gêmeo isso é pior que não mostrar nada,
  porque parece dado.
- Diagnóstico da UART no pacote: bytes recebidos, sentenças lidas e erros de
  checksum. Na bancada, módulo mudo e baud errado dão o mesmo sintoma (nenhuma
  posição) e pedem consertos opostos — esses três contadores separam os casos.

`teste_host/test_nmea.cpp` roda 34 casos contra sentenças reais, incluindo
coordenada do hemisfério sul, sentença sem fix, checksum corrompido e o erro
clássico de ler `4807.038` como se já fosse decimal.

**Falta o módulo físico.** J4 sempre teve o conector, os 3,3 V e os pinos; o que
não existe é um receptor plugado nele. O firmware já está pronto para quando
houver, e sem ele o pacote sai dizendo `SEM_DADO_NA_UART`.

---

## 1. O divisor de pressão estava com o resistor errado

O `config.h` entregue declarava:

```cpp
constexpr float PRESSURE_DIVIDER_RATIO = 10.0F / 22.0F; // R12/(R11+R12) = 10k/(12k+10k)
```

A BOM da placa fabricada lista `R9-R12, 10 kohm, 4`. Os quatro resistores são de
10 kΩ, então a razão é 10/(10+10). O documento de hardware do projeto e o
firmware REV J concordam com a BOM; o REV10 era a única fonte divergente.

O efeito era um erro sistemático de 10% para cima em **toda** leitura de pressão,
porque a razão entra como divisor na reconstrução da tensão do sensor:

| Situação | Tensão real no sensor | O que o REV10 reportava |
| --- | --- | --- |
| Sensor em repouso | 0,5 V → 0 bar | 0,55 V → ~0,2 bar |
| Meia escala | 2,5 V → 8 bar | 2,75 V → 9,0 bar |
| Fundo de escala real | 4,5 V → 16 bar | satura em 16 bar já perto de 14,5 bar |

Corrigido para `10.0F / 20.0F`. **As fontes estão em conflito e só o multímetro
decide.**

| Fonte | R11 | Razão |
| --- | --- | --- |
| BOM da placa fabricada (`R9-R12, 10 kohm, 4`) | 10 kΩ | 0,500 |
| `docs/hardware-sam-001.md` | 10 kΩ | 0,500 |
| Firmware REV J (`PRESSURE_DIVIDER_GAIN = 2.0`) | 10 kΩ | 0,500 |
| `config.h` do REV10 como entregue | 12 kΩ | 0,455 |
| Relatório de sensores de 11/09/2026 | 12 kΩ | 0,455 |

O valor atual segue a BOM, que é o documento com que a placa foi fabricada. Mas a
decisão deixou de ser irreversível: **o pacote passou a levar `gpio34_v`**, a
tensão medida no pino antes de desfazer o divisor, junto com `divider_ratio`. Com
as duas, uma razão errada vira um número a corrigir no servidor, não uma
regravação da placa. `gpio34_v` cai na coluna `pressao_gpio_v`, que já existia.

Medir R11 encerra o assunto em trinta segundos e vale a pena fazer.

## 2. O firmware não conseguia falar com a plataforma

`postJson()` tinha um `return false` explícito para qualquer URL `https://`. O
painel Flask local usa HTTP, então na bancada isso não aparecia — mas fechava a
porta para a plataforma, que é HTTPS.

O que passou a existir:

- `WiFiClientSecure` quando a URL é `https://`, com timeout de 8 s, porque o
  aperto de mão TLS não cabe nos 2,5 s que bastavam para HTTP puro;
- o token do dispositivo em `Authorization: Bearer`, fora da URL, porque o
  endereço inteiro entra no log de acesso do servidor;
- cada recusa imprime o **corpo da resposta**, que é onde o servidor explica
  token inválido ou dispositivo não provisionado.

`SAM_TLS_INSECURE` vem `1`: cifra sem conferir a identidade do servidor, e o
firmware anuncia isso no Serial no primeiro envio. Para campo, `0` mais a raiz da
CA em `SAM_TLS_ROOT_CA` — e aí o relógio passa a importar, porque validar
certificado é comparar datas e o ESP32 acorda em 1970.

## 3. Dois destinos, com pendência por destino na fila

O mesmo pacote vai para o painel local e para a plataforma. O painel é a rede de
segurança da apresentação; a plataforma é onde o dado vira score, alerta e
histórico.

A fila existente avançava quando o envio dava certo. Com dois destinos isso
duplicaria pacote: se a plataforma caísse, o painel local receberia o mesmo
pacote a cada nova tentativa. Então cada entrada da fila passou a carregar uma
**máscara de quais destinos ainda faltam** — cada um recebe uma vez e só, com
backoff próprio, e um fora do ar não atrasa nem duplica no outro.

`teste_host/rodar.sh` prova exatamente essa propriedade, no PC, sem placa.

## 4. Segredos fora do git

Senha de Wi-Fi e token saíam versionados no `config.h`. Agora `config.h` só
define padrões, sobrepostos por `config.local.h` via `__has_include` — arquivo
que o `.gitignore` pega em qualquer nível. Modelo em `config.local.h.exemplo`.

Sem o arquivo local a placa **compila e liga**: lê sensores, acende LED, toca
buzzer e imprime no Serial. Só não transmite.

## 5. O campo `profile`

Novo no pacote JSON. A plataforma só trata `physical` como telemetria de campo;
qualquer outro valor, e a ausência do campo, entram como bancada e não abrem
alerta na fila de ninguém. O padrão é `bancada`.

Placa real sobre a mesa continua sendo bancada: o que a plataforma precisa saber
não é se o hardware existe, é se alguém deve ser acionado pelo alerta.

---

## O que NÃO foi verificado aqui

A compilação completa na Arduino IDE. O ambiente deste repositório não tem o core
do ESP32 instalado. O que foi verificado, e é reproduzível por `teste_host/rodar.sh`:

- `network.cpp` compila limpo com `-Wall -Wextra`, nos dois caminhos de TLS;
- `config.h` resolve corretamente com e sem `config.local.h`;
- a lógica da fila de dois destinos se comporta, incluindo a ausência de duplicata.

Os stubs em `teste_host/stubs/` imitam só as assinaturas da API do Arduino que
`network.cpp` usa. **Rode "Verificar" na Arduino IDE antes de gravar.**
