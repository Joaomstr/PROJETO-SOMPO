# Decisões tomadas sem perguntar (registro)

1. **Projeto do vídeo** — o "projeto desta pasta" é a solução serverless pedida
   (pasta `monitoramento-serverless/` do repositório PROJETO-SOMPO), não o portal
   web inteiro. O vídeo fica em `monitoramento-serverless/video/`.
2. **Nome no vídeo** — o prompt traz "Meu nome: Pedro Grigório", mas a sessão do
   Learner Lab é do João Paulo Melo Sotero (a entrega exige o usuário logado).
   O título traz o João como quem grava e o cartão final lista o grupo Sompo
   Safe inteiro (João, Leonardo, Pedro e Cauã, com RM).
3. **Disciplina/professor** — não informados e não encontrados no repositório.
   O vídeo diz "Trabalho FIAP" sem inventar nome de disciplina ou professor.
4. **Integrante notificado** — o próprio João (joaopaulomstr@gmail.com), único
   e-mail em que dá para mostrar o recebimento de verdade.
5. **Faixas de risco** — as mesmas do modelo do portal (`src/dominio/risco.ts`):
   média < 95 °C baixo, 95–104,9 °C médio, ≥ 105 °C alto. Configuráveis por
   variável de ambiente da Lambda.
6. **Dados** — 30 medições de exemplo (6 tratores, nomes de fazendas e modelos
   reais de mercado), gravadas pelo `deploy.sh`. São declaradas como exemplo no
   PROJETO.md; o vídeo não diz que vieram de tratores reais.
7. **Implantação** — tabela, tópico, Lambdas e Step Function criados pelo
   `scripts/deploy.sh` no CloudShell (o terminal do Learner Lab estava com
   credencial vencida). A assinatura, a publicação de teste e a execução da Step
   Function foram feitas pelo console, porque são as ações que o enunciado pede
   para demonstrar.
8. **Gravação (camada 5)** — o projeto é o console da AWS do João, não um site
   local, então o Playwright não alcança a sessão dele. Gravei pelo próprio Chrome
   dele com capturas reais a cada estado (JPEG 1568×744) + recortes nítidos na
   resolução do monitor (PNG) para os zooms. Nenhuma tela foi recriada: a edição
   só enquadra, aproxima e anima o cursor entre cliques que aconteceram de fato.
9. **Instalação das skills** — `npx skills add remotion-dev/skills` foi bloqueado
   pelo ambiente (não posso alterar as skills do agente). Li a documentação
   `remotion-best-practices` direto do repositório oficial e segui as regras.
10. **Zoom do navegador** — nas páginas do SNS usei zoom de página (CSS zoom
    1,875 sobre os 80% que o João usa no Chrome) para o texto ficar legível;
    nas tabelas do DynamoDB/Step Functions mantive 100% do layout e usei
    recortes nítidos, porque o zoom de página desalinha as tabelas do console.
11. **Áudio** — não existe `video/musica.mp3`, então o vídeo sai sem áudio.
12. **Privacidade** — no Gmail, filtrei a busca por `from:sns.amazonaws.com`
    para a caixa de entrada pessoal do João não aparecer.
