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
