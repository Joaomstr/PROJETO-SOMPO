-- ============ chave do Google Maps Platform (Photorealistic 3D Tiles) ============
--
-- POR QUE UMA LINHA DE CONFIGURAÇÃO E NÃO UMA VARIÁVEL DE AMBIENTE
-- A tela /configuracoes já renderiza qualquer linha desta tabela com categoria
-- 'apis_abertas', com campo, botão Salvar e botão Testar. Pondo a chave aqui,
-- quem opera o portal cola a chave na tela — sem tocar em painel da Vercel,
-- sem redeploy, e do mesmo jeito que já faz com a chave de IA.
--
-- ESTA CHAVE É PÚBLICA POR DESENHO, E ISSO NÃO É DESCUIDO
-- Chave de Maps é usada pelo NAVEGADOR para pedir os tiles, então ela
-- necessariamente viaja no bundle — é assim em qualquer site que use Google
-- Maps. Quem a protege não é o sigilo: é a RESTRIÇÃO POR REFERENCIADOR HTTP,
-- configurada no Google Cloud (Credenciais → a chave → Restrições de aplicativo
-- → Referenciadores HTTP → `https://projeto-sompo.vercel.app/*`). Sem essa
-- restrição, qualquer um copia a chave do bundle e gasta a cota de vocês.
--
-- Por isso, e ao contrário da chave de IA, ela NÃO fica atrás de `ve_tudo`: a
-- política abaixo a libera para leitura autenticada, como já acontece com
-- 'osm_tiles' e 'osrm'. Uma chave que o navegador precisa ler não pode morar
-- num lugar que só o superadmin enxerga.
--
-- O QUE ELA HABILITA
-- Photorealistic 3D Tiles: a malha fotogramétrica do Google, a mesma do Google
-- Earth, transmitida ao vivo. É o pano de fundo do gêmeo urbano, onde o ping do
-- rastreador aparece andando pela rua real.
--
-- CUSTO, MEDIDO NA DOCUMENTAÇÃO DO GOOGLE (setembro de 2026)
-- É um SKU Enterprise com 1.000 eventos gratuitos por mês. O evento é a
-- requisição do root tile, e ela vale até TRÊS HORAS de navegação. Abrir a tela
-- 33 vezes por dia, todo dia, ainda cabe na cota. O crédito universal de US$ 200
-- acabou em março de 2025 — não conte com ele. Cartão é exigido mesmo dentro
-- da cota gratuita.
--
-- Idempotente: seguro rodar novamente. Não sobrescreve chave já preenchida.

INSERT INTO public.configuracao_integracoes (chave, categoria, rotulo, valor, ativo)
VALUES (
  'google_maps_3d',
  'apis_abertas',
  'Google Maps — Photorealistic 3D Tiles',
  '{"chaveApi":"","observacao":"Restrinja a chave por referenciador HTTP no Google Cloud antes de usar em produção."}'::jsonb,
  false
)
ON CONFLICT (chave) DO NOTHING;

-- Leitura autenticada, como as demais chaves que o navegador precisa ler.
-- A política existente é recriada com a chave nova na lista.
DROP POLICY IF EXISTS "config_leitura_autenticados" ON public.configuracao_integracoes;
CREATE POLICY "config_leitura_autenticados"
  ON public.configuracao_integracoes FOR SELECT TO authenticated
  USING (public.ve_tudo(auth.uid()) OR chave IN ('osm_tiles', 'osrm', 'google_maps_3d'));
