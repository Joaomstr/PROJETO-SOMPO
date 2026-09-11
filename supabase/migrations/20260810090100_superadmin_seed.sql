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
