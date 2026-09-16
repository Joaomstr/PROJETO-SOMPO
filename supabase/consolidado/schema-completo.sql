-- ============================================================
--  AGRO RISCO · SCHEMA COMPLETO (projeto Supabase novo)
--  Gerado a partir de supabase/migrations/, na ordem correta.
--  Cole inteiro no SQL Editor do Supabase e execute uma vez.
--  Idempotente onde a sintaxe permite; rodar duas vezes acusa
--  objeto duplicado nas primeiras secoes, o que e esperado.
-- ============================================================


-- >>>>>>>>>>>>>>>>>>>> 20260806012402_ad685b1c-d54b-49dd-bea9-922b36151b62.sql <<<<<<<<<<<<<<<<<<<<

-- ============ papéis ============
CREATE TYPE public.app_role AS ENUM ('superadmin','admin','gestor','analista','tecnico','condutor');

CREATE TABLE public.perfis_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  nome text NOT NULL DEFAULT 'Usuário',
  email text NOT NULL,
  perfil text NOT NULL DEFAULT 'gestor',
  fazendas_permitidas text[] NOT NULL DEFAULT '{}',
  -- Usuário pertencente a um cliente segurado (migração 20260827100000).
  cliente_id uuid,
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
 ('google_maps_3d','apis_abertas','Google Maps — Photorealistic 3D Tiles', '{"chaveApi":"","observacao":"Restrinja a chave por referenciador HTTP no Google Cloud antes de usar em produção."}'),
 ('ia','ia','Provedor de IA', '{"provedor":"anthropic","modelo":"claude-sonnet-4-5","temperatura":0.2,"maxTokens":1200,"limiteDiaBRL":20}'),
 ('traccar','hardware','Servidor Traccar', '{"url":"","portaOsmAnd":5055,"usuario":"","ativo":false}'),
 ('hardware','hardware','Parâmetros do hardware embarcado', '{"intervaloReporteS":30,"limiarImpactoG":3.5,"tensaoMinimaV":3.4,"minutosOffline":15}');

INSERT INTO public.politicas_risco (chave, valor) VALUES
 ('global','{"limiarModerado":35,"limiarAlto":60,"limiarCritico":80,"distanciaAguaCriticaM":60,"precipitacaoAlertaMm":12,"impactoAlertaG":3.5,"minutosOffline":15,"agruparAlertas":true,"silenciarDegradado":false}');

-- >>>>>>>>>>>>>>>>>>>> 20260810090000_geofences_reais.sql <<<<<<<<<<<<<<<<<<<<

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


-- >>>>>>>>>>>>>>>>>>>> 20260810090100_superadmin_seed.sql <<<<<<<<<<<<<<<<<<<<

-- ============ usuário único de superadministração ============
-- Cria (de forma idempotente) o único login real da plataforma. Não existe
-- tela de cadastro público: os demais perfis (gestor, analista, técnico,
-- condutor) são lentes de visualização escolhidas pelo superadmin dentro do
-- app (ver seletor "Visualizar como" no cabeçalho), não contas separadas.
--
-- Credenciais:
--   e-mail: superadmin@farmguardian.ai
--   senha : EDITE `v_senha` ABAIXO ANTES DE APLICAR. O placeholder é
--           recusado de propósito — o repositório é público e nenhuma senha
--           real pode ficar em arquivo versionado. Num projeto que já tem o
--           usuário, troque a senha em Authentication → Users.
--
-- Caso o `INSERT` em auth.users abaixo não seja aceito pela versão do
-- GoTrue do seu projeto (schema interno pode variar), crie o usuário
-- manualmente em Supabase → Authentication → Users com o mesmo e-mail e
-- rode apenas o bloco final ("papel de superadmin"), que é 100% suportado
-- em qualquer versão porque só toca tabelas do schema public.
DO $$
DECLARE
  v_user_id uuid;
  v_email text := 'superadmin@farmguardian.ai';
  v_senha text := 'TROQUE-ESTA-SENHA-ANTES-DE-APLICAR';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
    IF v_senha = 'TROQUE-ESTA-SENHA-ANTES-DE-APLICAR' THEN
      RAISE NOTICE 'Superadmin NAO criado: defina v_senha nesta migracao, ou crie o usuario em Authentication -> Users e rode este bloco de novo para receber o papel.';
      RETURN;
    END IF;
    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      is_super_admin, is_sso_user,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated',
      v_email, extensions.crypt(v_senha, extensions.gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('nome', 'Superadministrador'),
      false, false,
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_user_id::text,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email),
      'email', now(), now(), now()
    );
  ELSE
    SELECT id INTO v_user_id FROM auth.users WHERE email = v_email;
  END IF;

  -- perfil (a trigger on_auth_user_created já teria criado ao inserir em
  -- auth.users; garantimos aqui também para o caminho de fallback manual).
  INSERT INTO public.perfis_usuario (user_id, nome, email, perfil, fazendas_permitidas, ativo)
  VALUES (v_user_id, 'Superadministrador', v_email, 'admin', '{}', true)
  ON CONFLICT (user_id) DO UPDATE SET ativo = true;

  -- papel de superadmin: única parte estritamente necessária caso o usuário
  -- já exista (criado manualmente pelo painel do Supabase, por exemplo).
  INSERT INTO public.papeis_usuario (user_id, role)
  VALUES (v_user_id, 'superadmin')
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;


-- >>>>>>>>>>>>>>>>>>>> 20260810100000_realtime_alertas.sql <<<<<<<<<<<<<<<<<<<<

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


-- >>>>>>>>>>>>>>>>>>>> 20260814093000_telemetria_sam001.sql <<<<<<<<<<<<<<<<<<<<

-- ============ Telemetria do rastreador SAM-001 ============
-- A tabela `eventos_telemetria` nasceu para o pacote OsmAnd/Traccar (posição,
-- velocidade, impacto). O SAM-001 mede muito mais: temperatura de motor,
-- pressão hidráulica, inclinação, vibração, ambiente e o barramento CAN da ECU.
--
-- Todas as colunas são anuláveis: um rastreador sem CAN, ou com o GPS ainda sem
-- fix, continua entregando pacote válido — o que falta fica NULL e a avaliação
-- sai marcada como degradada, nunca preenchida com zero (0 bar de pressão é uma
-- emergência real, não "sem dado").
--
-- Idempotente: seguro rodar novamente.

ALTER TABLE public.eventos_telemetria
  -- Sensores embarcados (J1, J2, J3, J5)
  ADD COLUMN IF NOT EXISTS temperatura_motor_c     numeric,
  ADD COLUMN IF NOT EXISTS temperatura_ambiente_c  numeric,
  ADD COLUMN IF NOT EXISTS umidade_ar_pct          numeric,
  ADD COLUMN IF NOT EXISTS pressao_bar             numeric,
  ADD COLUMN IF NOT EXISTS vibracao_g              numeric,
  ADD COLUMN IF NOT EXISTS inclinacao_graus        numeric,
  -- Barramento CAN (SN65HVD230)
  ADD COLUMN IF NOT EXISTS rpm_motor               integer,
  ADD COLUMN IF NOT EXISTS carga_motor_pct         numeric,
  ADD COLUMN IF NOT EXISTS nivel_combustivel_pct   numeric,
  ADD COLUMN IF NOT EXISTS horas_motor             numeric,
  ADD COLUMN IF NOT EXISTS codigo_falha_can        text,
  -- Decomposição do score do servidor + score calculado a bordo (conferência)
  ADD COLUMN IF NOT EXISTS score_ambiental         numeric,
  ADD COLUMN IF NOT EXISTS score_mecanico          numeric,
  ADD COLUMN IF NOT EXISTS score_dispositivo       numeric,
  ADD COLUMN IF NOT EXISTS classificacao_dispositivo text;

COMMENT ON COLUMN public.eventos_telemetria.vibracao_g IS
  'Magnitude horizontal do acelerômetro em g. O firmware mede em m/s²; a conversão acontece na ingestão.';
COMMENT ON COLUMN public.eventos_telemetria.score_dispositivo IS
  'Score calculado a bordo pelo firmware. Guardado para conferência — o score oficial é o do servidor, que enxerga clima e geofences.';
COMMENT ON COLUMN public.eventos_telemetria.codigo_falha_can IS
  'DTC lido da ECU. Afirmação do fabricante, não estimativa nossa: gera alerta direto, não entra no score.';

-- Índice para as telas de diagnóstico mecânico (últimos pacotes por equipamento).
CREATE INDEX IF NOT EXISTS idx_telemetria_equipamento_tempo
  ON public.eventos_telemetria (equipamento_id, recebido_em DESC);

-- ============ capacidades declaradas do dispositivo ============
-- Permite a tela distinguir "o trator não tem CAN" de "a CAN parou de responder".
ALTER TABLE public.dispositivos_campo
  ADD COLUMN IF NOT EXISTS tem_gps      boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tem_can      boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tem_mecanica boolean NOT NULL DEFAULT true;

-- ============ alertas: origem do risco ============
-- Distingue no centro de alertas o que é risco de terreno/água do que é falha
-- da máquina — são filas de tratamento diferentes (campo x manutenção).
ALTER TABLE public.alertas_campo
  ADD COLUMN IF NOT EXISTS eixo             text NOT NULL DEFAULT 'ambiental',
  ADD COLUMN IF NOT EXISTS codigo_falha_can text;

COMMENT ON COLUMN public.alertas_campo.eixo IS
  'ambiental | mecanico | can — qual eixo de risco originou o alerta.';


-- >>>>>>>>>>>>>>>>>>>> 20260814210000_telemetria_rev_j.sql <<<<<<<<<<<<<<<<<<<<

-- ============ Telemetria no formato nativo da SAM-001 REV J ============
-- O firmware REV J (validado, ERC/DRC 0 erros) envia um JSON aninhado próprio.
-- A adaptação ficou no servidor, não no firmware: mexer num pacote recém-validado
-- para acomodar o backend seria trocar risco de software por risco de hardware.
--
-- Esta migração cria as colunas que o formato REV J traz e a plataforma ainda não
-- guardava. Todas anuláveis: sensor que falhou não vira zero, vira NULL.

ALTER TABLE public.eventos_telemetria
  -- Identidade e saúde do próprio rastreador
  ADD COLUMN IF NOT EXISTS uptime_ms          bigint,
  ADD COLUMN IF NOT EXISTS perfil             text,
  ADD COLUMN IF NOT EXISTS alerta_dispositivo boolean,
  ADD COLUMN IF NOT EXISTS ds18b20_ok         boolean,
  ADD COLUMN IF NOT EXISTS dht22_ok           boolean,
  ADD COLUMN IF NOT EXISTS mpu6050_ok         boolean,
  -- Eixos crus do acelerômetro (a plataforma já recebia só o derivado)
  ADD COLUMN IF NOT EXISTS accel_x_g          numeric,
  ADD COLUMN IF NOT EXISTS accel_y_g          numeric,
  ADD COLUMN IF NOT EXISTS accel_z_g          numeric,
  -- Pressão como o REV J entrega: elétrica, sem unidade de engenharia
  ADD COLUMN IF NOT EXISTS pressao_adc        integer,
  ADD COLUMN IF NOT EXISTS pressao_gpio_v     numeric,
  ADD COLUMN IF NOT EXISTS pressao_entrada_v  numeric,
  ADD COLUMN IF NOT EXISTS pressao_unidade    text;

COMMENT ON COLUMN public.eventos_telemetria.perfil IS
  'physical | wokwi. Vindo como wokwi, o pacote é de simulação de bancada: a avaliação sai marcada como simulada e o alerta não entra na fila de campo.';
COMMENT ON COLUMN public.eventos_telemetria.alerta_dispositivo IS
  'Alerta que o próprio firmware acionou (buzzer/LED), pelos limiares locais do config.h. Independente do score do servidor — guardado para comparar os dois julgamentos.';
COMMENT ON COLUMN public.eventos_telemetria.pressao_entrada_v IS
  'Tensão estimada na entrada do sensor, já desfeito o divisor 2:1 da PCB. Sem unidade de engenharia até o sensor ser escolhido e calibrado.';
COMMENT ON COLUMN public.eventos_telemetria.ds18b20_ok IS
  'Saúde reportada pelo firmware. Sensor com falha não envia o valor: a feature correspondente usa o neutro documentado, nunca zero.';

-- ============ calibração de pressão por dispositivo ============
-- O REV J entrega tensão, não bar, e declara REQUIRES_SENSOR_CALIBRATION. Em vez de
-- inventar uma conversão, guardamos a curva do sensor por dispositivo: enquanto ela
-- for NULL, a pressão simplesmente não entra no score (valor neutro).
-- Assim, escolher o sensor depois é preencher quatro números — sem tocar no firmware.
ALTER TABLE public.dispositivos_campo
  ADD COLUMN IF NOT EXISTS pressao_v_min   numeric,
  ADD COLUMN IF NOT EXISTS pressao_v_max   numeric,
  ADD COLUMN IF NOT EXISTS pressao_bar_min numeric,
  ADD COLUMN IF NOT EXISTS pressao_bar_max numeric;

COMMENT ON COLUMN public.dispositivos_campo.pressao_v_min IS
  'Tensão de fundo de escala inferior do sensor instalado (ex.: 0,5 V num sensor 0,5–4,5 V). NULL = sem calibração, pressão fora do score.';

-- ============ alertas de bancada ============
-- Pacote de perfil "wokwi" gera alerta com origem 'simulado'. A tela de campo filtra
-- por origem = 'real', então teste de bancada nunca polui a fila de quem está no trator.
COMMENT ON COLUMN public.alertas_campo.origem IS
  'real | simulado | degradado. Pacotes do perfil wokwi entram como simulado.';

-- Consulta recorrente das telas de diagnóstico: últimos pacotes físicos de um device.
CREATE INDEX IF NOT EXISTS idx_telemetria_device_perfil
  ON public.eventos_telemetria (device_id, perfil, recebido_em DESC);



-- >>>>>>>>>>>>>>>>>>>> 20260818150000_catalogo_real.sql <<<<<<<<<<<<<<<<<<<<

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
  -- Cadastro ERP (migração 20260827100000): PF/PJ, contato, documento e
  -- o usuário de acesso do cliente (auth.users), quando criado.
  tipo text NOT NULL DEFAULT 'pj',
  sobrenome text NOT NULL DEFAULT '',
  telefone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  cpf text NOT NULL DEFAULT '',
  cnpj text NOT NULL DEFAULT '',
  usuario_acesso uuid,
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
  -- ZIP do CAR que gerou o gêmeo (migração 20260827100000) — documento de origem.
  car_zip_b64 text NOT NULL DEFAULT '',
  car_arquivo_nome text NOT NULL DEFAULT '',
  lon double precision NOT NULL,
  area_ha numeric NOT NULL DEFAULT 0,
  -- rural | urbano (migração 20260916120000). Só unidade "urbano" dispara a
  -- busca de edificações e vias na Overpass para o gêmeo 3D.
  cenario text NOT NULL DEFAULT 'rural',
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
  -- N condutores com contato (migração 20260827100000); o texto acima fica por compatibilidade.
  condutores jsonb NOT NULL DEFAULT '[]'::jsonb,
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


-- >>>>>>>>>>>>>>>>>>>> 20260826120000_grades_terreno.sql <<<<<<<<<<<<<<<<<<<<

-- ============ Grades de terreno real (MDE) por fazenda ============
-- O simulador 3D (/campo-3d) nasceu com um relevo procedural: o MESMO campo
-- de 800 m, com o mesmo lago e a mesma encosta, para qualquer fazenda. Esta
-- tabela é o que transforma aquilo em gêmeo digital: o operador sobe um MDE
-- (GeoTIFF de elevação) da unidade e a grade real fica guardada, associada à
-- fazenda, para não se perder a cada sessão.
--
-- POR QUE A GRADE REAMOSTRADA E NÃO O ARQUIVO ORIGINAL
-- O simulador só consome a grade de 256×256 — é ela que vira heightfield de
-- física e malha de render. O GeoTIFF original de uma folha TOPODATA tem
-- dezenas de MB, e este projeto não tem bucket de Storage configurado (isso é
-- infraestrutura que só o dono da conta cria). Guardar o arquivo em coluna
-- seria empurrar dezenas de MB por uma linha de tabela para depois jogar 99%
-- fora na reamostragem.
--
-- A grade vai quantizada em decímetros (int16) e codificada em base64:
--   256×256 float32 = 256 KB  →  base64 350 KB
--   256×256 int16   = 128 KB  →  base64 171 KB
-- O passo de 0,1 m é uma ordem de grandeza melhor que o erro vertical de
-- qualquer MDE aberto (SRTM/Copernicus ficam na casa dos metros), então a
-- quantização não joga fora precisão que o dado algum dia teve.
--
-- Idempotente: seguro rodar novamente.

CREATE TABLE IF NOT EXISTS public.grades_terreno (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id text NOT NULL,
  rotulo text NOT NULL DEFAULT '',
  fonte text NOT NULL DEFAULT 'mde',
  -- Metros de lado do campo quadrado (do recorte do MDE, ou da área cadastrada).
  lado_m double precision NOT NULL,
  -- Amostras por lado. Hoje 256; guardado para a grade sobreviver a mudanças de RES.
  res integer NOT NULL DEFAULT 256,
  -- Metros por unidade inteira em `alturas_b64`.
  passo_quantizacao_m double precision NOT NULL DEFAULT 0.1,
  -- Cota média do recorte (m). A grade é centrada nela; isto guarda a referência real.
  cota_media_m double precision NOT NULL DEFAULT 0,
  amplitude_m double precision NOT NULL DEFAULT 0,
  -- int16 little-endian, linha-maior (índice = iz*res + ix), em base64.
  alturas_b64 text NOT NULL,
  -- Deteccoes da analise de visao (migracao 20260828090000) — a IA roda uma vez.
  deteccoes_ia jsonb NOT NULL DEFAULT '[]'::jsonb,
  modelo_ia text NOT NULL DEFAULT '',
  -- Procedência, para a tela poder dizer de onde veio o relevo.
  arquivo_nome text NOT NULL DEFAULT '',
  arquivo_bytes bigint NOT NULL DEFAULT 0,
  crs text NOT NULL DEFAULT '',
  -- true = o arquivo não trazia georreferência e o lado saiu da área cadastrada.
  lado_estimado boolean NOT NULL DEFAULT false,
  ativo boolean NOT NULL DEFAULT true,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grades_terreno_fazenda
  ON public.grades_terreno (fazenda_id, created_at DESC) WHERE ativo;

GRANT SELECT ON public.grades_terreno TO authenticated;
GRANT ALL ON public.grades_terreno TO service_role;
ALTER TABLE public.grades_terreno ENABLE ROW LEVEL SECURITY;
-- Leitura para qualquer autenticado; escrita só por serverFn com papel admin
-- verificado (service_role), como no resto do projeto.
DROP POLICY IF EXISTS "grades_terreno_leitura_autenticados" ON public.grades_terreno;
CREATE POLICY "grades_terreno_leitura_autenticados" ON public.grades_terreno
  FOR SELECT TO authenticated USING (true);

DROP TRIGGER IF EXISTS t_grades_terreno_upd ON public.grades_terreno;
CREATE TRIGGER t_grades_terreno_upd BEFORE UPDATE ON public.grades_terreno
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();

COMMENT ON TABLE public.grades_terreno IS
  'Relevo real (MDE) por fazenda, reamostrado para a grade que o simulador 3D usa. Sem esta linha, /campo-3d cai no relevo procedural — nunca quebra por falta de dado real.';

-- >>>>>>>>>>>>>>>>>>>> 20260915150000_iam_escopo_por_cliente.sql <<<<<<<<<<<<<<<<<<<<
-- (no fim de propósito: as funções em SQL só validam quando as tabelas que
-- consultam já existem, e as políticas só valem depois das funções)

-- ============ IAM simples: escopo de leitura por usuário ============
-- Quem enxerga o quê — a MESMA regra da interface, agora imposta pelo banco.
-- O navegador lê estas tabelas direto, com o JWT do usuário; sem RLS por
-- escopo, filtrar na tela é só cortesia: qualquer autenticado enxergava a
-- carteira inteira pela API.
--
--   superadmin, admin, analista → tudo;
--   usuário de cliente (perfis_usuario.cliente_id) → todas as fazendas do
--     cliente, inclusive as cadastradas DEPOIS de o usuário existir;
--   técnico → só a lista explícita fazendas_permitidas;
--   nenhum dos três → nada. Lista vazia NÃO é "tudo".
--
-- Escrita continua só por serverFn com service_role, como antes.
-- Idempotente: seguro rodar novamente.

CREATE OR REPLACE FUNCTION public.ve_tudo(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.papeis_usuario
    WHERE user_id = _user_id AND role IN ('superadmin','admin','analista')
  );
$$;

CREATE OR REPLACE FUNCTION public.pode_ver_fazenda(_user_id uuid, _fazenda_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.ve_tudo(_user_id) OR EXISTS (
    SELECT 1 FROM public.perfis_usuario p
    WHERE p.user_id = _user_id AND p.ativo AND (
      _fazenda_id = ANY (p.fazendas_permitidas)
      OR (p.cliente_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.fazendas f
        WHERE f.id::text = _fazenda_id AND f.cliente_id = p.cliente_id))
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.pode_ver_cliente(_user_id uuid, _cliente_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.ve_tudo(_user_id) OR EXISTS (
    SELECT 1 FROM public.perfis_usuario p
    WHERE p.user_id = _user_id AND p.ativo AND (
      p.cliente_id = _cliente_id
      OR EXISTS (
        SELECT 1 FROM public.fazendas f
        WHERE f.cliente_id = _cliente_id AND f.id::text = ANY (p.fazendas_permitidas))
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.pode_ver_equipamento(_user_id uuid, _equipamento_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.ve_tudo(_user_id) OR EXISTS (
    SELECT 1 FROM public.equipamentos e
    WHERE e.id::text = _equipamento_id
      AND public.pode_ver_fazenda(_user_id, e.fazenda_id::text)
  );
$$;

CREATE OR REPLACE FUNCTION public.pode_ver_dispositivo(_user_id uuid, _device_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.ve_tudo(_user_id) OR EXISTS (
    SELECT 1 FROM public.dispositivos_campo d
    WHERE d.device_id = _device_id AND (
      (d.fazenda_id <> '' AND public.pode_ver_fazenda(_user_id, d.fazenda_id))
      OR (d.equipamento_id <> '' AND public.pode_ver_equipamento(_user_id, d.equipamento_id)))
  );
$$;

-- ---- perfis e papéis: cada um vê o seu; administrador vê todos ----
DROP POLICY IF EXISTS "perfis_leitura_autenticados" ON public.perfis_usuario;
CREATE POLICY "perfis_leitura_autenticados" ON public.perfis_usuario
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "papeis_leitura_autenticados" ON public.papeis_usuario;
CREATE POLICY "papeis_leitura_autenticados" ON public.papeis_usuario
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- ---- catálogo ----
DROP POLICY IF EXISTS "clientes_leitura_autenticados" ON public.clientes;
CREATE POLICY "clientes_leitura_autenticados" ON public.clientes
  FOR SELECT TO authenticated USING (public.pode_ver_cliente(auth.uid(), id));
DROP POLICY IF EXISTS "fazendas_leitura_autenticados" ON public.fazendas;
CREATE POLICY "fazendas_leitura_autenticados" ON public.fazendas
  FOR SELECT TO authenticated USING (public.pode_ver_fazenda(auth.uid(), id::text));
DROP POLICY IF EXISTS "equipamentos_leitura_autenticados" ON public.equipamentos;
CREATE POLICY "equipamentos_leitura_autenticados" ON public.equipamentos
  FOR SELECT TO authenticated USING (public.pode_ver_fazenda(auth.uid(), fazenda_id::text));

-- ---- dados de campo ----
DROP POLICY IF EXISTS "dispositivos_leitura_autenticados" ON public.dispositivos_campo;
CREATE POLICY "dispositivos_leitura_autenticados" ON public.dispositivos_campo
  FOR SELECT TO authenticated USING (public.pode_ver_dispositivo(auth.uid(), device_id));
DROP POLICY IF EXISTS "telemetria_leitura_autenticados" ON public.eventos_telemetria;
CREATE POLICY "telemetria_leitura_autenticados" ON public.eventos_telemetria
  FOR SELECT TO authenticated USING (
    public.ve_tudo(auth.uid())
    OR (equipamento_id <> '' AND public.pode_ver_equipamento(auth.uid(), equipamento_id))
    OR public.pode_ver_dispositivo(auth.uid(), device_id));
DROP POLICY IF EXISTS "alertas_leitura_autenticados" ON public.alertas_campo;
CREATE POLICY "alertas_leitura_autenticados" ON public.alertas_campo
  FOR SELECT TO authenticated USING (
    public.ve_tudo(auth.uid())
    OR (fazenda_id <> '' AND public.pode_ver_fazenda(auth.uid(), fazenda_id))
    OR (equipamento_id <> '' AND public.pode_ver_equipamento(auth.uid(), equipamento_id))
    OR (device_id <> '' AND public.pode_ver_dispositivo(auth.uid(), device_id)));
-- Reconhecer um alerta é escrita do próprio escopo — a mesma regra da leitura.
DROP POLICY IF EXISTS "alertas_update_autenticados" ON public.alertas_campo;
CREATE POLICY "alertas_update_autenticados" ON public.alertas_campo
  FOR UPDATE TO authenticated
  USING (
    public.ve_tudo(auth.uid())
    OR (fazenda_id <> '' AND public.pode_ver_fazenda(auth.uid(), fazenda_id))
    OR (equipamento_id <> '' AND public.pode_ver_equipamento(auth.uid(), equipamento_id))
    OR (device_id <> '' AND public.pode_ver_dispositivo(auth.uid(), device_id)))
  WITH CHECK (
    public.ve_tudo(auth.uid())
    OR (fazenda_id <> '' AND public.pode_ver_fazenda(auth.uid(), fazenda_id))
    OR (equipamento_id <> '' AND public.pode_ver_equipamento(auth.uid(), equipamento_id))
    OR (device_id <> '' AND public.pode_ver_dispositivo(auth.uid(), device_id)));
DROP POLICY IF EXISTS "geofences_leitura_autenticados" ON public.geofences;
CREATE POLICY "geofences_leitura_autenticados" ON public.geofences
  FOR SELECT TO authenticated USING (public.pode_ver_fazenda(auth.uid(), fazenda_id));
DROP POLICY IF EXISTS "grades_terreno_leitura_autenticados" ON public.grades_terreno;
CREATE POLICY "grades_terreno_leitura_autenticados" ON public.grades_terreno
  FOR SELECT TO authenticated USING (public.pode_ver_fazenda(auth.uid(), fazenda_id));
DROP POLICY IF EXISTS "checkins_leitura_autenticados" ON public.checkins_condutor;
CREATE POLICY "checkins_leitura_autenticados" ON public.checkins_condutor
  FOR SELECT TO authenticated USING (
    public.ve_tudo(auth.uid())
    OR user_id = auth.uid()
    OR (equipamento_id <> '' AND public.pode_ver_equipamento(auth.uid(), equipamento_id)));

-- ---- trilha de auditoria: a plataforma inteira só para a administração;
-- o cliente vê os registros das próprias fazendas e máquinas ----
DROP POLICY IF EXISTS "auditoria_leitura_autenticados" ON public.auditoria;
CREATE POLICY "auditoria_leitura_autenticados" ON public.auditoria
  FOR SELECT TO authenticated USING (
    public.ve_tudo(auth.uid())
    OR (entidade = 'fazendas' AND public.pode_ver_fazenda(auth.uid(), entidade_id))
    OR (entidade = 'equipamentos' AND public.pode_ver_equipamento(auth.uid(), entidade_id)));

-- ---- configuração das integrações: guarda chaves de API — só administração.
-- Os dois ajustes que o mapa de todo mundo usa (tiles e roteador) continuam
-- legíveis; não têm segredo. ----
DROP POLICY IF EXISTS "config_leitura_autenticados" ON public.configuracao_integracoes;
CREATE POLICY "config_leitura_autenticados" ON public.configuracao_integracoes
  FOR SELECT TO authenticated
  USING (public.ve_tudo(auth.uid()) OR chave IN ('osm_tiles', 'osrm', 'google_maps_3d'));
