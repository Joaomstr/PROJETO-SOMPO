# Guia para agentes

- Gerenciador de pacotes/runtime: **Bun** (`bun install`, `bun run dev|build|lint`).
- Nunca reescrever histórico já publicado na `main`: push na `main` faz deploy
  de produção na Vercel automaticamente.
- Idioma do código e da interface: **português do Brasil** (nomes de domínio,
  comentários e textos de tela).
- Dados: o portal opera apenas com dados reais do Supabase. Telemetria
  simulada existe somente via simulador 3D (`/campo-3d`), que envia pacotes
  REV J pelo endpoint público real com perfil `simulador-3d` — o servidor a
  marca como simulada. Nunca reintroduzir catálogo/estado mockado no cliente.
- Segredos (service role, chaves de IA) só no servidor — jamais em código,
  `.env` versionado ou bundle.
- Migrações: adicionar arquivo novo em `supabase/migrations/` E refletir no
  consolidado `supabase/consolidado/schema-completo.sql`.
- Mexeu em `src/dominio/campo3d/` ou `src/simulador/`: rode `bun run verificar`
  e `bun run verificar:fisica`. Eles montam o simulador de produção sem
  navegador (`scripts/bancada.ts`) — nunca reimplemente a física para testá-la.
