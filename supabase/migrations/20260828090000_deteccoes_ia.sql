-- ============ Detecções da IA persistidas por fazenda ============
-- A análise de visão (construções/água/mata sobre a imagem de satélite) era
-- refeita a cada abertura do gêmeo — custo e espera repetidos para uma
-- fazenda que não mudou. As detecções agora ficam na própria linha da grade:
-- a IA roda uma vez por fazenda; reabrir aplica o resultado salvo, de graça.
ALTER TABLE public.grades_terreno
  ADD COLUMN IF NOT EXISTS deteccoes_ia jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS modelo_ia text NOT NULL DEFAULT '';
