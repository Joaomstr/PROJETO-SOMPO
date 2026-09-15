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
  USING (public.ve_tudo(auth.uid()) OR chave IN ('osm_tiles', 'osrm'));
