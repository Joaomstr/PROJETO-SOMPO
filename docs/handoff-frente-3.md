# Handoff — frente 3 · Múltiplos veículos em tempo real (`/gemeo`)

Gêmeo digital: uma cena 3D que desenha **todos os equipamentos ativos** da
unidade selecionada sobre o terreno da fazenda, cada um no ponto que o **último
pacote de telemetria mediu**, atualizado por Realtime do Supabase.

`/campo-3d` continua intocado e continua sendo o que sempre foi: um trator
dirigível que **gera** telemetria com perfil `simulador-3d`. As duas telas
convivem e se completam — a primeira produz o dado que a segunda consome.

---

## 1. O que mudou, arquivo a arquivo

### Acréscimo no domínio (único arquivo fora do meu diretório)

- **`src/dominio/campo3d/sensores.ts`** — acrescentado `latLonParaLocal(lat,
  lon, latSede, lonSede): { x, z }`, o inverso exato de `localParaLatLon`
  (contrato §4). A constante `METROS_POR_GRAU_LAT = 111320` e o cálculo de
  metros por grau de longitude foram **içados para o escopo do módulo** e
  passaram a ser compartilhados pelas duas funções — não há segunda constante
  nem segunda projeção. `localParaLatLon` não mudou de comportamento, só passou
  a ler a constante de fora do corpo. Convenção mantida: **+z = norte (lat),
  +x = leste (lon)**.

### Montagem da cena — `src/simulador/gemeo/` (novo, todo desta frente)

- **`frota.ts`** — camada pura, sem three.js. Recebe catálogo + `estados` do
  motor e devolve `comPosicao` (posição MEDIDA) e `semPosicao` (com o motivo).
  Contém também `MODELO_POR_TIPO`, o mapa `Equipamento["tipo"] → id do catálogo
  de máquinas`, documentado como ponto de extensão.
- **`pose.ts`** — pura, sem three.js. `poseNoCampo()` assenta a máquina com
  `alturaEm` e devolve a normal de `normalEm`. `InterpoladorPose` faz a
  suavização entre pacotes, declarada no cabeçalho do arquivo como enfeite
  visual.
- **`terreno-visual.ts`** — malha do campo (altura de `alturaEm`, cor de
  `zonaEm`) e lâmina de água. Não guarda altura nenhuma: só amostra.
- **`maquina-visual.ts`** — uma máquina na cena: clone do modelo do catálogo,
  baliza colorida por origem do dado, pose aplicada por quadro.
- **`cena.ts`** — `montarGemeo(opcoes): Promise<CenaGemeo>`: renderizador,
  câmera orbital, luz, campo, N máquinas, rótulos HTML projetados, laço de
  quadros. Expõe `sincronizar`, `seguir`, `enquadrar`, `reconstruirCampo` e
  `destruir`.

### Componentes React — `src/componentes/simulador/gemeo/` (novo)

- **`tela-gemeo.tsx`** — ponte React ↔ cena. Monta uma vez, destrói ao
  desmontar; mudança de propriedade vira chamada de método, nunca remontagem.
- **`lista-frota.tsx`** — a frota em texto ao lado da cena, com os selos
  `real` / `simulado` / `sem contato` / `sem posição` e o motivo de cada
  ausência.

### Rota

- **`src/routes/gemeo.tsx`** (novo) — `/gemeo`. Carrega a tela 3D com `lazy`
  (three.js não roda no SSR), seletor local de unidade, controle de hora,
  botão de enquadrar e os painéis explicativos.
- **`src/routeTree.gen.ts`** — **regenerado** (ver §5: arquivo fora da minha
  lista).

---

## 2. Decisões técnicas

### 2.1 Máquinas remotas são puramente visuais — sem corpo rígido

**Decidido: nenhuma física.** Estas máquinas não são dirigidas; a posição delas
é um dado que já aconteceu no mundo real. Dar-lhes um veículo de física seria
pedir ao motor que simulasse um movimento já ocorrido, e o resultado da
simulação brigaria com o pacote — que é a verdade. Corpo cinemático resolveria
a briga, mas ainda assim custaria um `World`, um passo de integração e a
inicialização WASM, sem devolver nada: uma máquina cinemática é, na prática, um
objeto visual com contabilidade extra.

Consequência prática, e é a parte que interessa à integração:

> **A cena do `/gemeo` NÃO constrói `World`, NÃO cria corpo rígido e portanto
> NÃO chama `garantirFisica()`.** O contrato (§1) exige a inicialização antes de
> construir um `World`; aqui não há World nenhum. `src/simulador/gemeo/**` não
> importa `src/simulador/fisica.ts`, não importa `simulador.ts`, não importa
> `fazenda/cenario.ts` e não importa nada de `sketchbook/`.

O único acoplamento com a frente 1 é `montarMaquina` / `ModeloMaquina` de
`src/simulador/fazenda/maquinas.ts`, que é geometria three.js pura — não
depende do motor de física. A reescrita de `cenario.ts` e de `World.ts` para
Rapier **não afeta esta cena**.

`montarGemeo` é assíncrona mesmo assim: ela cede um quadro antes de gerar o
campo (para o aviso de carregamento aparecer antes do trabalho pesado), e a
assinatura já está pronta caso um dia esta cena passe a precisar de corpos.

### 2.2 Realtime: reaproveitado, não duplicado

`motor.ts` já assina `eventos_telemetria` no canal `motor-telemetria`, refaz
`estados` e emite. A rota depende de `estado.estados` num `useMemo`; como o
motor troca a identidade do objeto de estado a cada emissão, **cada pacote novo
vira uma frota nova e uma pose nova sem polling e sem canal paralelo**.

Sobre o `agendarRecalculo()` de 800 ms: ele **não** é problema aqui e não foi
contornado. A telemetria chega a cada dezenas de segundos (`intervaloReporteS`
padrão 30 s); 800 ms de coalescência é ~2,7% do intervalo e some dentro da
própria suavização visual. Nenhuma assinatura paralela foi criada.

Uso `estado.estados` (e não `estado.telemetriaRecente`) de propósito:
`EstadoEquipamento` já traz o casamento equipamento ↔ dispositivo ↔ último
pacote feito pelo motor. Refazer esse casamento aqui criaria uma segunda
verdade sobre quem é quem.

### 2.3 Interpolação entre pacotes

Suavização exponencial com τ = 0,8 s (≈95% da distância em 2,4 s), sempre
convergente e **sem ultrapassar** o ponto medido, com arco mínimo no rumo.
Acima de 400 m o interpolador corta seco: deslizar meio campo em dois segundos
não seria movimento suave, seria uma animação inventada entre dois pontos sem
relação (troca de unidade, rastreador que ficou horas mudo, correção de fix).

**Dead reckoning foi rejeitado de propósito.** Extrapolar por velocidade e rumo
desenharia a máquina num lugar onde nenhum dado disse que ela esteve. O
interpolador só decide *como* o objeto caminha entre dois pontos conhecidos.
Está escrito no cabeçalho de `pose.ts` e repetido na tela: **o dado é o pacote,
não o caminho desenhado.**

### 2.4 Modelo 3D por tipo — ponto de extensão

`MODELO_POR_TIPO` em `frota.ts` mapeia os quatro tipos de `Equipamento` para o
id do catálogo de máquinas. **Hoje todos apontam para `trator`**, como pedido.
O catálogo já tem `colheitadeira`, `pulverizador` e `carregadeira` desenhados —
trocar é editar os valores desse mapa e nada mais, porque a cena só conhece o
id (`MaquinaRemota.idModelo`) e `MaquinaVisual.precisaRemontar()` já troca o
modelo em vazio quando o id muda.

### 2.5 Honestidade de dado

- **Real vs simulado**: baliza verde (campo) / roxa (simulador) / cinza (sem
  contato), visível de longe, mais o rótulo flutuante com o mesmo texto e o
  selo na lista lateral. A cor vem de `Telemetria.simulado` / `origem`.
- **Sem posição não é desenhado.** Vai para `semPosicao` com motivo:
  `sem_telemetria`, `pacote_sem_coordenada`, `sem_sede` ou `posicao_fallback`.
- **`posicaoFallback` conta como sem posição.** Quando o pacote chega sem fix o
  servidor carimba a sede da fazenda. Isso localiza a *unidade*, não a
  *máquina*: desenhar um trator na sede porque não sabemos onde ele está seria
  exatamente a invenção que a regra proíbe.
- **Fora do campo**: coordenada além dos 800 m modelados é encostada na borda
  **com o selo `foraDoCampo`** e um aviso na lista — escolha visível, não
  disfarce.
- **Frota vazia é frota vazia**: nenhum dado de demonstração, nenhum
  equipamento de exemplo.

---

## 3. O que foi provado — e o que não foi

### 3.1 Provado fora do navegador (`bun`, 31/31 verde)

Cadeia telemetria → `latLonParaLocal` → reconciliação → pose, com entradas
explícitas (unidade em −12,5455 / −55,7118):

| Verificação | Saída medida |
| --- | --- |
| ida e volta `localParaLatLon` ⇄ `latLonParaLocal` | pior erro **2,91 × 10⁻¹⁰ m** |
| +z = norte / +x = leste | +0,001° lat → **z = +111,32 m**; +0,001° lon → **x = +108,66 m** |
| pacote em (60, −120) volta em metros | **(60,000, −120,000)** |
| pacote em (−180, 210) volta em metros | **(−180,000, 210,000)** |
| dois pacotes novos no mesmo ciclo | trator andou **69,462 m**, colheitadeira **42,426 m** — exatamente o que os pacotes dizem |
| fallback de posição | vai para `semPosicao`, motivo `posicao_fallback` |
| equipamento sem pacote | vai para `semPosicao`, motivo `sem_telemetria` |
| equipamento de outra unidade | não entra em nenhuma das duas listas |
| altura | `y = alturaEm(x,z) + alturaCgM`, duas máquinas em **−1,57 m** e **−5,31 m** |
| normal | unitária, `ny > 0`, componentes horizontais não nulas (chassi acompanha o relevo) |
| interpolador | monótono, **nunca ultrapassa**, converge a **1,5 × 10⁻⁵ m**; salto > 400 m corta seco; rumo pelo menor arco |

Script: `prova-gemeo.ts` (scratchpad da sessão). Não foi versionado por não ser
parte da entrega — se a integração quiser um `bun run verificar:gemeo`, o
pedido está em §5.

### 3.2 Provado no navegador, com WebGL de verdade

Página `/gemeo` servida por `bun run dev`, cena montada e frota sintética
injetada pelo mesmo caminho da tela (`montarFrotaGemeo` → `cena.sincronizar`):

- a cena monta, cria o canvas e **não produz um único erro de console**;
- **duas máquinas** aparecem com os rótulos corretos — `Trator 6110J ● real` e
  `Colheitadeira S680 ● simulado`; a terceira (carreta, sem pacote) **não é
  desenhada**;
- chega um pacote novo para **as duas ao mesmo tempo**: os rótulos projetados
  saem de (91,05 / 377,30) e (712,58 / 231,61) e chegam a (−26,51 / 573,73) e
  (858,76 / 342,03) — **229 px e 183 px de deslocamento**, passando por
  posições intermediárias (160 px e 134 px na primeira leitura), ou seja,
  **movimento interpolado, não teleporte**;
- devolvendo o pacote original, os rótulos voltam a **(91,05 / 377,30)** e
  **(712,58 / 231,61)** — os mesmos pixels, até a segunda casa: a suavização
  termina **exatamente no dado medido**;
- tirando a colheitadeira da lista (perdeu posição), ela **some da cena**; não
  fica fantasma no último ponto conhecido;
- `destruir()` remove o canvas e os rótulos.

> Nota metodológica: a aba do navegador estava em segundo plano, onde o Chrome
> congela `requestAnimationFrame` e estrangula `setTimeout`. Para a verificação,
> `requestAnimationFrame` foi trocado por temporizador **só dentro da página de
> teste** — nenhum código de produção foi alterado para isso. O estrangulamento
> deixa o laço ~4× mais lento, o que explica os tempos de convergência longos
> nas medições acima. (Efeito colateral útil descoberto aí: `montarGemeo`
> passou a correr `requestAnimationFrame` contra um `setTimeout` de 50 ms,
> senão a montagem ficava pendurada para sempre em aba de fundo.)

### 3.3 O que NÃO foi provado — e por quê

- **Não vi telemetria real entrar pelo Supabase Realtime e mover uma máquina.**
  O ambiente local tem apenas a chave pública (`.env` sem service role), e
  injetar pelo endpoint público (`/api/public/telemetria`) exige um **token de
  dispositivo**, que é exibido uma única vez no provisionamento e fica hasheado
  no banco. Sem service role não dá para provisionar, e não usei as credenciais
  de superadmin de produção para isso. **Não afirmo que funciona ao vivo.**
  O que afirmo é o que medi: a reconciliação e a cena reagem corretamente a
  `estado.estados` novo, que é exatamente o que o canal `motor-telemetria`
  entrega — e a assinatura desse canal já era código existente.
- **Não conferi a cena em aba visível** (tela cheia, taxa de quadros real): o
  painel do navegador não estava sendo composto nesta sessão, então nenhuma
  captura de tela foi possível. Geometria, posições e rótulos foram conferidos
  por medição no DOM, não a olho.
- **Não medi desempenho com frota grande.** Dez máquinas são dez clones de um
  protótipo compartilhado; não sei onde isso começa a doer.

---

## 4. Reconciliação com as outras frentes

### 4.1 Duplicação de conversão lat/lon → metros (frente 2)

`src/dominio/campo3d/mde.ts` tem `latLonParaLocalM`, criada pela frente 2 e
**declarada provisória no próprio comentário dela** ("quando a frente 3
publicar `latLonParaLocal`, a integração troca esta função pela de lá e apaga
esta").

**Conferido numericamente: as duas concordam.** Comparação em 5 sedes
(−12,5/−55,7; −23,5/−46,6; 0/0; +51,5/−0,1; −33,4/−70,7) × 49 pontos cada,
cobrindo ±400 m nos dois eixos: **divergência máxima 0,000 m — idênticas bit a
bit**. Mesma constante (111320), mesma fórmula, mesma convenção.

Não editei `mde.ts` (não é meu). **Pedido para a integração:** apagar
`latLonParaLocalM` e importar `latLonParaLocal` de `sensores.ts`. É troca
mecânica e sem risco numérico.

Uma diferença que sobra e vale registrar: o guarda de cosseno. `sensores.ts`
usa `(mPorGrauLon || 1)` e a montagem de grade do `mde.ts` (linha ~392, função
diferente) usa `Math.max(0.05, cos(lat))`. Só divergem acima de ~87° de
latitude, onde nenhuma fazenda vai estar. Não é defeito hoje; é uma
inconsistência a unificar quando a duplicação for removida.

### 4.2 Frente 1 (Rapier)

Sem acoplamento, conforme §2.1. `src/simulador/fisica.ts` existe e **não é
importado** por esta frente, de propósito. A reescrita de `cenario.ts`,
`World.ts` e `simulador.ts` não quebra `/gemeo`.

### 4.3 Frente 2 (terreno real / MDE)

Consumo `alturaEm`, `normalEm`, `zonaEm`, `encharcamentoEm`, `limitarAoCampo`,
`LADO`, `METADE`, `NIVEL_AGUA`, `LAGO`, `CORREGO`, `SEDE`, `RES` — tudo pela
ligação viva do ESM, então a troca de grade é transparente para as poses (as
máquinas leem `alturaEm` a cada quadro e não guardam altura). O que **não** é
transparente é a malha visual, que é gerada uma vez — daí o pedido 2 abaixo.

---

## 5. Pedidos (mudanças fora da minha lista — não feitas)

1. **Link na navegação.** `src/componentes/layout.tsx`, array `NAV`:
   acrescentar `{ para: "/gemeo", rotulo: "Gêmeo digital", icone: Boxes,
   perfis: ["gestor", "analista", "admin", "tecnico"], grupo: "Inteligência" }`,
   logo depois do item `/campo-3d`. Sem isso a rota existe mas não aparece no
   menu.
2. **Reconstrução da cena ao trocar a grade.** `CenaGemeo.reconstruirCampo()`
   existe exatamente para isso. Pelo contrato (§3) quem assina `aoTrocarGrade`
   é a integração — esta cena não assina sozinha. Ligar em `tela-gemeo.tsx` ou
   num efeito da rota.
3. **Apagar `latLonParaLocalM` de `mde.ts`** e importar de `sensores.ts`
   (ver §4.1).
4. **`ajustarCampoAArea(areaHa)`** (frente 2) dimensionaria o campo pela área
   real da fazenda, o que faria muito sentido no gêmeo. Não chamei porque ela
   muda estado global do terreno, compartilhado com `/campo-3d` — decisão de
   integração, não de uma frente.
5. **Opcional: `bun run verificar:gemeo`.** O script de prova é puro e roda sem
   navegador; se a integração quiser, vira `scripts/verificar-gemeo.ts` no
   mesmo molde dos outros `verificar`.

### Arquivo fora da minha lista que precisei tocar

- **`src/routeTree.gen.ts`** — regenerado. É artefato do
  `@tanstack/router-plugin`, produzido automaticamente por `bun run dev` /
  `bun run build`; sem ele `bunx tsc --noEmit` acusa que `"/gemeo"` não é
  atribuível a `keyof FileRoutesByPath`. Não editei à mão: subi o servidor de
  desenvolvimento e deixei o plugin gerar. Nenhum outro arquivo fora da lista
  foi tocado.

---

## 6. Próximos passos

1. **Modelos 3D por tipo de equipamento** — trocar os valores de
   `MODELO_POR_TIPO` (§2.4). É a extensão mais óbvia e a mais barata.
2. **Prova ao vivo de ponta a ponta**: provisionar um dispositivo, dirigir em
   `/campo-3d` com o `deviceId` daquela fazenda e ver a máquina se mexer no
   `/gemeo` noutra aba. É o teste que fecha a demonstração e o que ficou por
   fazer aqui, por falta de credencial de dispositivo (§3.3).
3. **Rastro do percurso** — desenhar os últimos N pacotes de cada máquina como
   uma linha no terreno. O dado já está em `estado.telemetriaRecente`; seriam
   pontos MEDIDOS, então não fere a regra de honestidade.
4. **Dimensionar o campo pela área real da fazenda** (§5.4).
5. **Desempenho com frota grande** — instrumentar e medir antes de prometer.

---

## 7. Validação executada nesta sessão

```
bunx eslint src/dominio/campo3d/sensores.ts src/simulador/gemeo \
            src/componentes/simulador/gemeo src/routes/gemeo.tsx   # limpo
bunx tsc --noEmit                                                  # ver abaixo
bun prova-gemeo.ts                                                 # 31/31 verde
bun prova-duplicidade.ts                                           # divergência 0,000 m
```

**Sobre o `tsc`.** Numa passagem intermediária desta sessão ele estava limpo no
projeto inteiro. Na passagem final acusa **12 erros, todos em
`src/simulador/fazenda/`** — 3 em `cenario.ts` e 9 em `maquina-agricola.ts`,
todos do tipo "`Body`/`Vec3` do cannon não é atribuível ao `Body`/`Vec3` de
`sketchbook/physics/motor`". São da migração do motor de física em curso na
frente 1, que aterrissou entre as duas passagens. **Zero erros em arquivos
desta frente** (`src/simulador/gemeo/**`,
`src/componentes/simulador/gemeo/**`, `src/routes/gemeo.tsx`,
`src/dominio/campo3d/sensores.ts`), conferido por filtro sobre a saída.

Vale como confirmação prática do §2.1: a frente 1 quebrou temporariamente
`cenario.ts` e `maquina-agricola.ts` e o `/gemeo` continuou compilando, porque
não depende de nenhum dos dois. O único arquivo de `fazenda/` que importo é
`maquinas.ts`, que é geometria pura e está limpo.
