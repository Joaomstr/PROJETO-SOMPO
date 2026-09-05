-- =====================================================================
-- Desfaz `semear-carteira-demo.sql`
-- =====================================================================
-- Remove SOMENTE o que a semeadura criou. O critério é a marca que o próprio
-- script gravou — `perfil = 'seed-sql'` na telemetria e o prefixo `seed-sql:`
-- na auditoria — e nunca o intervalo de tempo, para não levar junto dado que
-- tenha entrado pelo endpoint real no mesmo período.
--
-- O rastreador SAM-001-ANG-01 e os 12 pacotes que passaram pelo endpoint
-- público real NÃO são tocados por este script.
-- =====================================================================

begin;

-- máquinas atingidas: as que têm rastreador de demonstração (token_prefixo 'agr_demo')
create temporary table _alvo on commit drop as
select d.device_id, d.equipamento_id
from public.dispositivos_campo d
where d.token_prefixo = 'agr_demo';

delete from public.auditoria
where chave like 'seed-sql:%';

delete from public.alertas_campo
where device_id in (select device_id from _alvo);

delete from public.eventos_telemetria
where perfil = 'seed-sql'
   or device_id in (select device_id from _alvo);

delete from public.dispositivos_campo
where device_id in (select device_id from _alvo);

delete from public.equipamentos
where id::text in (select equipamento_id from _alvo);

select 'equipamentos'  as tabela, count(*) from public.equipamentos
union all select 'dispositivos', count(*) from public.dispositivos_campo
union all select 'telemetria',   count(*) from public.eventos_telemetria
union all select 'alertas',      count(*) from public.alertas_campo;

commit;
