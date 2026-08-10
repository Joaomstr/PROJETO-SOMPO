-- ============ geofences reais (Overpass / manuais) ============
-- Complementa os polígonos sintéticos de seed.ts: em modo real/híbrido, a
-- ingestão física consulta esta tabela (nunca a semente estática) para
-- calcular distância de água. Populada pelo superadmin a partir da Overpass
-- API na tela /fazendas, ou manualmente.
CREATE TABLE public.geofences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id text NOT NULL,
  nome text NOT NULL DEFAULT 'Área sem nome',
  tipo text NOT NULL DEFAULT 'corpo_agua',
  pontos jsonb NOT NULL DEFAULT '[]'::jsonb,
  fonte text NOT NULL DEFAULT 'manual',
  ativo boolean NOT NULL DEFAULT true,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_geofences_fazenda ON public.geofences (fazenda_id) WHERE ativo;
GRANT SELECT ON public.geofences TO authenticated;
GRANT ALL ON public.geofences TO service_role;
ALTER TABLE public.geofences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "geofences_leitura_autenticados" ON public.geofences FOR SELECT TO authenticated USING (true);

CREATE TRIGGER t_geofences_upd BEFORE UPDATE ON public.geofences
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();
