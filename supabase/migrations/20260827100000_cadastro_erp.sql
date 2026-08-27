-- ============ Cadastro ERP: PF/PJ, ZIP do CAR, condutores, vínculos ============
-- O cadastro vira o de um ERP de seguradora:
--  · Cliente é PF ou PJ, com contato e documento — e pode ganhar um USUÁRIO
--    de acesso que enxerga só as fazendas dele (perfis_usuario.cliente_id).
--  · A fazenda guarda o ZIP do CAR que a gerou (pequeno, ~25 KB), para
--    download posterior — o arquivo é o documento de origem do gêmeo.
--  · O equipamento passa a ter N condutores (nome + telefone), não um texto.
--  · Técnicos de campo (funcionários do cliente) se atrelam à fazenda pelo
--    mesmo mecanismo que já restringe visão: fazendas_permitidas.

ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'pj',
  ADD COLUMN IF NOT EXISTS sobrenome text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS telefone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cpf text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cnpj text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS usuario_acesso uuid;

ALTER TABLE public.fazendas
  ADD COLUMN IF NOT EXISTS car_zip_b64 text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS car_arquivo_nome text NOT NULL DEFAULT '';

ALTER TABLE public.equipamentos
  ADD COLUMN IF NOT EXISTS condutores jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.perfis_usuario
  ADD COLUMN IF NOT EXISTS cliente_id uuid;

CREATE INDEX IF NOT EXISTS idx_perfis_cliente ON public.perfis_usuario (cliente_id)
  WHERE cliente_id IS NOT NULL;
