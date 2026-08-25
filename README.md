# Agro Risco · Farm Guardian AI — Challenge Sompo Seguros (FIAP)

Plataforma AI-first de prevenção de perdas em equipamentos agrícolas segurados.
Tratores antigos, sem telemetria de fábrica, recebem o rastreador **SAM-001**
(ESP32 + sensores embarcados). A telemetria chega ao endpoint público de
ingestão, é enriquecida com dados ambientais abertos (Open-Meteo, Overpass,
Nominatim) e vira **score de risco explicável**, alerta e recomendação — com
trilha de auditoria completa.

## Stack

- **Frontend/SSR**: TanStack Start (React 19, Vite, Nitro) + Tailwind CSS 4,
  em **JavaScript** (`.js`/`.jsx`) — telas, componentes, domínio, server
  functions e o endpoint público de ingestão. Os contratos que atravessam
  módulo são descritos em JSDoc (`src/dominio/tipos.js`).
- **Banco/Auth/Realtime**: Supabase (PostgreSQL + RLS)
- **3D**: three.js + @react-three/fiber (simulador de campo dirigível), em
  **TypeScript** — `src/simulador/`, `src/dominio/campo3d/`,
  `src/dominio/rev-j.ts`, `src/componentes/simulador/` e a tela
  `src/routes/campo-3d.tsx`. É o único TypeScript do `src/`, junto do
  `routeTree.gen.ts`, que é gerado.
- **Hardware**: SAM-001 REV J (firmware em `firmware/sam-001-rev-j/`)
- **Deploy**: Vercel (push na `main` publica em produção)

## Rodando localmente

```sh
bun install
bun run dev        # http://localhost:8080
bun run build      # build de produção (Nitro)
bun run lint
```

## Primeira configuração (superadmin)

1. Aplique `supabase/consolidado/schema-completo.sql` no SQL Editor do projeto
   Supabase (ou as migrações de `supabase/migrations/` em ordem).
2. Entre com o superadmin (ver `PRONTIDAO.md`) e abra **/configuracoes**: cole
   as chaves de IA (OpenAI/Anthropic), teste cada API aberta e salve.
3. Em **/fazendas** cadastre cliente → fazenda → equipamentos reais.
4. Em **/provisionamento** gere o token de cada rastreador.
5. **/campo-3d** dirige um trator simulado que envia pacotes REV J reais pelo
   pipeline inteiro — ideal para demonstrar sem hardware em mãos.

Documentação de operação e contrato da API: rota **/documentacao** no app e
`docs/hardware-sam-001.md`.
