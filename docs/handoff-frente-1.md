# Frente 1 — Física e realismo: do cannon-es ao Rapier

Estado final: `bun run verificar` e `bun run verificar:fisica` passam inteiros,
`bunx tsc --noEmit` limpo, `bun run build` gera `.output` com o WASM do Rapier
embutido, e `grep -rn "cannon" src/ scripts/ package.json` não devolve nada.
Nenhum limiar de teste foi afrouxado.

---

## 1. O que mudou, arquivo a arquivo

### Novos

| Arquivo                                     | O que é                                                                                                                                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/simulador/fisica.ts`                   | `garantirFisica()` (idempotente e reentrante), `fisicaPronta()` e `rapier()`. Concentra o `RAPIER.init()` do WASM num ponto só.                                                                   |
| `src/simulador/sketchbook/physics/motor.ts` | A ponte. `Vec3`, `Quaternion`, formas (`Caixa`, `Esfera`, `Capsula`, `Malha`, `Convexo`, `CampoDeAlturas`), `Body`, `ResultadoRaio`, `RodaInfo`, `VeiculoRaycast` e `MundoFisico` sobre o Rapier. |

### Reescritos

- `physics/colliders/{Box,Sphere,Capsule,Convex,Trimesh}Collider.ts` — passam a
  produzir DESCRIÇÕES de forma; o colisor do Rapier só nasce quando o corpo
  entra no mundo. `CapsuleCollider` virou uma cápsula de verdade em vez de três
  esferas empilhadas (o motor antigo não tinha cápsula).
- `interfaces/ICollider.ts` — `body: Body` da ponte.

### Editados

- `world/World.ts` — `physicsWorld` é `MundoFisico`; `groundMaterial` sumiu;
  `updatePhysics` voltou a ser um passo de física mais a checagem de limites;
  `isOutOfBounds` lê `METADE` de `terreno.ts` (o campo muda de tamanho com MDE
  real); `dispose()` libera o mundo do WASM.
- `vehicles/Vehicle.ts` — `VeiculoRaycast` no lugar do veículo de raycast antigo.
- `vehicles/Car.ts` — **sinal da força de tração invertido** (ver §3);
  `fatorEstercoVelocidade` e `limiteReducao` viraram campos.
- `characters/Character.ts` — cápsula, raios e ganchos pela ponte.
- `core/FunctionLibrary.ts` — `cannonVector`/`cannonQuat` → `vetorFisico`/`quaternioFisico`.
- `characters/character_ai/FollowPath.ts`, `vehicles/VehicleDoor.ts`,
  `world/VehicleSpawnPoint.ts` — migrados.
- `fazenda/cenario.ts` — campo de alturas do Rapier; `Fazenda.reconstruirTerreno()`.
- `fazenda/maquina-agricola.ts` — patinagem, arrasto sob tração, motor afogado, recalibração.
- `fazenda/maquinas.ts` — velocidades de transporte realistas.
- `simulador.ts` — `static async criar()`; construtor privado; `RUMO_PARTIDA`.
- `componentes/simulador/tela.tsx` — aguarda a fábrica; portão de montagem com prazo.
- `scripts/bancada.ts` — `criarBancada()` é `async`; libera o mundo do WASM no descarte.
- `scripts/verificar-fisica.ts`, `scripts/verificar-dominio.ts` — só `await`.
- `PRONTIDAO.md`, `README.md`, `routes/campo-3d.tsx`, `dominio/campo3d/veiculo.ts` — texto.

### Removidos

- `physics/cannon-ganchos.d.ts` — declarava `preStep`/`postStep`; não há mais o
  que declarar.
- `vehicles/Airplane.ts`, `vehicles/Helicopter.ts` — **peso morto**. Só
  `VehicleSpawnPoint` os citava, e ele só é alcançado pelo carregamento de
  cenário `.glb`, que este produto nunca usa (o catálogo monta máquina agrícola
  em código). Migrá-los custaria portar dois veículos de voo inteiros que nunca
  rodam. `EntityType.Airplane` e `ExitingAirplane` ficaram: são referenciados
  pelas máquinas de estado do personagem e não custam nada.
- `cannon-es` do `package.json`.

---

## 2. As decisões onde havia mais de um caminho

### 2.1 Ponte com estado espelhado, não Rapier cru em cada arquivo

O Sketchbook trata corpo rígido como objeto de campos mutáveis
(`body.position.x = 5`), criado solto e entregue ao mundo depois. O Rapier é o
oposto: o mundo é dono, os corpos são identificadores opacos e ler posição
devolve cópia. Espalhar essa diferença por dez mil linhas de código de
terceiros seria dez mil chances de erro sutil.

A ponte mantém o estado espelhado em JS e roda um laço explícito:
`antesDoPasso` → empurra o que mudou → `updateVehicle(dt)` → `world.step()` →
puxa → `depoisDoPasso`. Isso substitui os ganchos por corpo do motor antigo,
que o `World` vinha chamando à mão percorrendo `physicsWorld.bodies`.

Só o que MUDOU é empurrado (comparação com o instantâneo da última leitura),
para não teleportar corpos nem invalidar o cache de contatos do solver.

### 2.2 Centro de massa na origem e inércia pela caixa da AABB

O motor antigo não tinha centro de massa separado — a origem do corpo ERA o
centro de massa, e é por isso que `maquinas.ts` desenha a máquina e depois
desce tudo `alturaCgM`. O Rapier calcula o centro de massa a partir dos
colisores, o que colocaria o CG do trator ~37 cm acima do ponto que o catálogo
escolheu, mudando em que inclinação ele tomba.

Então a ponte fixa o centro de massa na origem (`setAdditionalMassProperties`
com colisores de densidade zero) e informa a inércia com a mesma aproximação do
motor antigo: caixa equivalente à AABB local. Trocar de motor não pode mudar em
quantos graus a máquina cai.

**Medido**: `mass()` e `invMass()` do Rapier devolvem 0 para corpos com
`additionalMassProperties` — é leitura quebrada nesse build, não massa zero. A
dinâmica usa o valor certo (impulso de 3400 N·s num corpo de 3400 kg dá
exatamente 1,000 m/s). A ponte não depende desses leitores.

### 2.3 Campo de alturas — três armadilhas, todas medidas

1. `ColliderDesc.heightfield(nrows, ncols, ...)` recebe o número de
   **subdivisões**, não de amostras. Com 256 amostras por lado passam-se 255
   linhas e 255 colunas e um array de 256×256. Passar 256 faz o Rust abortar
   com "unreachable", sem mensagem útil.
2. O array é **coluna-maior**: índice = `coluna × N + linha`.
3. A **coluna** cresce com +x e a **linha** cresce com +z.

Juntando: `alturas[ix * RES + iz]`. E, ao contrário do motor antigo, o campo é
CENTRADO na origem do colisor — o corpo fica em (0,0,0) sem rotação, em vez de
deslocado meia diagonal e girado −90° em X.

### 2.4 Freio: continua sendo teto de IMPULSO

A documentação do Rapier diz "maximum amount of braking impulse", e a medição
confirmou: mesma grandeza do Bullet e do motor antigo, N·s por roda e por
passo. A conta `força × dt` de `physicsPreStep` fica como estava, e o cenário 4
segue lendo `info.brake` sem adaptação nenhuma.

### 2.5 Influência de rolagem: correção subtrativa

O `DynamicRayCastVehicleController` não expõe `rollInfluence`. Quando a ponte
somava o momento inteiro por fora, a máquina subia em duas rodas na primeira
curva — sinal de que o Rapier já aplica o braço cheio. A correção passou a ser
**subtrativa**: tira a fração `1 − rollInfluence` do momento que o Rapier já
aplicou. Assim `influenciaRolagem` do catálogo volta a valer, e o gancho só
consegue deixar a máquina mais estável — nunca acrescenta energia ao sistema.

---

## 3. O bug que quase passou: o sinal da força de tração

O motor antigo tratava força **positiva** como empurrar para TRÁS — por isso o
Sketchbook acelerava com `applyEngineForce(-force)` e dava ré com
`applyEngineForce(force)`. O Rapier usa a convenção oposta e natural: positivo
empurra na direção de avanço.

Não é cosmético. Com o sinal trocado o veículo anda para trás, `this.speed`
fica negativo, `powerFactor` — que mede quanto FALTA para a velocidade da
marcha — cresce sem limite, e a força vira realimentação positiva. Medido: o
trator saía de zero a **455 kN de tração por roda em meio segundo**, empinava e
capotava. A correção está em `Car.ts`, com os dois sinais trocados e o motivo
escrito no lugar.

---

## 4. Como a patinagem foi definida sem `skidInfo`

O motor antigo publicava `skidInfo` por roda: a razão entre o que o solo dá e o
que o pneu pede. O Rapier não expõe esse campo — e, **medido**, os impulsos que
ele publica já vêm CORTADOS por esse mesmo limite: quando a roda escorrega,
`wheelForwardImpulse` bate exatamente em 2× o teto, que é a assinatura do corte
do Bullet. Ler os impulsos publicados e compará-los com o teto daria sempre
"não escorrega".

A saída é reconstruir a **demanda**, que é observável dos dois lados:

```
teto       = cargaVertical × dt × atritoDisponível
pedidoLong = |engineForce| × dt     (sem tração, o impulso publicado)
pedidoLat  = |v_lateral| × massa/rodasNoChão
demanda    = ‖(0,5 × pedidoLong , pedidoLat)‖     ← os mesmos pesos do Bullet
patinagem  = max(0, 1 − teto/demanda)
```

`pedidoLong` usa `engineForce × dt` porque é literalmente o valor que o Bullet
usa ANTES de cortar. `pedidoLat` sai da velocidade lateral real do ponto de
contato — a grandeza que o vínculo lateral tenta anular — com a massa do chassi
repartida entre as rodas no chão como massa efetiva.

Semântica igual à do contrato de `veiculo.ts`: 0 = agarrado, 1 = girando em
falso. Na várzea encharcada dá **46 %** onde o motor antigo dava 85 % — mesmo
regime, e acima do limiar de 25 % que o cenário 6 cobra.

Limitação documentada no código: sem tração e só com freio, a definição é
conservadora (pode marcar menos que o real). O que o produto precisa medir é
roda motriz girando em falso, e esse caso está coberto.

---

## 5. Três defeitos de física que a migração desenterrou

Não são efeitos colaterais da troca de motor: são coisas erradas que o motor
antigo escondia.

### 5.1 O câmbio caçava marcha sob carga

Quando a máquina sobe de marcha ela está, por definição, na velocidade de topo
da marcha anterior — o que dá exatamente 1,0 de `powerFactor` na marcha nova.
Aí vêm os 0,2 s de troca, em que a força é ZERO; numa rampa de 17° a gravidade
tira 0,6 m/s nesse intervalo, o fator passa de 1,2 e o câmbio reduz. Reduzir
custa outros 0,2 s de força zero, e o ciclo se realimenta.

**Medido**: o trator ficava preso a 3,5 km/h na encosta, subindo e descendo de
marcha indefinidamente. O motor antigo tinha o mesmo defeito — ele escapava
porque perdia contato e escorregava ladeira abaixo, o que a física nova, mais
estável, não faz.

Correção: `limiteReducao` virou campo do `Car` e a `MaquinaAgricola` usa **1,8**
em vez de 1,2. É como um trator é dirigido: segura a marcha e deixa o motor
puxar embaixo em vez de caçar relação.

### 5.2 O solo não cobrava nada enquanto o motor puxava

O veículo de raycast do Bullet — e portanto o motor antigo e o Rapier — IGNORA
o freio da roda enquanto há força de tração nela. Consequência: a resistência
ao rolamento do solo desaparecia exatamente quando mais importa, com o
acelerador pisado. A várzea encharcada, que cobra cinco vezes o que a estrada
cobra, ficava tão barata quanto ela.

Isso passava despercebido porque o câmbio (§5.1) trocava de marcha o tempo
todo, e nos 0,2 s de cada troca o freio voltava a valer. **Era um acidente
segurando a máquina na lama, não física.**

Correção: o arrasto do solo vira uma FORÇA no chassi, contrária ao movimento,
só nas rodas que estão tracionando. Sem contagem dupla — a roda que traciona
cobra por aí, a que roda solta cobra pelo freio, que é o caminho que o cenário
2 lê. **Medido**: com a correção, o avanço em 10 s de lama caiu de 82,5 m para
14,7 m.

### 5.3 O trator dirigia no fundo do córrego

O modelo de água dava empuxo e amortecimento, mas nunca matava o motor. A
bancada flagrou a cena: **o trator descendo o leito do córrego a 9 km/h com
6,7 m de água por cima, trocando marcha normalmente.**

Correção, em duas partes:

- **Motor afogado.** Um diesel aspira ar por uma tomada baixa; passada a meia
  roda (`PROFUNDIDADE_VADEAVEL = 0,5`), entra água no lugar de ar e o motor
  para. A tração vai a zero e a telemetria publica rotação e acelerador zerados
  — senão o pacote REV J afirma um motor que deixou de existir.
- **Transmissão travada.** Motor morto com marcha engatada trava a roda. Sem
  isso a máquina escorregava leito abaixo por minutos: o veículo de raycast não
  tem atrito ESTÁTICO, então uma roda solta desce qualquer rampa se ninguém a
  segurar. **Medido**: sem o travamento a máquina rodava 1 m em 165 s e ia
  nivelando (8,3° → 4,5°); com ele, para onde parou e fica.

Este terceiro item é o que consertou a única regressão do `bun run verificar`
(§7).

---

## 6. Recalibração para máquina pesada — antes e depois

| Grandeza                       | Antes                          | Depois                        | Por quê                                                                                                                                                                                                                   |
| ------------------------------ | ------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Topo do trator 75 cv           | 45,0 km/h                      | **32,7 km/h**                 | 45 km/h é velocidade de picape. Relação da última marcha 16 → 22.                                                                                                                                                         |
| Topo da colheitadeira          | 33,3 km/h                      | **23,8 km/h**                 | 12,4 t não anda a 33 km/h em estrada. Últimas duas relações 34/25 → 44/35.                                                                                                                                                |
| Topo do pulverizador           | 50,0 km/h                      | **38,6 km/h**                 | 50 km/h só existe em veículo de estrada. Última 17 → 22.                                                                                                                                                                  |
| Topo da carregadeira           | 45,1 km/h                      | **35,1 km/h**                 | Última 14 → 18.                                                                                                                                                                                                           |
| Força de tração (1ª)           | `massaKg × 9`                  | `min(τ×relação/raio, μ×peso)` | Deixou de ser fator de ajuste. Nas quatro máquinas quem manda é a ADERÊNCIA (o trator teria 64 kN de torque contra 30 kN de aderência), então o número quase não mexeu — 30,6 → 30,0 kN — mas agora por um motivo físico. |
| Mola da direção                | `SpringSimulator(60, 10, 0,6)` | **`(60, 22, 0,78)`**          | Direção hidrostática de trator leva ~meio segundo entre comando e roda, não dois décimos.                                                                                                                                 |
| Esterço vs. velocidade         | fator 0,3                      | **0,55**                      | Em velocidade de transporte sobra uma fração do ângulo de manobra. É o que impede uma curva de 35° a 30 km/h — que, na vida real, é como ela tomba.                                                                       |
| Redução do câmbio              | 1,2                            | **1,8**                       | §5.1.                                                                                                                                                                                                                     |
| Massa, altura de CG, suspensão | —                              | **inalterados**               | O trator a 3,4 t com CG a 1,02 m é a referência que a bancada cobra (33,3 kN de peso sustentado) e é plausível para 75 cv. Mexer só mexeria os testes.                                                                    |

Efeito na bancada: cenário 3 mede **32,6 km/h** contra topo de 33 km/h (era
40,6 contra 45), com 5 subidas e **0 descidas** de marcha; cenário 4 freia de
32,4 a 0,0 km/h em 5 s.

---

## 7. Critérios de teste: o que mudou

**Nenhum limiar foi afrouxado. Nenhum caso foi removido. Nenhum `ok(...)` ficou
mais frouxo.**

Em `verificar-fisica.ts` e `verificar-dominio.ts` a única mudança é `await`
diante de `criarBancada()` e a propagação de `async` por `simular()` — a
adaptação estrutural prevista no contrato.

O que mudou de verdade, e não é critério de teste, é o **rumo de partida**:
`Math.PI` → **0**, em `bancada.ts` e `simulador.ts`. Rumo zero aponta o nariz
para +Z, a estrada de serviço que sai da sede para o talhão. Pi apontava para o
barracão a 22 m: bastava segurar W para bater na parede.

Isso passava despercebido porque o motor antigo, ao assentar a máquina no ar,
colava a atitude dela na de NASCIMENTO do corpo (sempre rumo zero) e jogava
fora o rumo pedido. `reposicionar` agora atualiza `initQuaternion` junto, e o
rumo pedido passou a ser respeitado. Verificado num worktree em `HEAD` com o
motor antigo: a máquina de fato saía rumo +Z, não pi.

### A regressão de `bun run verificar`, e por que não era o que parecia

O caso "encosta: a inclinação real do chassi chega à telemetria" caiu para 2,4°
(limiar: > 5°). A suspeita natural era o caminho de atitude — ordem de Euler,
convenção de quatérnio do Rapier. **Não era**, e a medição descarta:

```
t=75   pos=(22,-2.3,341)   incTerreno=16,0   incChassi=16,9
t=165  pos=(5,-0.3,330)    incTerreno=11,6   incChassi=11,3
t=180  pos=(-8,0.8,-261)   incTerreno= 2,3   incChassi= 2,4
```

O chassi acompanha o terreno dentro de 1°. O que mudou foi ONDE a máquina
estava no segundo 180: com o câmbio consertado ela deixou de rastejar a 3 km/h
e passou a cruzar a fazenda inteira — e o cenário amostrava um trecho plano.

A correção é a de §5.3: com o motor afogando no córrego e a transmissão
travando, a máquina para onde entrou na água e fica lá, e a telemetria lê os
**6,6°** daquele ponto. Conserto de implementação, não de critério.

---

## 8. Arquivos fora da minha lista que precisei tocar

- `src/simulador/sketchbook/**` — previsto no contrato.
- `src/simulador/fazenda/maquinas.ts` — dentro de `fazenda/**`; recalibração.
- `src/dominio/campo3d/veiculo.ts` — previsto; só o texto do cabeçalho.
- `src/routes/campo-3d.tsx` — **liberado pela integração** depois que a frente 2
  fechou; só a frase que anunciava o motor antigo.
- `PRONTIDAO.md` e `README.md` — texto: a nota do caso vermelho ficou obsoleta
  (ele está verde) e a inicialização assíncrona precisava estar escrita.
- `package.json` / `bun.lock` — remoção do `cannon-es`.

**Não precisei tocar `vite.config.ts`.** A permissão excepcional não foi usada:
o pacote `-compat` traz o WASM embutido em base64, sem busca de arquivo e sem
top-level await. `bun run build` gera `.output` com
`dimforge__rapier3d-compat.mjs` (2,9 MB, 1,1 MB gzip) sem nenhum ajuste.

---

## 9. Para a integração

- `Fazenda.reconstruirTerreno()` está pronto e é o gancho para `aoTrocarGrade`.
  Refaz malha visual, colisor de campo de alturas e lâmina d'água; tira o corpo
  velho do mundo ANTES de pôr o novo (dois campos sobrepostos deixariam a
  máquina flutuando no mais alto) e descarta a geometria antiga. Não toca em
  sede, mata nem cercas — quem decide se elas ainda fazem sentido no campo novo
  é a integração.
- `cenario.ts` lê `LADO`/`METADE`/`PASSO_M` sempre dentro de função, nunca em
  constante de módulo. `World.isOutOfBounds` também acompanha `METADE`.
- `garantirFisica()` mantém a assinatura que `src/simulador/gemeo/` importa.
- `tela.tsx` deixou de depender só de `requestAnimationFrame` para montar: o
  portão agora é rAF **ou** um prazo de 300 ms, o que chegar primeiro. Navegador
  nenhum entrega quadros a uma aba em segundo plano, e sem o prazo abrir
  `/campo-3d` numa aba de fundo deixava a tela presa no "carregando" para
  sempre. Reproduzido e corrigido.

### Observação que não é minha para consertar

O console de `/campo-3d` acusa `THREE.WebGLProgram: 'luminance' : redefinition`
no shader de céu (`sketchbook/shaders/SkyShader.ts`). É anterior a esta frente —
o three.js 0.185 passou a declarar `luminance` por conta própria e o shader
portado declara de novo. Não tem relação com física; o único toque nesse arquivo
foi o comentário de cabeçalho.
