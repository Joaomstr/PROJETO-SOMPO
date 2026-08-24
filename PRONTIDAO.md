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
Senha : AgroRisco#2026!VqTz
```

Criado pela migração `20260810090100_superadmin_seed.sql`. **Troque a senha no
primeiro acesso** (Supabase → Authentication, ou "Esqueci minha senha").

Há também um **acesso local** que abre a interface sem o Supabase:

```
Usuário: admin
Senha  : admin
```

Ele serve para navegar, não para operar: nenhuma ação de servidor funciona por
ele, e a tela avisa isso explicitamente. É deliberado — se ele liberasse as
funções de administração, qualquer pessoa com a URL pública teria escrita no
banco.

> **O portal está aberto.** `admin`/`admin` é adivinhável e o site é público.
> Isso é uma escolha de operação, para a demonstração ser direta, e o limite
> continua valendo: quem entra por aqui navega, não escreve. Para fechar,
> defina `VITE_ACESSO_LOCAL_EMAIL` e `VITE_ACESSO_LOCAL_HASH` na Vercel — gere
> o hash com `bun run scripts/gerar-hash.ts <senha>` — ou troque pela própria
> tela `/acesso-local`, que vale só naquele navegador. Note que nenhum dos dois
> caminhos torna a credencial secreta: quem confere a senha é o navegador, e o
> hash viaja no bundle de qualquer forma.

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

Gera o `deviceId` e o **token, exibido uma única vez**. A URL pronta para o
`BACKEND_URL` do `config.h` aparece na tela, com o token já na querystring —
o firmware REV J não precisa de alteração de código para autenticar.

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
clique em _Testar_ — o teste faz uma chamada real e mostra a latência. **Sem
chave o sistema não quebra**: os resumos e recomendações continuam saindo pela
lógica determinística, apenas sem texto livre gerado por modelo.

Segredos de servidor (Vercel → Settings → Environment Variables):

- `SUPABASE_SERVICE_ROLE_KEY` — **obrigatória**. Sem ela nenhuma ação de
  superadmin e nenhuma ingestão de telemetria funciona.
- `SUPABASE_URL` e `SUPABASE_ANON_KEY` — já criadas pela integração nativa.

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
