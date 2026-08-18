# Prontidão para teste físico e go-to-market

Este documento resume o que foi implementado nesta etapa e os passos que **precisam ser
executados fora deste ambiente** (eu não tenho acesso a `git`, `bun`/`npm`, ao Supabase CLI
nem à service role key deste projeto a partir daqui — só ao código-fonte).

## 1. O que mudou

- **Login único de superadmin**, real, via Supabase Auth (`src/routes/index.tsx`). O antigo
  acesso de demonstração (qualquer perfil, sem senha real) foi removido — era uma porta
  aberta incompatível com produção.
- **Seletor "Visualizar como"** no cabeçalho (só visível para a sessão real): troca a lente de
  navegação entre gestor/analista/técnico/condutor sem precisar de outro login.
- **Painel de superadmin em `/configuracoes`**: Provedores de IA (OpenAI/Anthropic/gateway
  gerenciado, com chave, modelo, limite de custo diário e teste real), APIs abertas
  (Open-Meteo, Nominatim, Overpass, OSRM, tiles OSM), hardware/Traccar e políticas de risco —
  tudo persistido no banco e testável com um clique.
- **`/provisionamento`**: gera o token de cada rastreador físico (mostrado uma única vez) e a
  URL de teste pronta para o firmware.
- **`/usuarios`**: convite real por e-mail e concessão/revogação de papéis.
- **`/fazendas`**: busca corpos d'água reais via Overpass e salva como geofence real
  (usada pela ingestão física — nunca a semente de demonstração).
- **`/documentacao`**: visão geral, contrato da API e guia passo a passo de teste físico.
- **Endpoint público `POST /api/public/telemetria`** (`src/routes/api/public/telemetria.ts`):
  ingestão real autenticada por token de dispositivo, roda o modelo de risco no servidor com
  clima real (Open-Meteo) e geofence real (Overpass), grava telemetria/alerta/auditoria.
- **Mapa com tiles reais do OpenStreetMap** (sem novas dependências — matemática de slippy map
  direto no SVG existente) e **rota alternativa via OSRM** na ficha do equipamento e no mapa.
- **Nominatim** (geocodificação reversa) na ficha do equipamento e em `/fazendas`.
- **IA generativa real** (OpenAI ou Anthropic, com fallback automático para a lógica
  determinística existente): botão "Gerar com IA real" no Dashboard e caixa "Perguntar à IA"
  em `/ia`.
- Nenhuma dependência nova foi adicionada ao `package.json` — não é necessário `bun install`
  além do que já era necessário antes.

## 2. Credenciais do superadmin

```
E-mail: superadmin@farmguardian.ai
Senha : AgroRisco#2026!VqTz
```

**Troque a senha assim que fizer o primeiro login** (Supabase → Authentication, ou via
"Esqueci minha senha" na tela de login). Este usuário é criado pela migração
`supabase/migrations/20260810090100_superadmin_seed.sql`.

## 3. Passos que faltam rodar (fora deste ambiente)

1. **Aplicar as duas novas migrações** em `supabase/migrations/`:
   - `20260810090000_geofences_reais.sql`
   - `20260810090100_superadmin_seed.sql`

   Formas de aplicar (qualquer uma):
   - Reabrir o projeto no editor da Lovable — normalmente sincroniza e aplica migrações novas
     automaticamente ao detectar os arquivos.
   - `supabase link --project-ref rdczfeberjeueukfomea && supabase db push` (Supabase CLI).
   - Colar o conteúdo dos dois arquivos, nessa ordem, no SQL Editor do painel do Supabase.

   **Se a criação do usuário em `auth.users` falhar** (mensagem de erro na migração de
   superadmin — pode variar com a versão do GoTrue): crie o usuário manualmente em Supabase →
   Authentication → Users com o e-mail acima, depois rode só este bloco:

   ```sql
   INSERT INTO public.papeis_usuario (user_id, role)
   SELECT id, 'superadmin' FROM auth.users WHERE email = 'superadmin@farmguardian.ai'
   ON CONFLICT (user_id, role) DO NOTHING;
   ```

2. **Confirmar os segredos de servidor** já configurados pelo Lovable Cloud (não ficam no
   `.env` do projeto por segurança):
   - `SUPABASE_SERVICE_ROLE_KEY` — necessária para todas as ações de superadmin e para a
     ingestão real.
   - `LOVABLE_API_KEY` — só necessária se o provedor de IA ficar em "gateway gerenciado"; com
     OpenAI/Anthropic configurados em `/configuracoes`, não é preciso.

3. **Rodar localmente para conferir** (`bun install && bun run dev`) — como não tenho `bun`
   neste ambiente, não consegui compilar nem rodar o projeto para validar. Revisei o código
   manualmente com cuidado, mas o primeiro `bun run dev`/`bun run lint` depois de aplicar as
   migrações é o teste de fumaça recomendado antes de ir a campo.

4. **`git init` e primeiro commit** — este projeto não tinha controle de versão neste diretório
   (não tenho `git` disponível aqui para fazer isso por você). Vale iniciar um repositório e
   commitar antes de qualquer teste físico, para ter um ponto de rollback.

## 4. Roteiro de teste físico

Passo a passo completo em `/documentacao` dentro do app. Resumo:

1. `/configuracoes` → testar Open-Meteo, Nominatim, Overpass, OSRM e tiles OSM.
2. `/fazendas` → buscar e salvar geofences reais de água para a fazenda do piloto.
3. `/provisionamento` → gerar `deviceId` + token do rastreador.
4. Gravar no firmware do ESP32 o `POST` para `/api/public/telemetria` (contrato completo em
   `/documentacao`).
5. Ligar o rastreador → primeiro pacote aparece em `/dispositivos` já com score calculado.
6. Se cruzar o limiar configurado, o alerta aparece em `/alertas` com origem "real".
