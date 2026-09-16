-- ============================================================================
-- Frota de demonstração: tratores e telemetria para as unidades sem frota
-- ============================================================================
--
-- O QUE FAZ
-- Para cada unidade ATIVA que ainda não tem equipamento cadastrado, cria de 2 a
-- 4 tratores (pela área), um rastreador por trator e 6 pacotes de telemetria
-- por rastreador nos últimos ~30 minutos, com posição DENTRO da unidade: um
-- círculo em volta da sede com 35% do raio equivalente à área cadastrada.
-- Assim o trator cai no perímetro mesmo de uma unidade irregular, sem depender
-- de GPS nem de polígono do CAR.
--
-- O QUE NÃO FAZ
--   - Não toca em unidade que já tem frota (Angatuba, Anália Franco...).
--   - Não cria alerta: alerta nasce da ingestão real, e alerta gravado por SQL
--     não passa pelo webhook do n8n nem pelo modelo do servidor.
--   - Não guarda token de rastreador: o hash é de um valor aleatório perdido,
--     então ninguém consegue enviar pacote como se fosse um destes aparelhos.
--
-- COMO SE RECONHECE O QUE É DEMO
-- Todo rastreador criado aqui tem device_id começando com "DEMO-". É por esse
-- prefixo que o arquivo se limpa antes de recriar (idempotente) e é por ele que
-- se apaga tudo depois: ver o bloco LIMPEZA no fim.
--
-- POR QUE RODAR DE NOVO ANTES DE APRESENTAR
-- O portal considera "sem contato" o rastreador calado há mais de 15 minutos, e
-- carrega só os 600 pacotes mais recentes de toda a frota. Os pacotes daqui
-- nascem com a hora de agora; rodar o arquivo de novo renova posição e hora.
--
-- Cole no SQL Editor do Supabase e execute. Idempotente.
-- ============================================================================

DO $$
DECLARE
  f              record;
  v_quantos      integer;
  v_raio_m       double precision;
  v_sigla        text;
  v_palavra      text;
  v_k            integer := 0;      -- índice global do trator, para variar modelo, condutor e estado
  v_n            integer;
  v_j            integer;
  v_eq_id        uuid;
  v_device       text;
  v_nome         text;
  v_modelo       text;
  v_ano          integer;
  v_valor        numeric;
  v_condutor     text;
  v_estado       text;              -- 'normal' | 'atencao' | 'alto' | 'parado'
  v_ang          double precision;
  v_dist         double precision;
  v_rumo         double precision;
  v_x            double precision;  -- metros a leste da sede
  v_z            double precision;  -- metros ao norte da sede
  v_lat          double precision;
  v_lon          double precision;
  v_medido       timestamptz;
  v_vel          numeric;
  v_temp         numeric;
  v_vib          numeric;
  v_incl         numeric;
  v_press        numeric;
  v_rpm          integer;
  v_carga        numeric;
  v_score        numeric;
  v_faixa        text;
  v_unidades     integer := 0;
  v_tratores     integer := 0;
  v_pacotes      integer := 0;
  modelos        text[] := ARRAY[
    'John Deere 6110J', 'Massey Ferguson 7719', 'Valtra BH 194', 'New Holland T7.245',
    'Case IH Puma 215', 'John Deere 7230J', 'Massey Ferguson 4292', 'Valtra A134',
    'New Holland TL5.100', 'Case IH Farmall 110', 'John Deere 6135J', 'Massey Ferguson 6713'
  ];
  valores        numeric[] := ARRAY[
    520000, 780000, 690000, 1150000, 1290000, 940000, 410000, 380000, 360000, 430000, 610000, 470000
  ];
  condutores     text[] := ARRAY[
    'Carlos Eduardo Lima', 'Josué Pereira', 'Antônio Marcos Silva', 'Ronaldo Souza',
    'Edimar Rocha', 'Valdir Nascimento', 'Cleiton Barbosa', 'Marcos Vinícius Reis',
    'Adilson Ferreira', 'Sebastião Alves', 'Rogério Campos', 'Ivanildo Santos'
  ];
BEGIN
  /* ---------------- limpeza do que este arquivo criou antes ---------------- */
  DELETE FROM public.eventos_telemetria WHERE device_id LIKE 'DEMO-%';
  DELETE FROM public.equipamentos e
    USING public.dispositivos_campo d
    WHERE d.device_id LIKE 'DEMO-%' AND d.equipamento_id = e.id::text;
  DELETE FROM public.dispositivos_campo WHERE device_id LIKE 'DEMO-%';

  /* ---------------- uma passada por unidade sem frota ---------------- */
  FOR f IN
    SELECT u.id, u.nome, u.lat, u.lon, u.area_ha
    FROM public.fazendas u
    WHERE u.ativo
      AND u.lat IS NOT NULL AND u.lon IS NOT NULL
      AND NOT (u.lat = 0 AND u.lon = 0)
      AND NOT EXISTS (
        SELECT 1 FROM public.equipamentos e WHERE e.fazenda_id = u.id AND e.ativo
      )
    ORDER BY u.created_at, u.nome
  LOOP
    v_unidades := v_unidades + 1;

    -- Quantidade pela área: pequena 2, média 3, grande 4.
    v_quantos := CASE
      WHEN COALESCE(f.area_ha, 0) < 100 THEN 2
      WHEN COALESCE(f.area_ha, 0) < 800 THEN 3
      ELSE 4
    END;

    -- Raio útil: 35% do raio de um círculo com a área cadastrada (mínimo 60 m,
    -- máximo 1500 m). Área zero ou ausente vira um pátio de 120 m.
    v_raio_m := CASE
      WHEN COALESCE(f.area_ha, 0) <= 0 THEN 120
      ELSE LEAST(1500, GREATEST(60, 0.35 * sqrt(f.area_ha * 10000 / pi())))
    END;

    -- Sigla: iniciais do nome, sem "fazenda", "sítio", "unidade" e conectivos.
    v_sigla := '';
    FOREACH v_palavra IN ARRAY regexp_split_to_array(
      regexp_replace(COALESCE(f.nome, ''), '[^[:alpha:] ]', '', 'g'), '\s+'
    ) LOOP
      IF v_palavra = '' THEN CONTINUE; END IF;
      IF lower(v_palavra) IN ('fazenda','sitio','sítio','unidade','estancia','estância',
                              'agropecuaria','agropecuária','de','da','do','das','dos','e') THEN
        CONTINUE;
      END IF;
      IF length(v_sigla) < 3 THEN v_sigla := v_sigla || upper(left(v_palavra, 1)); END IF;
    END LOOP;
    IF length(v_sigla) < 2 THEN
      v_sigla := upper(left(regexp_replace(COALESCE(f.nome, 'FAZ'), '[^A-Za-z]', '', 'g') || 'FAZ', 3));
    END IF;

    FOR v_n IN 1..v_quantos LOOP
      v_k := v_k + 1;
      v_nome     := v_sigla || '-' || lpad(v_n::text, 2, '0');
      v_modelo   := modelos[1 + (v_k % array_length(modelos, 1))];
      v_valor    := valores[1 + (v_k % array_length(valores, 1))];
      v_ano      := 2016 + ((v_k * 7) % 9);
      v_condutor := condutores[1 + ((v_k * 5) % array_length(condutores, 1))];
      -- Estado mecânico: a maioria normal, alguns em atenção, poucos em risco alto,
      -- e um ou outro parado com o motor em marcha lenta.
      v_estado := CASE
        WHEN v_k % 11 = 0 THEN 'alto'
        WHEN v_k % 5 = 0  THEN 'atencao'
        WHEN v_k % 7 = 0  THEN 'parado'
        ELSE 'normal'
      END;

      INSERT INTO public.equipamentos
        (fazenda_id, nome, tipo, modelo, ano, condutor, condutores, valor_segurado_brl, ativo)
      VALUES
        (f.id, v_nome, 'trator', v_modelo, v_ano, v_condutor,
         jsonb_build_array(jsonb_build_object('nome', v_condutor, 'telefone', '')),
         v_valor, true)
      RETURNING id INTO v_eq_id;
      v_tratores := v_tratores + 1;

      -- Posição: ângulo repartido entre os tratores da unidade, distância entre
      -- 35% e 80% do raio útil (sobra para os 20 m que ele anda entre os pacotes).
      -- Determinístico: rodar de novo dá o mesmo lugar.
      v_ang  := (v_n - 1) * (2 * pi() / v_quantos) + 0.6 + ((v_k * 13) % 100) / 100.0;
      v_dist := v_raio_m * (0.35 + 0.45 * (((v_k * 37) % 100) / 100.0));
      v_rumo := ((v_k * 53) % 360)::double precision;

      v_device := 'DEMO-' || v_sigla || '-' || left(replace(f.id::text, '-', ''), 4) || '-' || lpad(v_n::text, 2, '0');

      INSERT INTO public.dispositivos_campo
        (device_id, equipamento_id, fazenda_id, apelido, firmware, modelo_hardware,
         intervalo_reporte_s, token_hash, token_prefixo, ativo, ultimo_contato, ultima_bateria_v,
         provisionado_em)
      VALUES
        (v_device, v_eq_id::text, f.id::text, v_nome, 'demo-2026.09', 'SAM-001 REV J (demo)',
         30, encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), NULL, true,
         now(), 12.6 + ((v_k * 3) % 6) / 10.0, now() - interval '3 days');

      -- 6 pacotes: do mais antigo (j = 0) ao de agora (j = 5), andando 4 m por
      -- pacote no rumo do trator. Parado não anda.
      FOR v_j IN 0..5 LOOP
        v_medido := now() - ((5 - v_j) * interval '6 minutes') - (((v_k * 17) % 90) * interval '1 second');
        v_x := v_dist * cos(v_ang) + CASE WHEN v_estado = 'parado' THEN 0 ELSE v_j * 4 * sin(radians(v_rumo)) END;
        v_z := v_dist * sin(v_ang) + CASE WHEN v_estado = 'parado' THEN 0 ELSE v_j * 4 * cos(radians(v_rumo)) END;
        v_lat := f.lat + v_z / 111320.0;
        v_lon := f.lon + v_x / (111320.0 * cos(radians(f.lat)));

        v_vel := CASE v_estado WHEN 'parado' THEN 0 ELSE 3.5 + ((v_k + v_j) % 6) END;
        v_rpm := CASE v_estado WHEN 'parado' THEN 850 WHEN 'alto' THEN 2150 ELSE 1550 + ((v_k * 31 + v_j * 7) % 300) END;
        v_carga := CASE v_estado WHEN 'parado' THEN 8 WHEN 'alto' THEN 88 ELSE 45 + ((v_k * 11 + v_j) % 25) END;
        v_temp := CASE v_estado
          WHEN 'alto'    THEN 104 + v_j * 1.2
          WHEN 'atencao' THEN 95 + v_j * 0.8
          WHEN 'parado'  THEN 72
          ELSE 79 + ((v_k * 3 + v_j) % 9)
        END;
        v_vib := CASE v_estado WHEN 'alto' THEN 1.4 WHEN 'atencao' THEN 0.9 WHEN 'parado' THEN 0.05 ELSE 0.2 + ((v_k + v_j) % 4) / 10.0 END;
        v_incl := CASE v_estado WHEN 'alto' THEN 6 + v_j * 0.5 ELSE 1 + ((v_k * 5 + v_j) % 5) END;
        v_press := CASE v_estado WHEN 'alto' THEN 3.1 WHEN 'parado' THEN 2.2 ELSE 4.2 + ((v_k + v_j) % 7) / 10.0 END;
        -- Score gravado só alimenta a linha de tendência; a avaliação atual o
        -- portal recalcula do zero com clima e sensores. Coerente com o estado.
        v_score := CASE v_estado
          WHEN 'alto'    THEN 62 + v_j * 2.5
          WHEN 'atencao' THEN 36 + v_j * 1.5
          WHEN 'parado'  THEN 8
          ELSE 12 + ((v_k * 7 + v_j * 3) % 11)
        END;
        v_faixa := CASE WHEN v_score >= 60 THEN 'alto' WHEN v_score >= 35 THEN 'moderado' ELSE 'baixo' END;

        INSERT INTO public.eventos_telemetria
          (device_id, equipamento_id, recebido_em, medido_em, lat, lon, velocidade_kmh, rumo,
           altitude_m, satelites, hdop, fix_valido, posicao_fallback, pico_impacto_g, bateria_v,
           rssi_wifi, firmware, temperatura_motor_c, temperatura_ambiente_c, umidade_ar_pct,
           pressao_bar, vibracao_g, inclinacao_graus, rpm_motor, carga_motor_pct,
           nivel_combustivel_pct, horas_motor, score, faixa, score_ambiental, score_mecanico,
           perfil, bruto)
        VALUES
          (v_device, v_eq_id::text, v_medido + interval '3 seconds', v_medido, v_lat, v_lon, v_vel, v_rumo,
           560 + ((v_k * 19) % 300), 9 + (v_j % 3), 0.9 + (v_j % 4) / 10.0, true, false,
           CASE v_estado WHEN 'alto' THEN 1.8 ELSE 0.3 + ((v_k + v_j) % 5) / 10.0 END,
           12.6 + ((v_k * 3) % 6) / 10.0, -58 - ((v_k + v_j) % 20), 'demo-2026.09',
           v_temp, 24 + ((v_k + v_j) % 9), 48 + ((v_k * 3 + v_j) % 30),
           v_press, v_vib, v_incl, v_rpm, v_carga,
           35 + ((v_k * 9 + v_j) % 60), 1200 + (v_k * 137) % 4000,
           v_score, v_faixa, LEAST(v_score, 18 + ((v_k + v_j) % 7)), v_score,
           'physical', jsonb_build_object('origem', 'seed frota-demo.sql'));
        v_pacotes := v_pacotes + 1;
      END LOOP;

      UPDATE public.dispositivos_campo SET ultimo_contato = v_medido + interval '3 seconds'
        WHERE device_id = v_device;
    END LOOP;
  END LOOP;

  RAISE NOTICE 'Frota demo: % unidade(s) sem frota receberam % trator(es) e % pacote(s) de telemetria.',
    v_unidades, v_tratores, v_pacotes;
END $$;

-- ============================================================================
-- LIMPEZA (quando não quiser mais a frota demo): descomente e execute.
-- ============================================================================
-- DELETE FROM public.eventos_telemetria WHERE device_id LIKE 'DEMO-%';
-- DELETE FROM public.equipamentos e USING public.dispositivos_campo d
--   WHERE d.device_id LIKE 'DEMO-%' AND d.equipamento_id = e.id::text;
-- DELETE FROM public.dispositivos_campo WHERE device_id LIKE 'DEMO-%';
