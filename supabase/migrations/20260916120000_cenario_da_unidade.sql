-- ============ cenário da unidade: rural ou urbano ============
--
-- POR QUE ISTO EXISTE
-- O gêmeo 3D busca edificações e vias reais do OpenStreetMap (Overpass) para
-- montar quarteirão de rua. Sem esta coluna, essa busca teria de sair para
-- TODA unidade selecionada — e a esmagadora maioria delas é fazenda no meio do
-- mato, onde a resposta é sempre "não há nada mapeado aqui".
--
-- Não é economia de milissegundo: a Overpass é um serviço público e
-- compartilhado, que responde 429 quando alguém pesa demais. Consultá-la para
-- uma fazenda em Autazes/AM é gastar a cota de todo mundo para receber vazio.
-- O primeiro teste desta frente em produção morreu exatamente num 429.
--
-- 'rural' é o padrão porque é o que o produto é: seguro de maquinário agrícola.
-- 'urbano' é a exceção declarada — pátio, bairro, teste de rua na cidade.
--
-- Idempotente: seguro rodar novamente.

ALTER TABLE public.fazendas
  ADD COLUMN IF NOT EXISTS cenario text NOT NULL DEFAULT 'rural';

COMMENT ON COLUMN public.fazendas.cenario IS
  'rural | urbano. Só unidade "urbano" dispara a busca de edificações e vias na Overpass para o gêmeo 3D. Padrão rural: o produto é maquinário agrícola, e consultar a Overpass para uma fazenda no meio do mato gasta a cota do serviço público para receber vazio.';

-- A restrição é deliberadamente frouxa (não é enum): um cenário novo amanhã —
-- "industrial", "porto" — entra sem migração de tipo, e o código que não o
-- conhecer cai no comportamento de 'rural', que é o seguro.
ALTER TABLE public.fazendas
  DROP CONSTRAINT IF EXISTS fazendas_cenario_valido;
ALTER TABLE public.fazendas
  ADD CONSTRAINT fazendas_cenario_valido CHECK (cenario <> '');
