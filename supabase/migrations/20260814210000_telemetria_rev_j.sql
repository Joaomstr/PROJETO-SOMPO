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
