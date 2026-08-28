# Frente 2 — Terreno real (o gêmeo de verdade)

O campo 3D deixou de ser sempre o mesmo relevo inventado. Ele continua nascendo
procedural — bit a bit igual ao de antes — mas agora pode ser substituído, ao
vivo e sem deploy, pelo relevo REAL da fazenda, lido de um MDE (GeoTIFF de
elevação). E o tamanho do campo passou a sair da área cadastrada da unidade em
vez de ser 800 m para todo mundo.

---

## 1. O que mudou, arquivo a arquivo

### `src/dominio/campo3d/terreno.ts` (reescrito, interface pública preservada)

Ganhou o contrato do §3 de `CONTRATO-FRENTES.md`, sem quebrar nada do que já
exportava:

```ts
export interface GradeTerreno { fonte: "procedural" | "mde"; lado; res; alturas; rotulo }
export function definirGradeReal(g: GradeTerreno): void;
export function voltarAoProcedural(): void;
export function gradeAtual(): GradeTerreno;
export function aoTrocarGrade(cb: () => void): () => void; // devolve cancelador
```

`LADO`, `METADE` e `PASSO_M` passaram de `const` para `export let`, recalculados
a cada troca de grade (ligação viva do ESM — quem importou enxerga o valor novo
sem reimportar).

Acréscimos além do contrato mínimo, todos aditivos:

| Export | Para quê |
| --- | --- |
| `LADO_REFERENCIA` (800) | escala em que a geografia procedural foi desenhada |
| `ladoDaArea(areaHa)` | 1 ha = 10 000 m², logo 64 ha = 800 m exatos |
| `ajustarCampoAArea(areaHa)` | põe o campo no tamanho real da fazenda |
| `definirAguaReal(poligonos)` | corpos d'água reais (geofences) em metros locais |
| `temAguaConhecida()` | o campo sabe onde está a água, ou não sabe? |
| `SEM_AGUA_M` (9999) | sentinela explícita de "sem dado de água" |
| `Fonte` | tipo da fonte da grade |

`NIVEL_AGUA` e `VARZEA_EXTRA_M` também viraram `export let` (precisam acompanhar
a escala do campo e o nível do relevo real). `LAGO`, `CORREGO`, `ENCOSTA`,
`PEDREGULHO`, `SEDE`, `ESTRADA` e `PARTIDA` continuam `export const`, mas agora
são objetos MUTÁVEIS que espelham a feição no campo em uso — `cenario.ts` e
`minimapa.tsx` seguem lendo `LAGO.x` e recebem o valor certo.

### `src/dominio/campo3d/mde.ts` (novo)

Leitor de GeoTIFF de elevação, escrito à mão. Cobre TIFF clássico (little e big
endian), strips e tiles, 8/16/32/64 bits, inteiro com e sem sinal e ponto
flutuante, compressão nenhuma / PackBits / LZW / Deflate, preditor horizontal, e
as tags GeoTIFF de escala e amarração (33550, 33922, 34264, 34735). Recusa com
mensagem clara o que não cobre: BigTIFF, JPEG-no-TIFF, preditor de ponto
flutuante e bandas em planos separados.

Também mora aqui o codec de persistência (`alturasParaBase64` /
`base64ParaAlturas`, int16 em decímetros) e `latLonParaLocalM` — ver §3.

### `src/dominio/campo3d/terreno.functions.ts` (novo)

`obterGradeTerreno`, `salvarGradeTerreno`, `removerGradeTerreno`. Padrão de
`mapa.functions.ts`: `requireSupabaseAuth` na leitura, `exigirAdmin` +
`supabaseAdmin` na escrita, registro em `auditoria`, e nada de sucesso
silencioso — toda falha volta `degradado: true` com motivo.

### `src/routes/campo-3d.tsx`

Painel **"Gêmeo digital do terreno"** no topo da lateral: seletor de fazenda,
grade em uso (`gradeAtual().rotulo`, fonte, lado, amostras), botão **"Mudar para
gêmeo"** (upload), **"Voltar ao procedural"**, "Descartar o relevo salvo desta
fazenda", e link para o GeoTIFF de exemplo. Selo no cabeçalho dizendo
`relevo procedural` ou `relevo real (MDE)`.

Também corrigido o erro de prettier pré-existente (o `<Link to="/provisionamento">`).

Uma mudança de comportamento vizinha, deliberada: a sede que ancora a telemetria
em lat/lon passou a vir da **mesma** fazenda escolhida no painel do gêmeo (antes
vinha só do `deviceId`). Sem isso a máquina andaria no relevo de uma unidade e
apareceria no mapa em cima de outra.

### `supabase/migrations/20260826120000_grades_terreno.sql` + `supabase/consolidado/schema-completo.sql`

Tabela `grades_terreno`. Os dois arquivos conferem byte a byte (regra do
`AGENTS.md`).

### `public/exemplos/mde-fazenda-exemplo.tif` (novo, 18 KB)

GeoTIFF de elevação gerado para a demonstração: 96×96 px, int16, sem compressão,
CRS geográfico (WGS84), pixel de ~0,33″ (~9,3 m), amarrado em −21,175 / −47,810
(região de Ribeirão Preto). Relevo reconhecível: morro a noroeste, baixada a
sudeste, ondulação de fundo. Existe porque não há MDE real no repositório e o
fluxo precisa ser demonstrável sem caçar arquivo.

---

## 2. As decisões onde havia mais de um caminho

### 2.1 O que fazer com as feições codificadas no modo MDE

**Decisão: as feições de POSIÇÃO ARBITRÁRIA deixam de existir; o que é
DERIVÁVEL do relevo passa a ser derivado dele.**

Lago, córrego, encosta, pedregulho e estrada foram desenhados em coordenadas
inventadas de um campo inventado. Mantê-los sobre um MDE real produziria
exatamente a coisa que descredibiliza um gêmeo digital: um lago sintético
boiando no meio do relevo verdadeiro, com o modelo de risco alertando sobre uma
água que não existe naquela fazenda. Então, em modo MDE, raios e larguras vão a
zero — o que também apaga a geometria correspondente no cenário 3D.

O que sobrevive, e de onde passa a sair:

| Propriedade | No MDE, vem de |
| --- | --- |
| `zonaEm` → `"declive"` | inclinação real do MDE (> 8°), não mais um círculo desenhado |
| `rugosidadeEm` | resíduo do micro-relevo em relação ao plano local |
| `encharcamentoEm` | baixada plana (percentil 15 de cota **e** declive < 6°) + margem de água real |
| `distanciaAguaM` | **só** geofence real (Overpass). Sem ela: `SEM_AGUA_M` + `temAguaConhecida() === false` |
| `atritoEm` / `rolamentoEm` | mesmas leis físicas, alimentadas pelos valores acima |
| `zonaEm` → `"sede"` | a origem (0,0), que **é** a coordenada cadastrada da fazenda |

Dois pontos que merecem destaque:

- **Água.** É o único caso em que me recusei a inventar. O projeto já tem
  corpos d'água reais (geofences da Overpass, tela `/fazendas`), então em modo
  MDE a água vem de lá — convertida de `[lat,lon]` para metros locais. Sem
  geofence, o campo DECLARA que não conhece água (a tela mostra o aviso) em vez
  de devolver um número pequeno mentindo que está seco ou um número grande
  mentindo que está longe.
- **A sede.** É o único ponto fixo que continua fazendo sentido, e não por
  comodidade: a origem do campo é a âncora que `localParaLatLon` usa, ou seja,
  (0,0) **é** o lat/lon cadastrado da unidade. No procedural a sede está em
  (0,−300), o que sempre foi uma inconsistência herdada; no MDE ela vai para
  onde de fato está.

**`PARTIDA` no modo MDE** é derivada: varredura do relevo perto da origem
escolhendo o menor custo de `inclinação + rugosidade·4 + encharcamento·12 +
distância·2`. No arquivo de exemplo isso dá (48,8; 92,3) com **0,00° de
inclinação** — a máquina nasce num trecho plano, não dentro de um barranco.

### 2.2 Parser próprio vs. a biblioteca `geotiff`

**Decisão: parser próprio.** Três razões, em ordem de peso:

1. **Conflito de merge garantido.** `bun add geotiff` mexe em `package.json` e
   `bun.lock`, e a frente 1 está editando os dois AGORA (foi ela que adicionou
   `@dimforge/rapier3d-compat` e `@react-three/rapier` nesta mesma árvore).
   Pagar um conflito nos dois arquivos mais disputados do repositório para
   ganhar código que cabe em um arquivo é mau negócio.
2. **Proporção.** O que o simulador precisa de um GeoTIFF é uma banda de
   elevação em strips ou tiles. A `geotiff` traz pirâmides, RGB, máscaras,
   leitura por HTTP range e pool de workers — nada disso entra na cena, e tudo
   isso entraria no bundle do navegador.
3. **Degradação em português.** Regra do projeto. Com o leitor próprio, "não sei
   ler este arquivo" vira uma frase dizendo qual tag ou compressão faltou, em
   vez de uma exceção de biblioteca vazando para a tela.

O risco óbvio dessa escolha é escrever um decodificador LZW errado e só
descobrir em campo. Mitigado: a convenção de largura de código (o "early change"
do TIFF) foi conferida contra o **UTIF**, que já vem no repositório dentro de
`three/examples/jsm/libs/utif.module.js` e é o que o `TIFFLoader` do three usa
para ler LZW de verdade. A minha condição de troca de largura é a mesma dele. Os
quatro caminhos de descompressão têm ida e volta exercitada na bancada (§4).

### 2.3 Grade reamostrada vs. arquivo original na persistência

**Decisão: a grade reamostrada, quantizada em int16 de decímetros e codificada
em base64.**

- O simulador **só** consome a grade 256×256 — é ela que vira heightfield de
  física e malha de render. Guardar o GeoTIFF original seria empurrar dezenas de
  MB por uma linha de tabela para jogar 99% fora na reamostragem.
- Não há bucket de Storage configurado no projeto, e criar um é passo de
  infraestrutura do dono da conta. A solução tinha que caber em SQL puro.
- Tamanhos medidos: `float32` cru = **256 KB**; base64 do float32 ≈ 350 KB;
  **int16 em decímetros + base64 = 171 KB** (67% do cru). Cabe folgado numa
  coluna `text`.
- O passo de 0,1 m é uma ordem de grandeza melhor que o erro vertical de
  qualquer MDE aberto (SRTM e Copernicus ficam na casa dos metros): a
  quantização não joga fora precisão que o dado algum dia teve. Pior erro
  medido na ida e volta: **0,05 m**.

O Storage fica documentado como opção futura, para quem quiser guardar o arquivo
original como procedência — mas o que o simulador lê continua sendo a grade.

### 2.4 Como o lado saiu da área

`lado = √(areaHa × 10 000)`, limitado a [200 m, 4000 m]. 64 ha dão **exatamente**
800 m, que é o campo histórico — por isso o padrão não muda.

O ponto delicado é o que acontece com o relevo procedural quando o campo encolhe.
Encolher só as posições e manter as alturas transformaria um morro de 12° num
paredão de 25°, e o modelo de risco passaria a alertar por um relevo que não
existe. Então a transformação é uma **semelhança geométrica**: posições, raios E
amplitudes verticais multiplicados pelo mesmo fator `k = LADO / 800`. Medido:
a mesma posição relativa da encosta dá **33,82° com 64 ha e 33,82° com 20 ha**.

Isso também é o que garante o modo procedural intacto: com `k = 1` toda a
conversão é multiplicação e divisão por 1, que em IEEE-754 é exata.

### 2.5 Cota absoluta vs. relativa

Um MDE traz cota absoluta (o arquivo de exemplo tem média de 520,9 m). O mundo
do simulador trabalha em torno de Y = 0. `definirGradeReal` **copia** as alturas
(nada de alias com o buffer do chamador) e as centra na cota média, preservando
todo o relevo e todos os declives — só a referência se desloca. A cota média
original é guardada na coluna `cota_media_m`, para o dado não se perder.

### 2.6 Recorte quadrado em vez de esticar

O campo do simulador é quadrado; um MDE quase nunca é. Esticar um recorte
retangular inventaria declive num eixo e apagaria no outro. Então o parser corta
o **quadrado métrico central** (`min(larguraM, alturaM)`) e reamostra dali. E
inverte a vertical: linha 0 do TIFF é o norte, `iz = 0` no campo é o sul.

---

## 3. Prova real do fluxo (números, com o GeoTIFF de exemplo)

Bancada isolada, exercitando `terreno.ts` + `mde.ts` diretamente, sem navegador
e sem passar pelo simulador. Números do arquivo `public/exemplos/mde-fazenda-exemplo.tif`:

```
── 1 · estado inicial (procedural, sem upload) ──
   gradeAtual().fonte  = procedural
   gradeAtual().rotulo = Campo procedural · 800 m de lado
   LADO                = 800 m      PASSO_M = 3.137 m
   alturaEm(37,-12)    = -6.3964 m
   zonaEm(37,-12)      = talhao
   PARTIDA             = (-8, -278)

── 2 · upload do GeoTIFF ──
   arquivo    = 96×96 px, 16 bits, sem compressão, CRS geográfico (graus)
   lado real  = 922.7 m  (estimado: false — veio das tags do arquivo)
   cota média = 520.9 m   amplitude = 82.9 m
   centro     = -21.17944, -47.80586
   sem dado   = 0 células

   gradeAtual().fonte  = mde
   gradeAtual().rotulo = MDE · mde-fazenda-exemplo.tif · 923 m de lado · relevo 82.9 m
   LADO                = 922.7 m    PASSO_M = 3.618 m
   alturaEm(37,-12)    = 5.3837 m   (antes: -6.3964 m)
   inclinação(37,-12)  = 4.54°
   PARTIDA             = (48.8, 92.3)   inclinação lá = 0.00°
   temAguaConhecida    = false

── 2b · o relevo real produz zonas de verdade ──
   zonas: talhao=3162  declive=877  sede=44  varzea=13
   inclinação máxima no recorte = 23.77°
   (nenhuma zona 'estrada' inventada, nenhuma zona 'agua' sem dado de água)

── 3 · água real (geofence) sobre o relevo real ──
   distanciaAguaM(180,-150) = 0.0 m (dentro do polígono)
   distanciaAguaM(0,0)      = 164.7 m
   encharcamento na margem  = 1.00

── 4 · voltar ao procedural restaura tudo ──
   fonte = procedural   LADO = 800 m   alturaEm(37,-12) = -6.3964 m  (idêntico)

── 5 · lado derivado da área ──
   ladoDaArea(64 ha) = 800 m   ladoDaArea(20 ha) = 447.2 m   ladoDaArea(320 ha) = 1788.9 m
   inclinação no MESMO ponto relativo: 33.82° (64 ha) → 33.82° (20 ha)

── 6 · outros formatos ──
   float32 + deflate, strips: 128×128, lado 1230 m, amplitude 82.1 m   ok
   int16, tiles 32×32:        100×100, lado  961 m, amplitude 82.9 m   ok
   float32 + deflate, tiles:  100×100, lado  961 m, amplitude 82.0 m   ok
   int16 + LZW, strips:       120×120, lado 1153 m, amplitude 82.9 m   ok
   int16 + LZW, tiles:        100×100, lado  961 m, amplitude 82.9 m   ok

── 7 · arquivo ruim não derruba a demonstração ──
   arquivo vazio : "Arquivo vazio ou truncado demais para ser um TIFF."
   não é TIFF    : "Isto não é um TIFF: faltam os bytes 'II' ou 'MM' no início."
   TIFF truncado : "Arquivo truncado: o índice de tags (IFD) aponta para fora do arquivo."
   → e a grade em uso NÃO mudou por causa do erro.

── 8 · persistência ──
   float32 cru = 256 KB    base64 int16 = 171 KB (67%)
   pior erro de quantização = 0.0500 m

── 8b · ida e volta pelo banco (o caminho que a tela usa) ──
   volta ao procedural: fonte=procedural  LADO=800 m
   recuperado do banco: fonte=mde         LADO=922.7 m
   alturaEm(37,-12): 5.3837 m → 5.3858 m
```

### O procedural continua intacto

Comparação função a função entre o `terreno.ts` de `HEAD` e o reescrito, em
25 600 amostras cobrindo o campo inteiro:

```
|Δaltura| = 0   |Δatrito| = 0   |Δrolamento| = 0   |Δrugosidade| = 0
|Δencharcamento| = 0   |Δdist.água| = 0   |Δinclinação| = 0
zonas diferentes = 0   constantes iguais: 16/16   |ΔlimitarAoCampo| = 0
```

E a seção da bancada oficial:

```
── Campo 3D · terreno determinístico ──
  ok | mesma coordenada devolve sempre a mesma altura
  ok | a encosta é de fato inclinada
  ok | o talhão plano não é
  ok | dentro do lago a distância de água é zero
  ok | longe de qualquer água a distância é grande
  ok | a sede é reconhecida como zona segura
```

### Validação

- `bunx eslint` nos quatro arquivos tocados: **limpo** (inclusive o erro de
  prettier pré-existente em `campo-3d.tsx`, corrigido).
- `bunx tsc --noEmit`: **nenhum erro nos meus arquivos**. Os erros restantes
  estão todos em `src/simulador/fazenda/` (migração da frente 1 para Rapier em
  curso) e não são meus.
- `bun run verificar`: a seção do terreno passa 6/6. A execução termina em erro
  mais adiante, em `body.initPosition.copy` — física da frente 1, não minha.

---

## 4. Fonte automática de elevação (documentado, não implementado)

O lugar dele está marcado em `terreno.functions.ts`:
`buscarElevacaoReal({ lat, lon, ladoM })`, no mesmo desenho que
`mapa.functions.ts` usa com a Overpass — `requireSupabaseAuth`, timeout, e
`degradado: true` com motivo quando a fonte externa cair.

| Fonte | Cobertura BR | Resolução | Limite | Licença |
| --- | --- | --- | --- | --- |
| **OpenTopoData** | integral (SRTM, Copernicus GLO-30, ASTER) | 30 m | pública: 100 pontos/chamada, 1 chamada/s | aberta; **auto-hospedável** |
| Open-Elevation | integral | 30 m | pública, sem SLA | aberta |
| TOPODATA (INPE) | só Brasil, refinado | 30 m | sem API de ponto | aberta |

**Recomendação: OpenTopoData auto-hospedado, servindo Copernicus GLO-30.**

O que decide é o limite de requisição. Uma grade 256×256 são 65 536 pontos; na
instância pública do OpenTopoData (100 pontos por chamada, 1 chamada por
segundo) isso são **~11 minutos** por fazenda — inviável na tela. Auto-hospedado
(contêiner + tiles do dataset) o limite desaparece e a chamada vira local. O
Copernicus GLO-30 é preferível ao SRTM por ser mais recente e ter tratamento
melhor de água e vazios, com cobertura global e atribuição simples.

O Open-Elevation fica como reserva (mesma ideia, API mais simples, instância
pública instável). O TOPODATA é a melhor fonte para o **upload manual** desta
tela — é SRTM refinado especificamente para o território brasileiro — mas é
distribuído em folhas GeoTIFF, sem API de ponto, então não serve para consulta
automática por coordenada.

Nos três casos, 30 m é grosseiro para micro-relevo. Isso não é defeito para o
uso aqui: o que o modelo de risco consome é declive e forma de vale, e é
justamente isso que essa resolução entrega. O parser já reflete essa verdade —
num MDE de 30 m a rugosidade derivada cai para o piso de solo lavrado, em vez de
inventar pedregulho.

---

## 5. Próximos passos

1. **Aplicar a migração** — passo do dono da conta, no SQL Editor:
   `supabase/migrations/20260826120000_grades_terreno.sql`. Até lá o upload
   funciona e vale na sessão; só a persistência avisa que não gravou.
2. **Regerar `src/integrations/supabase/types.ts`** depois da migração. O
   arquivo é gerado e diz para não ser editado à mão, então o acesso a
   `grades_terreno` (e só a ela) passa hoje por uma visão mínima escrita à mão
   em `terreno.functions.ts`, sem `any`. Com os tipos regerados, essa visão pode
   ser apagada e o cliente gerado usado direto.
3. **Contorno real da fazenda** (era o item opcional, não entrou). O tipo
   `Geofence.pontos` já serve: bastaria uma geofence de tipo novo (`talhao` ou
   `perimetro`) desenhada pelo operador, e `limitarAoCampo` passaria a recortar
   o polígono em vez do quadrado. A infraestrutura para isso já está de pé —
   `definirAguaReal` faz exatamente essa conversão de `[lat,lon]` para metros
   locais, com ponto-em-polígono e distância a segmento prontos em `terreno.ts`.
4. **`buscarElevacaoReal`** — §4 acima.

---

## 6. Pedidos para as outras frentes / integração

- **Integração — ligar a reconstrução da cena.** `aoTrocarGrade` está publicado
  e disparando (a bancada conta os avisos). Falta ligá-lo ao
  `reconstruirTerreno()` que a frente 1 vai expor. Eu **não** fiz essa ligação,
  conforme combinado. Enquanto ela não existe, o painel troca a grade, a física
  e os sensores já leem o relevo novo (`alturaEm` é a fonte única), e a máquina
  renasce na `PARTIDA` derivada — mas a malha visual e o heightfield de colisão
  construídos em `cenario.ts` continuam os antigos até a cena ser reconstruída.

- **Frente 3 — `latLonParaLocal`.** Enquanto `sensores.ts` (que não é meu) não
  ganha o inverso do §4 do contrato, `mde.ts` tem um `latLonParaLocalM`
  provisório, marcado como tal no código. Na integração, trocar pela função de
  `sensores.ts` e apagar a minha — são a mesma conta, com a mesma constante de
  111 320 m/grau.

- **Frente 1 — nada a fazer.** O procedural está bit a bit idêntico; conferido
  em 25 600 amostras contra o `terreno.ts` de `HEAD`. `LADO`, `METADE` e
  `PASSO_M` viraram `export let`, o que é transparente para quem os importa —
  ligação viva do ESM. `NIVEL_AGUA` e `VARZEA_EXTRA_M` também, pelo mesmo
  motivo.

---

## 7. Arquivos fora da minha coluna

Um só: **`public/exemplos/mde-fazenda-exemplo.tif`** (novo, 18 KB). Foi criado
por instrução explícita da tarefa ("gere um … em `public/exemplos/`"), é um
diretório novo — risco zero de conflito — e existe porque um fluxo de upload sem
arquivo para subir não é demonstrável.

Nenhum arquivo de `src/simulador/`, `src/dominio/campo3d/veiculo.ts` ou
`src/dominio/campo3d/sensores.ts` foi tocado.
