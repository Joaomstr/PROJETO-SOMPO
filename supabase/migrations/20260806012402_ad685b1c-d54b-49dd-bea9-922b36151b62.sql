-- ============ papéis ============
CREATE TYPE public.app_role AS ENUM ('superadmin','admin','gestor','analista','tecnico','condutor');

CREATE TABLE public.perfis_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  nome text NOT NULL DEFAULT 'Usuário',
  email text NOT NULL,
  perfil text NOT NULL DEFAULT 'gestor',
  fazendas_permitidas text[] NOT NULL DEFAULT '{}',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.perfis_usuario TO authenticated;
GRANT ALL ON public.perfis_usuario TO service_role;
ALTER TABLE public.perfis_usuario ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.papeis_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.papeis_usuario TO authenticated;
GRANT ALL ON public.papeis_usuario TO service_role;
ALTER TABLE public.papeis_usuario ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.papeis_usuario WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.papeis_usuario WHERE user_id = _user_id AND role IN ('superadmin','admin'));
$$;

CREATE POLICY "perfis_leitura_autenticados" ON public.perfis_usuario FOR SELECT TO authenticated USING (true);
CREATE POLICY "perfis_proprio_update" ON public.perfis_usuario FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid())) WITH CHECK (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "perfis_admin_insert" ON public.perfis_usuario FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "perfis_admin_delete" ON public.perfis_usuario FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY "papeis_leitura_autenticados" ON public.papeis_usuario FOR SELECT TO authenticated USING (true);

-- ============ configuração de integrações ============
CREATE TABLE public.configuracao_integracoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,
  categoria text NOT NULL DEFAULT 'geral',
  rotulo text NOT NULL DEFAULT '',
  valor jsonb NOT NULL DEFAULT '{}'::jsonb,
  ativo boolean NOT NULL DEFAULT true,
  ultimo_teste_em timestamptz,
  ultimo_teste_status text,
  ultimo_teste_detalhe text,
  ultimo_teste_latencia_ms integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.configuracao_integracoes TO authenticated;
GRANT ALL ON public.configuracao_integracoes TO service_role;
ALTER TABLE public.configuracao_integracoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "config_leitura_autenticados" ON public.configuracao_integracoes FOR SELECT TO authenticated USING (true);

-- ============ políticas de risco ============
CREATE TABLE public.politicas_risco (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE DEFAULT 'global',
  valor jsonb NOT NULL DEFAULT '{}'::jsonb,
  atualizado_por uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.politicas_risco TO authenticated;
GRANT ALL ON public.politicas_risco TO service_role;
ALTER TABLE public.politicas_risco ENABLE ROW LEVEL SECURITY;
CREATE POLICY "politicas_leitura_autenticados" ON public.politicas_risco FOR SELECT TO authenticated USING (true);

-- ============ dispositivos de campo ============
CREATE TABLE public.dispositivos_campo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL UNIQUE,
  equipamento_id text NOT NULL DEFAULT '',
  fazenda_id text NOT NULL DEFAULT '',
  apelido text NOT NULL DEFAULT '',
  firmware text NOT NULL DEFAULT 'v0.1.0',
  modelo_hardware text NOT NULL DEFAULT 'ESP32 + NEO-6M + MPU6050',
  intervalo_reporte_s integer NOT NULL DEFAULT 30,
  token_hash text,
  token_prefixo text,
  ativo boolean NOT NULL DEFAULT true,
  ultimo_contato timestamptz,
  ultima_bateria_v numeric,
  provisionado_em timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.dispositivos_campo TO authenticated;
GRANT ALL ON public.dispositivos_campo TO service_role;
ALTER TABLE public.dispositivos_campo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dispositivos_leitura_autenticados" ON public.dispositivos_campo FOR SELECT TO authenticated USING (true);

-- ============ telemetria ============
CREATE TABLE public.eventos_telemetria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL,
  equipamento_id text NOT NULL DEFAULT '',
  recebido_em timestamptz NOT NULL DEFAULT now(),
  medido_em timestamptz,
  lat double precision,
  lon double precision,
  velocidade_kmh numeric,
  rumo numeric,
  altitude_m numeric,
  satelites integer,
  hdop numeric,
  fix_valido boolean NOT NULL DEFAULT true,
  posicao_fallback boolean NOT NULL DEFAULT false,
  pico_impacto_g numeric,
  bateria_v numeric,
  rssi_wifi integer,
  firmware text,
  score numeric,
  faixa text,
  bruto jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_telemetria_device_tempo ON public.eventos_telemetria (device_id, recebido_em DESC);
GRANT SELECT ON public.eventos_telemetria TO authenticated;
GRANT ALL ON public.eventos_telemetria TO service_role;
ALTER TABLE public.eventos_telemetria ENABLE ROW LEVEL SECURITY;
CREATE POLICY "telemetria_leitura_autenticados" ON public.eventos_telemetria FOR SELECT TO authenticated USING (true);

-- ============ alertas ============
CREATE TABLE public.alertas_campo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL DEFAULT '',
  equipamento_id text NOT NULL DEFAULT '',
  fazenda_id text NOT NULL DEFAULT '',
  severidade text NOT NULL DEFAULT 'atencao',
  titulo text NOT NULL,
  contexto text NOT NULL DEFAULT '',
  recomendacao text NOT NULL DEFAULT '',
  estado text NOT NULL DEFAULT 'novo',
  classificacao text,
  origem text NOT NULL DEFAULT 'real',
  degradado boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_alertas_criado ON public.alertas_campo (criado_em DESC);
GRANT SELECT, UPDATE ON public.alertas_campo TO authenticated;
GRANT ALL ON public.alertas_campo TO service_role;
ALTER TABLE public.alertas_campo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "alertas_leitura_autenticados" ON public.alertas_campo FOR SELECT TO authenticated USING (true);
CREATE POLICY "alertas_update_autenticados" ON public.alertas_campo FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ============ auditoria ============
CREATE TABLE public.auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  em timestamptz NOT NULL DEFAULT now(),
  ator text NOT NULL DEFAULT 'sistema',
  perfil text NOT NULL DEFAULT 'sistema',
  tipo text NOT NULL,
  entidade text NOT NULL DEFAULT '',
  entidade_id text NOT NULL DEFAULT '',
  resumo text NOT NULL DEFAULT '',
  insumos jsonb,
  saidas jsonb,
  origem text NOT NULL DEFAULT 'real',
  dados_sinteticos boolean NOT NULL DEFAULT false,
  chave text NOT NULL UNIQUE
);
CREATE INDEX idx_auditoria_em ON public.auditoria (em DESC);
GRANT SELECT ON public.auditoria TO authenticated;
GRANT ALL ON public.auditoria TO service_role;
ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auditoria_leitura_autenticados" ON public.auditoria FOR SELECT TO authenticated USING (true);

-- ============ updated_at ============
CREATE OR REPLACE FUNCTION public.tocar_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER t_perfis_upd BEFORE UPDATE ON public.perfis_usuario FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();
CREATE TRIGGER t_config_upd BEFORE UPDATE ON public.configuracao_integracoes FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();
CREATE TRIGGER t_politicas_upd BEFORE UPDATE ON public.politicas_risco FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();

-- ============ perfil automático no cadastro ============
CREATE OR REPLACE FUNCTION public.criar_perfil_novo_usuario() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.perfis_usuario (user_id, nome, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email,'@',1)), NEW.email)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.criar_perfil_novo_usuario();

-- ============ sementes de configuração das APIs abertas ============
INSERT INTO public.configuracao_integracoes (chave, categoria, rotulo, valor) VALUES
 ('open_meteo','apis_abertas','Open-Meteo (clima)', '{"url":"https://api.open-meteo.com/v1/forecast","ttlMin":15,"timeoutMs":7000}'),
 ('nominatim','apis_abertas','Nominatim (geocodificação reversa)', '{"url":"https://nominatim.openstreetmap.org/reverse","ttlMin":1440,"timeoutMs":8000}'),
 ('overpass','apis_abertas','Overpass API (corpos d''água)', '{"url":"https://overpass-api.de/api/interpreter","ttlMin":720,"timeoutMs":20000}'),
 ('osrm','apis_abertas','OSRM (rotas alternativas)', '{"url":"https://router.project-osrm.org","ttlMin":60,"timeoutMs":10000}'),
 ('osm_tiles','apis_abertas','OpenStreetMap Tiles', '{"url":"https://tile.openstreetmap.org/{z}/{x}/{y}.png","atribuicao":"© OpenStreetMap contributors"}'),
 ('ia','ia','Provedor de IA', '{"provedor":"lovable","modelo":"google/gemini-3.5-flash","temperatura":0.2,"maxTokens":1200,"limiteDiaBRL":20}'),
 ('traccar','hardware','Servidor Traccar', '{"url":"","portaOsmAnd":5055,"usuario":"","ativo":false}'),
 ('hardware','hardware','Parâmetros do hardware embarcado', '{"intervaloReporteS":30,"limiarImpactoG":3.5,"tensaoMinimaV":3.4,"minutosOffline":15}');

INSERT INTO public.politicas_risco (chave, valor) VALUES
 ('global','{"limiarModerado":35,"limiarAlto":60,"limiarCritico":80,"distanciaAguaCriticaM":60,"precipitacaoAlertaMm":12,"impactoAlertaG":3.5,"minutosOffline":15,"agruparAlertas":true,"silenciarDegradado":false}');