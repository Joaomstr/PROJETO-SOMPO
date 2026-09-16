-- ============================================================================
-- Anália Franco em modo MAQUETE: desliga o relevo LiDAR
-- ============================================================================
--
-- POR QUE DESLIGAR
-- A maquete desenha o prédio como VOLUME EXTRUDADO do contorno do OSM. O relevo
-- LiDAR (MDS) já traz os mesmos prédios dentro do próprio terreno. Com os dois
-- ligados, cada edifício aparece duas vezes, um dentro do outro — e o terreno,
-- que na maquete deve ser um chão liso, vira um paredão.
--
-- Não é desperdício: a grade continua gravada e inativa. Para voltar a ela,
-- basta reativar a linha e desligar o recorte urbano da unidade.
--
-- DEPOIS DE RODAR ISTO
-- A unidade precisa estar com cenário 'urbano' (migração 20260916120000) para o
-- gêmeo buscar as ruas e os prédios do OpenStreetMap. O comando abaixo garante
-- isso também, para não depender de você lembrar de trocar na tela.
--
-- Idempotente.
-- ============================================================================

DO $$
DECLARE
  v_fazenda text;
  v_nome    text;
  v_grades  integer;
BEGIN
  SELECT id::text, nome INTO v_fazenda, v_nome
  FROM public.fazendas
  WHERE nome ILIKE '%nalia Franco%'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Nenhuma unidade com "Anália Franco" no nome.';
  END IF;

  UPDATE public.grades_terreno SET ativo = false
  WHERE fazenda_id = v_fazenda AND ativo;
  GET DIAGNOSTICS v_grades = ROW_COUNT;

  UPDATE public.fazendas SET cenario = 'urbano' WHERE id::text = v_fazenda;

  RAISE NOTICE 'Maquete ligada em "%": % grade(s) de relevo desativada(s), cenário = urbano.',
    v_nome, v_grades;
END $$;
