# Prontidão — como colocar o portal em operação

Este documento é o caminho do zero até o primeiro alerta na tela. O portal
**não tem dados de demonstração**: ele começa vazio de propósito, e cada passo
abaixo acende uma parte dele. O próprio painel mostra este mesmo checklist com
os itens já concluídos marcados.

Produção: <https://projeto-sompo.vercel.app>

---

## 1. Aplicar o schema no Supabase

**Só você pode fazer este passo** — exige o SQL Editor do projeto.

No painel do Supabase → **SQL Editor** → cole e execute:

- Projeto zerado: `supabase/consolidado/schema-completo.sql` (o arquivo inteiro).
- Projeto que já tinha as tabelas antigas: apenas
  `supabase/migrations/20260818150000_catalogo_real.sql`, que é idempotente.

A migração nova cria `clientes`, `fazendas`, `equipamentos` e
`checkins_condutor`, liga o Realtime em `eventos_telemetria` e troca o provedor
de IA padrão do gateway da Lovable para a Anthropic.

Depois de aplicar, entre no portal e abra `/painel`: o passo 1 do checklist
passa a dizer que todas as tabelas existem. Enquanto ninguém verificar, ele diz
que **não** verificou — nunca o contrário.

## 2. Entrar como superadmin

```
E-mail: superadmin@farmguardian.ai
Senha : a definida na migração (ver abaixo) — nunca fica escrita neste repositório
```

O usuário é criado pela migração `20260810090100_superadmin_seed.sql`. Antes
de aplicá-la num projeto novo, **edite a linha `v_senha`** com uma senha sua;
o placeholder que está lá não é aceito. Num projeto que já tem o usuário,
troque a senha em Supabase → Authentication → Users (ou por "Esqueci minha
senha" na tela de entrada). O repositório é público: nenhuma senha real pode
morar em arquivo versionado — nem em SQL, nem em documentação, nem no código
do cliente.

Há também um **acesso local**, que abre a interface sem o Supabase — mas ele
vem **desativado**: não existe mais credencial de fábrica (houve `admin`/
`admin` numa fase de demonstração, e era adivinhável num site público). Para
habilitá-lo, defina uma credencial pela tela `/acesso-local` (vale só naquele
navegador) ou por `VITE_ACESSO_LOCAL_EMAIL` e `VITE_ACESSO_LOCAL_HASH` na
Vercel — gere o hash com `bun run scripts/gerar-hash.ts <senha>`.

Ele serve para navegar, não para operar: nenhuma ação de servidor funciona por
ele, e a tela avisa isso explicitamente. É deliberado — se ele liberasse as
funções de administração, qualquer pessoa com a URL pública teria escrita no
banco. E nenhum dos dois caminhos torna a credencial secreta: quem confere a
senha é o navegador, e o hash viaja no bundle de qualquer forma.

> **O portal não entra mais sozinho.** Até setembro de 2026 a raiz do site
> fazia login automático com o superadmin, com a senha dentro do JavaScript
> público. Isso acabou: a tela de entrada pede a credencial, que só existe no
> Supabase.

## 3. Cadastrar a operação real — `/fazendas`

Nesta ordem, porque cada um depende do anterior:

1. **Cliente** — o segurado (nome, apólice, segmento).
2. **Unidade** — a fazenda, com **latitude e longitude da sede**. Essa
   coordenada posiciona o pacote quando o rastreador não tem GPS e é o centro
   da busca por corpos de água.
3. **Frota** — cada trator segurado que vai receber um rastreador.
4. **Corpos de água** — botão _Buscar corpos d'água reais (Overpass)_ em cada
   unidade. **Sem geofence a distância de água não entra no score e toda
   avaliação da unidade sai marcada como degradada.**

## 4. Provisionar o rastreador — `/provisionamento`

Gera o `deviceId` e o **token, exibido uma única vez**. A tela entrega o bloco
pronto para colar em `firmware/sam-001-rev-j/config.local.h` — arquivo fora do
git, porque token e senha de Wi-Fi não podem morar num arquivo versionado.

## 5. Primeiro pacote

Dois caminhos, e ambos percorrem o mesmo pipeline real (endpoint → tradutor
REV J → modelo de risco → banco → telas):

- **Hardware em campo**: ligue a placa. O pacote aparece em `/dispositivos`
  já com score calculado.
- **Sem hardware**: `/campo-3d`. Dirija o trator, informe `deviceId` e token, e
  ligue o envio. Os pacotes entram com perfil `simulador-3d`, que o servidor
  marca como **simulado** — nunca se confundem com telemetria de campo.

Cruzando o limiar configurado, o alerta aparece em `/alertas` em tempo real,
sem recarregar a página.

---

## Chaves de API

| O quê                     | Precisa de chave? | Onde                        |
| ------------------------- | ----------------- | --------------------------- |
| Open-Meteo (clima)        | não               | já ativo                    |
| Overpass (corpos de água) | não               | já ativo                    |
| Nominatim (endereço)      | não               | já ativo                    |
| OSRM (rota alternativa)   | não               | já ativo                    |
| Tiles OpenStreetMap       | não               | já ativo                    |
| **IA generativa**         | **sim**           | `/configuracoes` → aba IA   |
| Traccar (opcional)        | URL do servidor   | `/configuracoes` → hardware |

Para a IA, cole a chave da **Anthropic** ou da **OpenAI** em `/configuracoes` e
clique em _Testar_ — o teste faz uma chamada real e mostra a latência. A chave
também pode ficar na Vercel, como `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`: ela
vale sempre que `/configuracoes` estiver sem chave (a do banco manda quando as
duas existem). **Sem chave o sistema não quebra**: os resumos e recomendações
continuam saindo pela lógica determinística, apenas sem texto livre gerado por
modelo — e o painel diz o motivo embaixo do resumo.

**Assistente de IA (chat).** Botão "Assistente" na barra do aplicativo, em toda tela,
para sessões reais. O servidor monta o contexto a cada mensagem a partir do escopo
do usuário (papéis, cliente e fazendas permitidas), então a IA só responde sobre o
que aquela conta enxerga — e diz quando algo não está no escopo, em vez de
inventar. Usa a mesma chave e o mesmo limite diário de /configuracoes.

**Bloqueio remoto (desligar / ligar a máquina).** Na ficha do equipamento, para a
administração e o gestor da fazenda, com confirmação digitada. O comando viaja na
resposta da telemetria e a placa confirma no pacote seguinte (contrato em
`docs/hardware-sam-001.md` → Comandos). O simulador `/campo-3d` executa e confirma;
a SAM-001.3 REV10/REV11 recebe mas ainda não tem relé — o estado para em "entregue
ao rastreador". O log fica na auditoria (`tipo = bloqueio`), sem tabela nova.

Segredos de servidor (Vercel → Settings → Environment Variables):

- `SUPABASE_SERVICE_ROLE_KEY` — **obrigatória**. Sem ela nenhuma ação de
  superadmin e nenhuma ingestão de telemetria funciona.
- `SUPABASE_URL` e `SUPABASE_ANON_KEY` — já criadas pela integração nativa.
- `WEBHOOK_ALERTAS_URL` — opcional. URL do Webhook do n8n que recebe cada
  alerta novo (`POST` no formato do Database Webhook do Supabase) e dispara o
  aviso ao gestor no WhatsApp. `WEBHOOK_ALERTAS_TOKEN`, também opcional, vai em
  `Authorization: Bearer …` para o n8n conferir a origem.

---

## Verificação local

```bash
bun install
bun run dev              # http://localhost:8080
bun run verificar        # tradutor REV J, modelo de risco e sensores
bun run verificar:fisica # 9 cenários da física do simulador
bun run build
```

Os dois `verificar` rodam **o simulador de produção**, sem navegador. Isso é
possível porque `scripts/bancada.ts` monta o mesmo mundo que a tela monta — a
mesma fazenda com colisão, a mesma máquina do catálogo, o mesmo laço de quadro
do Sketchbook — criando o `World` sem executar o construtor, que é a única
parte que exige WebGL. Não há reimplementação da física em lugar nenhum: se o
motor mudar, a bancada muda junto.

O motor de física é o **Rapier** (WebAssembly). Ele exige inicialização
assíncrona, então `criarBancada()` é `async` e espera `garantirFisica()` — a
mesma espera que a tela faz em `Simulador.criar()`. É por isso que os dois
scripts usam `await` antes de montar cada mundo.

`verificar:fisica` confere o que o projeto depende de ser real: a suspensão
sustentar exatamente o peso, o acelerômetro ler 1 g parado e nivelado, o solo
cobrar resistência ao rolamento proporcional à carga, o trator acelerar até a
velocidade de transporte sem o câmbio caçar marcha, o freio chegar às rodas,
patinar na várzea, acompanhar o relevo sem capotar sozinho, transferir carga
entre os lados na curva e repetir tudo de forma determinística.

`verificar` cobre a tradução do payload REV J, a calibração do modelo de risco
e a física dos sensores — e nesta parte também dirige a máquina de verdade, em
vez de declarar uma velocidade.

Vale rodar os dois antes de qualquer commit que toque em
`src/dominio/campo3d/` ou em `src/simulador/`.

> `bun run lint` hoje acusa milhares de erros de formatação nos arquivos
> importados do Sketchbook (`src/simulador/sketchbook/`), que usam tabulação
> enquanto o Prettier do projeto usa espaços. É ruído conhecido, anterior a
> qualquer mudança recente: para checar o seu código, aponte o eslint para os
> arquivos que você tocou.

---

## Quando o deploy falha sem log

Esta seção existe porque o mesmo diagnóstico já foi refeito do zero várias
vezes, e cada volta custou commits que não consertaram nada.

**A assinatura.** `BUILD_FAILED` com `"Resource provisioning failed"`, deploy
morrendo em ~600 ms, **zero linhas de log**. Zero linhas é a informação
principal: o build não começou, o repositório nem chegou a ser clonado. Nada
que esteja no código pode causar isso, porque nada do código foi lido ainda.

**O que já foi verificado e não é a causa** — não repetir:

- O código. `VERCEL=1 bun run build` passa e gera `.vercel/output` no formato
  Build Output API v3, `tsc --noEmit` passa limpo e os dois `verificar` passam
  inteiros. De qualquer forma isso não chega perto do deploy: um build que nem
  clona o repositório não roda bancada nenhuma.
- A versão do Node. O projeto está em 24.x e o último deploy verde rodou em
  `nodejs24.x`. Fixar `engines.node` só cria conflito novo.
- O preset de framework. Já trocado para "Other"; o `vercel.json` descreve o
  build inteiro.
- Commit vazio para redisparar. Já foram quatro. Enquanto o projeto está
  pausado, redisparar o mesmo conteúdo dá o mesmo resultado — o que faltava
  era despausar, não recomeçar o build.

**A causa era o projeto pausado, e a cura é uma chamada.** O estado está na
Vercel, não no repositório: projeto pausado tem a Production Deployment
bloqueada, e o bloqueio acontece antes do clone — daí os zero logs.
`POST /v1/projects/{id}/unpause` resolve. Depois de chamá-lo, o primeiro push
construiu em **22 segundos** e ficou `READY`, no mesmo conteúdo que vinha
morrendo em 600 ms.

**Não acredite no campo `live` para saber se pegou.** Este é o detalhe que
custa uma tarde. Depois do despause bem-sucedido, `GET /v1/projects/{id}`
continuou respondendo `live: false`, com o `updatedAt` congelado no horário do
último deploy que falhou. Ler isso como "o despause não surtiu efeito" é o
erro natural — e leva a inventar causas mais graves, como bloqueio de conta ou
limite de uso do plano Hobby. A única leitura confiável é **disparar um deploy
e olhar o estado dele**: se sair do provisionamento e virar `BUILDING`, pegou.

Se um dia o despause realmente não pegar, aí sim o caminho é o painel do dono
da conta, em Settings → Billing / Usage — nenhuma ferramenta de API expõe
motivo de bloqueio de conta.

**Enquanto durar, a produção não caiu — congelou.**
<https://projeto-sompo.vercel.app> continua servindo normalmente o último
deploy verde. O que não acontece é a publicação de commits novos, então o
sintoma é o site parecer velho, não o site sumir. Para saber qual versão está no ar sem depender do
painel, olhe uma mudança conhecida no HTML servido; por exemplo, o campo de
usuário da tela de entrada — que é a raiz `/`, não existe rota `/entrar` — era
`type="email"` até `a9673f3` e virou `type="text"` depois dele.

**Por que dois endereços se comportam diferente.** A proteção de deploy está
em `ssoProtection: all_except_custom_domains`. Então
`projeto-sompo-sompo2.vercel.app` e `projeto-sompo-git-main-sompo2.vercel.app`
respondem 302 para o login da Vercel, enquanto `projeto-sompo.vercel.app`
responde 200 para qualquer pessoa. Os dois primeiros estarem "fora do ar" para
um visitante é a proteção funcionando, não o deploy quebrado — não confundir
os dois sintomas.
