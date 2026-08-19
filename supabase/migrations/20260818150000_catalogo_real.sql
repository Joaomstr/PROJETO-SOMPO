-- ============ Catálogo real: clientes, fazendas e equipamentos ============
-- Até aqui o catálogo (clientes, fazendas, equipamentos) vivia mockado no
-- bundle do navegador (src/dominio/seed.ts) — o portal exibia uma frota que
-- não existia. Estas tabelas movem o catálogo para o banco: o superadmin
-- cadastra a operação real em /fazendas e /equipamentos, e todas as telas
-- passam a ler daqui. Sem semente de demonstração: banco novo começa vazio.
--
-- Escrita sempre via serverFn com papel admin verificado (service_role);
-- usuários autenticados só leem. Idempotente: seguro rodar novamente.

CREATE TABLE IF NOT EXISTS public.clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  apolice text NOT NULL DEFAULT '',
  segmento text NOT NULL DEFAULT '',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "clientes_leitura_autenticados" ON public.clientes;
CREATE POLICY "clientes_leitura_autenticados" ON public.clientes
  FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.fazendas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  nome text NOT NULL,
  municipio text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  lat double precision NOT NULL,
  lon double precision NOT NULL,
  area_ha numeric NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fazendas_cliente ON public.fazendas (cliente_id) WHERE ativo;
GRANT SELECT ON public.fazendas TO authenticated;
GRANT ALL ON public.fazendas TO service_role;
ALTER TABLE public.fazendas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "fazendas_leitura_autenticados" ON public.fazendas;
CREATE POLICY "fazendas_leitura_autenticados" ON public.fazendas
  FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.equipamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  tipo text NOT NULL DEFAULT 'trator',
  modelo text NOT NULL DEFAULT '',
  ano integer,
  condutor text NOT NULL DEFAULT '',
  valor_segurado_brl numeric NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_equipamentos_fazenda ON public.equipamentos (fazenda_id) WHERE ativo;
GRANT SELECT ON public.equipamentos TO authenticated;
GRANT ALL ON public.equipamentos TO service_role;
ALTER TABLE public.equipamentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "equipamentos_leitura_autenticados" ON public.equipamentos;
CREATE POLICY "equipamentos_leitura_autenticados" ON public.equipamentos
  FOR SELECT TO authenticated USING (true);

-- ============ Check-ins do condutor ============
-- O condutor confirma na tela que executou a recomendação (parar, afastar-se
-- da margem…). Antes ficava só no localStorage — agora é registro real.
CREATE TABLE IF NOT EXISTS public.checkins_condutor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  em timestamptz NOT NULL DEFAULT now(),
  equipamento_id text NOT NULL DEFAULT '',
  condutor text NOT NULL DEFAULT '',
  acao text NOT NULL,
  observacao text NOT NULL DEFAULT '',
  user_id uuid
);
CREATE INDEX IF NOT EXISTS idx_checkins_em ON public.checkins_condutor (em DESC);
GRANT SELECT, INSERT ON public.checkins_condutor TO authenticated;
GRANT ALL ON public.checkins_condutor TO service_role;
ALTER TABLE public.checkins_condutor ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "checkins_leitura_autenticados" ON public.checkins_condutor;
CREATE POLICY "checkins_leitura_autenticados" ON public.checkins_condutor
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "checkins_insert_autenticados" ON public.checkins_condutor;
CREATE POLICY "checkins_insert_autenticados" ON public.checkins_condutor
  FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

-- updated_at automático nas tabelas de catálogo
DROP TRIGGER IF EXISTS t_clientes_upd ON public.clientes;
CREATE TRIGGER t_clientes_upd BEFORE UPDATE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();
DROP TRIGGER IF EXISTS t_fazendas_upd ON public.fazendas;
CREATE TRIGGER t_fazendas_upd BEFORE UPDATE ON public.fazendas
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();
DROP TRIGGER IF EXISTS t_equipamentos_upd ON public.equipamentos;
CREATE TRIGGER t_equipamentos_upd BEFORE UPDATE ON public.equipamentos
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();

-- ============ Realtime em eventos_telemetria ============
-- O painel acompanha a frota ao vivo: cada pacote ingerido notifica os
-- navegadores conectados, sem polling. Idempotente.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'eventos_telemetria'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.eventos_telemetria;
  END IF;
END $$;

-- ============ IA sem o gateway da Lovable ============
-- O projeto deixou de depender da Lovable. Quem estava no gateway gerenciado
-- passa para o provedor Anthropic (a chave é colada em /configuracoes; sem
-- chave o sistema cai para a lógica determinística, nunca quebra).
UPDATE public.configuracao_integracoes
SET valor = valor || '{"provedor":"anthropic","modelo":"claude-sonnet-4-5"}'::jsonb
WHERE chave = 'ia' AND valor->>'provedor' = 'lovable';
