# Contrato entre as frentes — simulador / gêmeo digital

Documento de coordenação. Ele existe porque três frentes mexem no simulador ao
mesmo tempo, na MESMA árvore de trabalho. Nada aqui é negociável por uma frente
sozinha: quem precisar mudar o contrato para e avisa a integração.

## Propriedade de arquivo (quem pode escrever onde)

| Frente | Pode escrever em |
| --- | --- |
| **1 · Física (Rapier)** | `src/simulador/sketchbook/**`, `src/simulador/fazenda/**`, `src/simulador/simulador.ts`, `src/simulador/fisica.ts` (novo), `src/dominio/campo3d/veiculo.ts`, `src/componentes/simulador/tela.tsx`, `scripts/bancada.ts` |
| **2 · Terreno real (MDE)** | `src/dominio/campo3d/terreno.ts`, `src/dominio/campo3d/mde.ts` (novo), `src/dominio/campo3d/terreno.functions.ts` (novo), `src/componentes/simulador/gemeo-upload.tsx` (novo), `src/routes/campo-3d.tsx`, `supabase/migrations/**`, `supabase/consolidado/schema-completo.sql` |
| **3 · Múltiplos veículos** | `src/simulador/gemeo/**` (novo), `src/componentes/simulador/gemeo/**` (novo), `src/routes/gemeo.tsx` (novo), acréscimos em `src/dominio/campo3d/sensores.ts` |
| **Integração** | qualquer um dos acima, depois que as três terminarem |

Precisou de mudança fora da sua lista: **não faça**. Escreva o pedido em
`docs/handoff-frente-<n>.md` e siga.

## Contratos combinados

### 1. Inicialização assíncrona da física

O Rapier é WASM e exige `await RAPIER.init()` antes de qualquer corpo existir.
Frente 1 cria `src/simulador/fisica.ts`:

```ts
export async function garantirFisica(): Promise<void>;  // idempotente
export function rapier(): typeof RAPIER;                // lança se não inicializado
```

Ninguém constrói `World` sem antes `await garantirFisica()`.

`Simulador` ganha fábrica: `static async criar(opcoes): Promise<Simulador>`.
`criarBancada()` em `scripts/bancada.ts` passa a ser `async`.

### 2. Fonte única de altura — inalterada

`terreno.ts` continua sendo a ÚNICA fonte de altura para física e render.
`alturaEm` / `normalEm` / `atritoEm` / `rolamentoEm` / `zonaEm` mantêm assinatura
e semântica. Nenhuma frente pode duplicar altura em outro lugar.

### 3. Grade trocável em tempo real (frente 2 fornece, integração liga)

`terreno.ts` acrescenta, sem quebrar nada do que já exporta:

```ts
export interface GradeTerreno {
  fonte: "procedural" | "mde";
  lado: number;          // metros de lado do campo
  res: number;           // amostras por lado
  alturas: Float32Array; // res*res, linha-maior, iz*res+ix
  rotulo: string;        // o que mostrar na tela
}
export function definirGradeReal(g: GradeTerreno): void;
export function voltarAoProcedural(): void;
export function gradeAtual(): GradeTerreno;
/** Assina troca de grade. Devolve o cancelador. */
export function aoTrocarGrade(cb: () => void): () => void;
```

`LADO`, `METADE` e `PASSO_M` passam de `const` para `let` exportado (ligação
viva do ESM), recalculados a cada troca de grade. Sem upload, o modo procedural
de hoje continua idêntico — bit a bit no comportamento.

Quem reconstrói a cena ao trocar a grade é a **integração**, assinando
`aoTrocarGrade`. Frente 2 não mexe em `cenario.ts`.

### 4. Conversão de coordenada (frente 3 fornece)

`sensores.ts` já tem `localParaLatLon(x, z, latSede, lonSede)`. Frente 3
acrescenta o inverso EXATO, no mesmo arquivo:

```ts
export function latLonParaLocal(lat, lon, latSede, lonSede): { x: number; z: number };
```

Convenção herdada e obrigatória: **+z = norte (lat), +x = leste (lon)**.

### 5. Realtime já existe — reaproveitar

`src/dominio/motor.ts` já assina `eventos_telemetria` (canal `motor-telemetria`)
e publica `telemetriaRecente` no estado do app, lido por `useEstado()` em
`src/app/estado.tsx`. Frente 3 consome esse estado; **não cria assinatura nova**.

## Regras que valem para todo mundo

- Português do Brasil em nomes de domínio, comentários e textos de tela.
- Nenhum segredo no cliente. Chave de serviço só em server function.
- Migração: arquivo novo em `supabase/migrations/` **E** refletido em
  `supabase/consolidado/schema-completo.sql`. Os dois, sempre.
- Lint só nos arquivos que você tocou: `bunx eslint <caminhos>`. O projeto
  inteiro acusa ~5,7 mil erros pré-existentes de tabulação no sketchbook.
- `bun run verificar` e `bun run verificar:fisica` são da frente 1 enquanto a
  migração do motor estiver em curso. As outras frentes não os rodam.
