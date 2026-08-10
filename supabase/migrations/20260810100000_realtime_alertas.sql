-- ============ Realtime em alertas_campo ============
-- Habilita o Supabase Realtime na tabela de alertas reais (gerados pela
-- ingestão física em /api/public/telemetria), para que o app notifique em
-- tempo real quem estiver logado — sem precisar de fila/canal externo.
-- Idempotente: seguro rodar de novo caso a publicação já inclua a tabela.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'alertas_campo'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.alertas_campo;
  END IF;
END $$;
