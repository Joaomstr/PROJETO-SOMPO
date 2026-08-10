# Etapa final — telas completas, painel de superadmin e prontidão para teste físico

Hoje existem 9 telas (login, seleção de unidade, recuperar acesso, painel, mapa, alertas lista/detalhe, equipamentos lista/detalhe). O menu lateral já lista 18 destinos: 12 rotas ainda não existem e hoje levam a erro de navegação. Todo o estado vive em memória no navegador (`src/dominio/motor.ts`), sem backend, sem login real e sem armazenamento de chaves.

Esta etapa fecha as telas restantes, cria backend real com login único de superadmin e transforma as integrações (clima, mapas, rotas, IA, rastreadores) em configuração real e testável.

## 1. Backend real (Lovable Cloud)

Ativar o Cloud para ter banco, autenticação e código de servidor:

- **Login único de superadmin**: um usuário criado por migração, com e-mail e senha fixos que eu envio no chat após criar. Sem tela de cadastro público; os demais perfis (gestor, analista, técnico, condutor) continuam como perfis de visualização escolhidos pelo superadmin dentro do app.
- **Tabelas**: `perfis_usuario`, `papeis_usuario` (papéis em tabela separada), `configuracao_integracoes`, `dispositivos_campo`, `chaves_dispositivo`, `eventos_telemetria`, `alertas`, `auditoria`.
- **Chaves de IA (OpenAI/Anthropic)**: nunca ficam no banco nem no navegador. O painel de superadmin grava-as como segredos do servidor; a tela mostra apenas "configurada / não configurada", data da última validação e botão *Testar conexão*.
- Todas as chamadas externas passam a sair do servidor, não do navegador.

## 2. Painel de superadmin (novo, 5 abas)

- **Provedores de IA** — escolher OpenAI ou Anthropic, informar a chave, escolher o modelo, definir prompt operacional, limite de custo por dia, e testar com uma chamada real. Com IA ativa, os resumos e recomendações passam a ser gerados pelo modelo; sem chave, o sistema continua na lógica determinística atual (nunca quebra).
- **APIs abertas** — Open-Meteo, Nominatim, Overpass, OSRM e camada de tiles do OpenStreetMap: URL base editável (permite apontar para instância própria), tempo de cache, timeout, ativar/desativar, e botão *Testar* que mostra latência real, resposta e status. Hoje as três primeiras estão fixas no código; OSRM e tiles ainda não existem e serão implementados de fato (rota alternativa fugindo de área de risco e mapa real em tiles).
- **Rastreadores e hardware** — servidor Traccar (URL, porta OsmAnd, usuário/token), intervalo de reporte, limiares do acelerômetro, tensão mínima de bateria, e o endpoint público de ingestão que o ESP32 vai chamar, com token por dispositivo e instruções de gravação no firmware.
- **Dispositivos físicos** — cadastro/provisionamento de cada rastreador: `deviceId`, equipamento vinculado, geração e revogação de token, último contato real, firmware, e teste "aguardando primeiro pacote".
- **Políticas e limiares** — os parâmetros de risco que hoje vivem só na memória passam a persistir no banco e valer para todos os usuários.

## 3. Ingestão real de campo

Endpoint público `/api/public/telemetria` compatível com o protocolo OsmAnd (o mesmo que o ESP32 e o Traccar enviam), autenticado por token de dispositivo, que grava telemetria, roda o modelo de risco no servidor, gera alertas e registra auditoria. É isso que permite o teste físico: ligar o rastreador no trator e ver o equipamento aparecer no mapa.

O simulador continua existindo, e cada dado exibido segue marcado como **real** ou **simulado**.

## 4. Telas restantes (12)

Inteligência: Painel da IA, Inbox de ações, Comparação de equipamentos.
Sompo: Portfólio, Auditoria, Relatórios (com exportação).
Campo: Dispositivos, Provisionamento, Central de simulação, Saúde do sistema.
Administração: Configurações, Usuários e perfis, Fazendas e unidades, Documentação e o Painel de superadmin.

Todas funcionais com dados do motor/banco — nenhuma tela decorativa.

## 5. Mapa real

Trocar o mapa SVG atual por mapa em tiles do OpenStreetMap com camadas de corpos d'água (Overpass), geofences, frota ao vivo e rota alternativa calculada pelo OSRM quando o equipamento está indo em direção a área crítica.

## 6. Go-to-market

Página pública de apresentação do produto, metadados/SEO por rota, e um guia de teste físico (passo a passo do ESP32 até o alerta na tela).

## Detalhes técnicos

- TanStack Start: telas como rotas em `src/routes`, lógica de servidor em `createServerFn`, ingestão em `src/routes/api/public/`.
- Papéis em tabela separada com função `has_role` SECURITY DEFINER; RLS + GRANTs em todas as tabelas.
- Chaves de terceiros como segredos de servidor; o navegador nunca as recebe.
- Cada integração externa mantém cache por célula geográfica e degradação explícita (nunca valor "favorável" silencioso), como já existe hoje.

## Entrega

Ao final envio no chat o e-mail e a senha do superadmin, e o checklist de teste físico.
