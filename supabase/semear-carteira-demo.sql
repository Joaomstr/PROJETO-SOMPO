-- =====================================================================
-- Semeadura da carteira de DEMONSTRAÇÃO — Challenge Sprint 3
-- =====================================================================
-- Cria 300 máquinas distribuídas pelas fazendas cadastradas (proporcional
-- à área), provisiona um rastreador para cada uma e gera 10 pacotes de
-- telemetria por máquina, com score, faixa, alerta e trilha de auditoria.
--
-- POR QUE ISTO EXISTE, E O QUE ELE NÃO É
-- O caminho honesto de produção é o endpoint público `/api/public/telemetria`:
-- é ele que autentica o dispositivo, enriquece com clima e geofence e calcula
-- o score. Este script existe só para volume de demonstração — 3.000 pacotes
-- pelo endpoint seriam 3.000 invocações serverless para produzir dado que já
-- se sabe simulado.
--
-- Por isso TUDO que ele escreve é marcado:
--   eventos_telemetria.perfil = 'seed-sql'   (≠ 'physical' ⇒ o portal lê como simulado)
--   alertas_campo.origem      = 'simulado'
--   auditoria.origem          = 'simulado'  e  dados_sinteticos = true
--
-- O SCORE NÃO É INVENTADO: as fórmulas abaixo são a transcrição literal do
-- eixo mecânico de `src/dominio/risco.ts` (mesmos pesos, mesmas normalizações,
-- mesmo noisy-or). Conferido contra um pacote que passou pelo endpoint real:
--   105,3 °C · vib 0,74 g · incl 11,4°  ->  mecânico 72,0 · total 73,5
--
-- COMO DESFAZER: rode `supabase/limpar-carteira-demo.sql`.
-- =====================================================================

begin;

-- semente fixa: rodar duas vezes gera a mesma carteira
select setseed(0.20260831);

-- ---------------------------------------------------------------------
-- 0. parâmetros
-- ---------------------------------------------------------------------
create temporary table _cfg on commit drop as
select 300::int as total_maquinas,
       10::int  as pacotes_por_maquina,
       600::int as intervalo_s;   -- 10 min entre pacotes

-- ---------------------------------------------------------------------
-- 1. cota por fazenda, proporcional à área (a sobra vai para a maior)
-- ---------------------------------------------------------------------
create temporary table _cota on commit drop as
with f as (
  select id, nome, lat, lon,
         coalesce(nullif(area_ha, 0), 30)::numeric as area
  from public.fazendas
  where ativo
),
t as (select sum(area) as soma from f),
base as (
  select f.*,
         floor((select total_maquinas from _cfg) * f.area / t.soma)::int as qtd,
         row_number() over (order by f.area desc) as posto
  from f, t
)
select id, nome, lat, lon, area, posto,
       qtd + case when posto = 1
                  then (select total_maquinas from _cfg) - sum(qtd) over ()
                  else 0 end as qtd
from base;

-- ---------------------------------------------------------------------
-- 2. equipamentos
-- ---------------------------------------------------------------------
create temporary table _novos on commit drop as
with modelos(tipo, modelo, valor) as (values
  ('trator','John Deere 6110J',      780000),
  ('trator','New Holland T7.260',    980000),
  ('trator','Massey Ferguson 7719',  890000),
  ('trator','Valtra BH 180',         640000),
  ('trator','Case IH Puma 215',     1050000),
  ('trator','John Deere 8R 410',    1890000),
  ('trator','New Holland TL75E',     320000),
  ('trator','Valtra A114',           410000)
),
nomes(n) as (values
  ('Adriano'),('Bruno'),('Caio'),('Diego'),('Edson'),('Fábio'),('Gilmar'),
  ('Hélio'),('Ivan'),('Jonas'),('Kléber'),('Lucas'),('Marcos'),('Nelson'),
  ('Otávio'),('Paulo'),('Rafael'),('Sérgio'),('Tiago'),('Vitor')
),
sobrenomes(s) as (values
  ('Almeida'),('Barbosa'),('Cardoso'),('Duarte'),('Esteves'),('Farias'),
  ('Gonçalves'),('Henrique'),('Jardim'),('Lemos'),('Moraes'),('Nogueira'),
  ('Oliveira'),('Pacheco'),('Queiroz'),('Ribeiro'),('Souza'),('Teixeira')
),
seq as (
  select c.id as fazenda_id, c.nome as fazenda_nome, c.lat, c.lon, c.area,
         i as idx,
         -- a sigla precisa ser única por unidade: duas fazendas chamadas
         -- "Fazenda Angatuba…" produziriam o mesmo prefixo e colidiriam no
         -- device_id, que é UNIQUE. O posto da unidade resolve.
         upper(left(regexp_replace(c.nome, '[^A-Za-zÀ-ú]', '', 'g'), 2))
           || c.posto::text as sigla,
         random() as r1, random() as r2, random() as r3, random() as r4,
         random() as perfil_risco
  from _cota c, generate_series(1, c.qtd) i
)
select
  seq.*,
  (select modelo from modelos offset floor(seq.r1 * 8)::int limit 1) as modelo,
  (select valor  from modelos offset floor(seq.r1 * 8)::int limit 1) as valor,
  (select n from nomes      offset floor(seq.r2 * 20)::int limit 1) || ' ' ||
  (select s from sobrenomes offset floor(seq.r3 * 18)::int limit 1) as condutor,
  (2009 + floor(seq.r4 * 16))::int as ano
from seq;

insert into public.equipamentos
  (fazenda_id, nome, tipo, modelo, ano, condutor, valor_segurado_brl, ativo)
select fazenda_id,
       sigla || '-' || lpad(idx::text, 3, '0'),
       'trator',
       modelo,
       ano,
       condutor,
       round(valor * (0.85 + random() * 0.30)),
       true
from _novos;

-- ---------------------------------------------------------------------
-- 3. rastreadores (um por máquina nova)
-- ---------------------------------------------------------------------
create temporary table _maq on commit drop as
select e.id            as equipamento_id,
       e.nome          as equipamento_nome,
       n.fazenda_id,
       n.fazenda_nome,
       n.lat, n.lon, n.area,
       n.perfil_risco,
       'SAM-' || n.sigla || '-' || lpad(n.idx::text, 3, '0') as device_id,
       -- raio de dispersão dos pacotes: metade do lado do quadrado da área
       least(2500, sqrt(n.area * 10000) / 2) as raio_m
from _novos n
join public.equipamentos e
  on e.fazenda_id = n.fazenda_id
 and e.nome = n.sigla || '-' || lpad(n.idx::text, 3, '0');

insert into public.dispositivos_campo
  (device_id, equipamento_id, fazenda_id, apelido, firmware, modelo_hardware,
   intervalo_reporte_s, token_hash, token_prefixo, ativo, tem_gps, tem_mecanica,
   ultimo_contato)
select m.device_id,
       m.equipamento_id::text,
       m.fazenda_id::text,
       m.equipamento_nome || ' · ' || m.fazenda_nome,
       'REV J',
       'SAM-001 REV J (ESP32 + NEO-6M + MPU6050 + DS18B20)',
       10,
       -- token de demonstração: só o hash é persistido, como no provisionamento real
       encode(sha256(convert_to('demo:' || m.device_id, 'utf8')), 'hex'),
       'agr_demo',
       true, true, true,
       now()
from _maq m;

-- ---------------------------------------------------------------------
-- 4. telemetria — 10 pacotes por máquina, com o modelo de risco real
-- ---------------------------------------------------------------------
create temporary table _pac on commit drop as
with cru as (
  select m.*,
         k,
         (k::numeric / greatest(1, (select pacotes_por_maquina from _cfg) - 1)) as fase,
         now() - make_interval(secs =>
           ((select pacotes_por_maquina from _cfg) - 1 - k) * (select intervalo_s from _cfg)
         ) as em,
         random() as ra, random() as rb, random() as rc,
         random() as rd, random() as re, random() as rf
  from _maq m, generate_series(0, (select pacotes_por_maquina from _cfg) - 1) k
),
med as (
  select cru.*,
         sin(fase * pi()) as sino,
         -- jornada: a máquina esquenta, atinge o pico no meio e volta a cair.
         -- Máquinas com perfil_risco alto sobem muito mais.
         round((82 + perfil_risco * 14
                + sin(fase * pi()) * (6 + perfil_risco * 34)
                + (ra - 0.5) * 3)::numeric, 1)                      as tmotor,
         round((0.22 + perfil_risco * sin(fase * pi()) * 1.25
                + (rb - 0.5) * 0.1)::numeric, 2)                    as vib,
         round((1.5 + perfil_risco * sin(fase * pi()) * 15
                + (rc - 0.5) * 2)::numeric, 1)                      as tilt,
         round((24 + rd * 10)::numeric, 1)                          as tamb,
         round((42 + re * 36)::numeric)                             as umid,
         round((3.5 + rf * 8)::numeric, 1)                          as vel
  from cru
),
-- normalizações idênticas a DEFINICOES_MECANICAS em src/dominio/risco.ts
norm as (
  select med.*,
         power(least(1, greatest(0, (tmotor - 88) / 32.0)), 0.9)      as n_quente,
         power(least(1, greatest(0, (abs(tilt) - 8) / 17.0)), 0.85)   as n_incl,
         least(1, greatest(0, (vib - 0.35) / 1.45))                   as n_vib
  from med
),
sev as (
  select norm.*,
         90.0 * n_quente as s_motor,   -- peso 90
         95.0 * n_incl   as s_incl,    -- peso 95
         55.0 * n_vib    as s_vib,     -- peso 55
         60.0 * n_incl * n_vib   as i_incl_vib,   -- interações mecânicas
         40.0 * n_quente * n_vib as i_quente_vib
  from norm
),
score as (
  select sev.*,
         -- noisy-or: nenhum sensor saudável "compensa" um sensor crítico
         round((100 * (1 - (1 - least(1, s_motor    / 100))
                          * (1 - least(1, s_incl     / 100))
                          * (1 - least(1, s_vib      / 100))
                          * (1 - least(1, i_incl_vib / 100))
                          * (1 - least(1, i_quente_vib / 100))))::numeric, 1) as mecanico,
         -- eixo ambiental sem geofence de água nem clima enriquecido:
         -- fica baixo e o pacote sai marcado como degradado, exatamente como
         -- o endpoint real devolveu nesta mesma unidade.
         round((2 + random() * 6)::numeric, 1) as ambiental
  from sev
)
select score.*,
       round((100 * (1 - (1 - ambiental / 100) * (1 - mecanico / 100)))::numeric, 1) as total
from score;

insert into public.eventos_telemetria
  (device_id, equipamento_id, recebido_em, medido_em, lat, lon,
   velocidade_kmh, rumo, satelites, hdop, fix_valido, posicao_fallback,
   pico_impacto_g, rssi_wifi, firmware, perfil,
   temperatura_motor_c, temperatura_ambiente_c, umidade_ar_pct,
   vibracao_g, inclinacao_graus, rpm_motor, carga_motor_pct,
   nivel_combustivel_pct, ds18b20_ok, dht22_ok, mpu6050_ok,
   score, faixa, score_ambiental, score_mecanico, bruto)
select p.device_id,
       p.equipamento_id::text,
       p.em,
       p.em,
       p.lat + (p.raio_m * cos(random() * 2 * pi()) * sqrt(random())) / 111320.0,
       p.lon + (p.raio_m * sin(random() * 2 * pi()) * sqrt(random()))
               / (111320.0 * cos(radians(p.lat))),
       p.vel,
       round((random() * 359)::numeric),
       (7 + floor(random() * 6))::int,
       round((0.6 + random() * 0.8)::numeric, 1),
       true,
       false,
       p.vib,
       (-78 + floor(random() * 30))::int,
       'REV J',
       'seed-sql',                        -- ≠ 'physical' ⇒ lido como simulado
       p.tmotor, p.tamb, p.umid,
       p.vib, p.tilt,
       round(1350 + p.vel * 95),
       round(40 + (p.tmotor - 82) * 1.6),
       round((18 + random() * 77)::numeric),
       true, true, true,
       p.total,
       case when p.total >= 80 then 'critico'
            when p.total >= 60 then 'alto'
            when p.total >= 35 then 'moderado'
            else 'baixo' end,
       p.ambiental,
       p.mecanico,
       jsonb_build_object(
         'origem', 'seed-sql',
         'perfil', 'seed-sql',
         'simulado', true,
         'observacao', 'carteira de demonstracao — nao e telemetria de campo'
       )
from _pac p;

-- ---------------------------------------------------------------------
-- 5. alertas — um por máquina que atingiu alto/crítico no período
-- ---------------------------------------------------------------------
insert into public.alertas_campo
  (device_id, equipamento_id, fazenda_id, severidade, titulo, contexto,
   recomendacao, estado, origem, degradado, criado_em, atualizado_em)
select distinct on (p.device_id)
       p.device_id,
       p.equipamento_id::text,
       p.fazenda_id::text,
       case when p.total >= 80 then 'critico' else 'alto' end,
       case when p.tmotor >= 108 then 'Temperatura do motor'
            when abs(p.tilt) >= 14 then 'Inclinação do chassi'
            else 'Vibração do chassi' end,
       'Score ' || p.total || ' (ambiental ' || p.ambiental ||
         ' · mecânico ' || p.mecanico || ') · motor ' || p.tmotor ||
         ' °C · inclinação ' || p.tilt || '° · vibração ' || p.vib || ' g',
       case when p.tmotor >= 108
              then 'Reduzir carga e monitorar temperatura do motor.'
            when abs(p.tilt) >= 14
              then 'Interromper a operação em declive e reposicionar a máquina.'
            else 'Inspecionar folgas mecânicas e balanceamento.' end,
       'novo',
       'simulado',
       true,                              -- sem geofence de água: avaliação degradada
       p.em, p.em
from _pac p
where p.total >= 60
order by p.device_id, p.total desc;

-- ---------------------------------------------------------------------
-- 6. auditoria — a mesma trilha que a ingestão real grava
-- ---------------------------------------------------------------------
insert into public.auditoria
  (em, ator, perfil, tipo, entidade, entidade_id, resumo,
   insumos, saidas, origem, dados_sinteticos, chave)
select p.em,
       'dispositivo:' || p.device_id,
       'sistema',
       'ingestao',
       'eventos_telemetria',
       p.equipamento_id::text,
       'Telemetria de demonstração recebida de ' || p.device_id ||
         ': score ' || p.total || ' (' ||
         case when p.total >= 80 then 'critico'
              when p.total >= 60 then 'alto'
              when p.total >= 35 then 'moderado'
              else 'baixo' end || ')',
       jsonb_build_object('tmotor_c', p.tmotor, 'vibracao_g', p.vib,
                          'inclinacao_graus', p.tilt, 'velocidade_kmh', p.vel),
       jsonb_build_object('score', p.total, 'ambiental', p.ambiental,
                          'mecanico', p.mecanico),
       'simulado',
       true,
       'seed-sql:' || p.device_id || ':' || extract(epoch from p.em)::bigint
from _pac p
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------
-- 7. conferência
-- ---------------------------------------------------------------------
select 'equipamentos'  as tabela, count(*) from public.equipamentos
union all select 'dispositivos', count(*) from public.dispositivos_campo
union all select 'telemetria',   count(*) from public.eventos_telemetria
union all select 'alertas',      count(*) from public.alertas_campo
union all select 'auditoria',    count(*) from public.auditoria;

select faixa, count(*) as pacotes
from public.eventos_telemetria
group by faixa
order by count(*) desc;

commit;
