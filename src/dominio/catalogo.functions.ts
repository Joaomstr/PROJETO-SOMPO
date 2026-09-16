/**
 * CRUD do catálogo real (clientes, fazendas, equipamentos).
 *
 * Leitura é feita direto pelo cliente Supabase do navegador (RLS permite
 * SELECT a autenticados) — aqui ficam só as escritas, que exigem papel de
 * admin verificado no servidor e passam pela service role.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { exigirAdmin } from "@/lib/admin.functions";

async function auditar(
  supabaseAdmin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  userId: string,
  entidade: string,
  entidadeId: string,
  resumo: string,
) {
  await supabaseAdmin.from("auditoria").insert({
    ator: userId,
    perfil: "admin",
    tipo: "config",
    entidade,
    entidade_id: entidadeId,
    resumo,
    chave: `cat-${entidade}-${entidadeId}-${Date.now()}`,
  });
}

/* ------------------------------------------------------------------ */
/* Clientes                                                            */
/* ------------------------------------------------------------------ */

/** Senha legível de 12 caracteres — sem 0/O/1/l para não virar chamado de suporte. */
function gerarSenha(): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  const cripto = globalThis.crypto;
  const bytes = new Uint8Array(12);
  cripto.getRandomValues(bytes);
  for (const b of bytes) s += letras[b % letras.length];
  return s;
}

export const salvarCliente = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id?: string;
      nome: string;
      apolice?: string;
      segmento?: string;
      tipo?: "pf" | "pj";
      sobrenome?: string;
      telefone?: string;
      email?: string;
      cpf?: string;
      cnpj?: string;
      /** Cria (ou recria) o usuário de acesso do cliente — exige e-mail. */
      criarUsuario?: boolean;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const linha = {
      nome: data.nome.trim(),
      apolice: data.apolice?.trim() ?? "",
      segmento: data.segmento?.trim() ?? "",
      tipo: data.tipo === "pf" ? "pf" : "pj",
      sobrenome: data.sobrenome?.trim() ?? "",
      telefone: data.telefone?.trim() ?? "",
      email: data.email?.trim().toLowerCase() ?? "",
      cpf: data.cpf?.trim() ?? "",
      cnpj: data.cnpj?.trim() ?? "",
    };
    if (!linha.nome) throw new Error("Nome (ou razão social) é obrigatório.");
    if (linha.tipo === "pf" && !linha.cpf) throw new Error("CPF é obrigatório para pessoa física.");
    if (linha.tipo === "pj" && !linha.cnpj)
      throw new Error("CNPJ é obrigatório para pessoa jurídica.");
    const consulta = data.id
      ? supabaseAdmin
          .from("clientes")
          .update(linha as never)
          .eq("id", data.id)
          .select("id")
          .single()
      : supabaseAdmin
          .from("clientes")
          .insert(linha as never)
          .select("id")
          .single();
    const { data: salvo, error } = await consulta;
    if (error) throw new Error(error.message);

    /* ---- usuário de acesso do cliente: vê só as fazendas dele ---- */
    // A senha é gerada aqui e mostrada UMA vez, como o token de dispositivo
    // em /provisionamento — o servidor não a guarda em lugar nenhum.
    let usuario: { email: string; senha: string } | null = null;
    if (data.criarUsuario) {
      if (!linha.email) throw new Error("Para criar o usuário de acesso, informe o e-mail.");
      const senha = gerarSenha();
      const { data: criado, error: erroAuth } = await supabaseAdmin.auth.admin.createUser({
        email: linha.email,
        password: senha,
        email_confirm: true,
        user_metadata: { nome: linha.nome },
      });
      if (erroAuth) throw new Error(`Não foi possível criar o usuário: ${erroAuth.message}`);
      const userId = criado.user.id;
      const { data: fazendasDoCliente } = await supabaseAdmin
        .from("fazendas")
        .select("id")
        .eq("cliente_id", salvo.id);
      // UPSERT, não insert: o gatilho `on_auth_user_created` já criou o perfil no
      // instante em que a conta nasceu (sem cliente). Um insert aqui batia na
      // unicidade de `user_id`, falhava em silêncio, e o usuário do cliente ficava
      // com o perfil vazio — sem cliente e sem unidade, enxergando a plataforma vazia.
      const { error: erroPerfil } = await supabaseAdmin.from("perfis_usuario").upsert(
        {
          user_id: userId,
          nome: linha.tipo === "pf" ? `${linha.nome} ${linha.sobrenome}`.trim() : linha.nome,
          email: linha.email,
          perfil: "gestor",
          fazendas_permitidas: (fazendasDoCliente ?? []).map((f) => f.id),
          cliente_id: salvo.id,
        } as never,
        { onConflict: "user_id" },
      );
      if (erroPerfil)
        throw new Error(`Usuário criado, mas o perfil não gravou: ${erroPerfil.message}`);
      await supabaseAdmin.from("papeis_usuario").insert({ user_id: userId, role: "gestor" });
      await supabaseAdmin
        .from("clientes")
        .update({ usuario_acesso: userId } as never)
        .eq("id", salvo.id);
      usuario = { email: linha.email, senha };
    }

    await auditar(
      supabaseAdmin,
      context.userId,
      "clientes",
      salvo.id,
      `Cliente "${linha.nome}" ${data.id ? "atualizado" : "criado"}${usuario ? " com usuário de acesso" : ""}`,
    );
    return { id: salvo.id, usuario };
  });

export const excluirCliente = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("clientes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    await auditar(supabaseAdmin, context.userId, "clientes", data.id, "Cliente excluído");
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Fazendas                                                            */
/* ------------------------------------------------------------------ */

export const salvarFazenda = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id?: string;
      clienteId: string;
      nome: string;
      municipio?: string;
      uf?: string;
      lat: number;
      lon: number;
      areaHa?: number;
      /** ZIP do CAR que originou a fazenda — arquivado para download. */
      carZipB64?: string;
      carArquivoNome?: string;
      /** "rural" (padrão) ou "urbano" — ver migração 20260916120000. */
      cenario?: string;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.nome.trim()) throw new Error("Nome da fazenda é obrigatório.");
    if (!Number.isFinite(data.lat) || !Number.isFinite(data.lon)) {
      throw new Error("Coordenadas inválidas — informe lat/lon da sede.");
    }
    if ((data.carZipB64?.length ?? 0) > 2_000_000) {
      throw new Error("O ZIP do CAR passou de 1,5 MB — não parece um ZIP da consulta pública.");
    }
    const linha = {
      cliente_id: data.clienteId,
      nome: data.nome.trim(),
      municipio: data.municipio?.trim() ?? "",
      uf: data.uf?.trim().toUpperCase() ?? "",
      lat: data.lat,
      lon: data.lon,
      area_ha: data.areaHa ?? 0,
      ...(data.carZipB64 !== undefined
        ? { car_zip_b64: data.carZipB64, car_arquivo_nome: data.carArquivoNome ?? "" }
        : {}),
      ...(data.cenario ? { cenario: data.cenario } : {}),
    };

    const gravar = (corpo: Record<string, unknown>) =>
      data.id
        ? supabaseAdmin
            .from("fazendas")
            .update(corpo as never)
            .eq("id", data.id)
            .select("id")
            .single()
        : supabaseAdmin
            .from("fazendas")
            .insert(corpo as never)
            .select("id")
            .single();

    let { data: salvo, error } = await gravar(linha);

    /**
     * A coluna `cenario` chegou na migração 20260916120000, e migração neste
     * projeto é passo manual no SQL Editor (item 1 do PRONTIDAO.md). Num banco
     * que ainda não a tem, mandar o campo derrubaria o cadastro INTEIRO de
     * unidade — uma funcionalidade nova quebrando uma antiga, que é o pior
     * jeito de falhar. Aqui a gravação é refeita sem ele: a unidade nasce, e só
     * o cenário não é guardado (o gêmeo a tratará como rural).
     */
    if (error && data.cenario && /cenario/i.test(error.message)) {
      const { cenario: _descartado, ...semCenario } = linha as Record<string, unknown>;
      ({ data: salvo, error } = await gravar(semCenario));
    }
    if (error) throw new Error(error.message);
    // Com a regravacao sem `cenario`, o compilador deixa de saber que `salvo`
    // esta preenchido. A guarda e real, nao ritual: sem linha devolvida nao ha
    // id para auditar nem para o terreno 3D nascer em cima.
    if (!salvo) throw new Error("O banco aceitou a gravação mas não devolveu a unidade.");
    await auditar(
      supabaseAdmin,
      context.userId,
      "fazendas",
      salvo.id,
      `Fazenda "${linha.nome}" ${data.id ? "atualizada" : "criada"}`,
    );

    // Usuários do cliente (dono e técnicos vinculados a ele) passam a
    // enxergar a fazenda nova sem ninguém editar permissão à mão.
    const { data: doCliente } = await supabaseAdmin
      .from("perfis_usuario")
      .select("id, fazendas_permitidas, cliente_id")
      .eq("cliente_id" as never, data.clienteId);
    for (const perfil of (doCliente ?? []) as unknown as Array<{
      id: string;
      fazendas_permitidas: string[];
    }>) {
      if (!perfil.fazendas_permitidas.includes(salvo.id)) {
        await supabaseAdmin
          .from("perfis_usuario")
          .update({ fazendas_permitidas: [...perfil.fazendas_permitidas, salvo.id] })
          .eq("id", perfil.id);
      }
    }
    return { id: salvo.id };
  });

/** ZIP do CAR arquivado da fazenda — para download na tela de cadastro. */
export const baixarCarZip = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { fazendaId: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: linha, error } = await supabaseAdmin
      .from("fazendas")
      .select("car_zip_b64, car_arquivo_nome" as never)
      .eq("id", data.fazendaId)
      .single();
    if (error) throw new Error(error.message);
    const l = linha as unknown as { car_zip_b64: string; car_arquivo_nome: string };
    if (!l.car_zip_b64) return { nome: "", b64: "" };
    return { nome: l.car_arquivo_nome || "car.zip", b64: l.car_zip_b64 };
  });

/** Técnicos de campo cadastrados — para atrelar às fazendas. */
export const listarTecnicos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: linhas, error } = await supabaseAdmin
      .from("perfis_usuario")
      .select("user_id, nome, email, fazendas_permitidas, perfil")
      .eq("perfil", "tecnico")
      .order("nome");
    if (error) throw new Error(error.message);
    return (linhas ?? []).map((t) => ({
      userId: t.user_id,
      nome: t.nome,
      email: t.email,
      fazendas: t.fazendas_permitidas,
    }));
  });

/** Atrela (ou desatrela) um técnico de campo a uma fazenda. */
export const definirTecnicoNaFazenda = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; fazendaId: string; atrelar: boolean }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: perfil, error } = await supabaseAdmin
      .from("perfis_usuario")
      .select("id, nome, fazendas_permitidas")
      .eq("user_id", data.userId)
      .single();
    if (error) throw new Error(error.message);
    const atuais = new Set(perfil.fazendas_permitidas);
    if (data.atrelar) atuais.add(data.fazendaId);
    else atuais.delete(data.fazendaId);
    const { error: erroUpd } = await supabaseAdmin
      .from("perfis_usuario")
      .update({ fazendas_permitidas: [...atuais] })
      .eq("id", perfil.id);
    if (erroUpd) throw new Error(erroUpd.message);
    await auditar(
      supabaseAdmin,
      context.userId,
      "perfis_usuario",
      perfil.id,
      `Técnico "${perfil.nome}" ${data.atrelar ? "atrelado à" : "desatrelado da"} fazenda ${data.fazendaId}`,
    );
    return { ok: true as const };
  });

/** Cria um usuário técnico de campo com senha gerada (mostrada uma vez). */
export const criarTecnico = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { nome: string; email: string; clienteId?: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();
    if (!data.nome.trim() || !email) throw new Error("Nome e e-mail são obrigatórios.");
    const senha = gerarSenha();
    const { data: criado, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome: data.nome.trim() },
    });
    if (error) throw new Error(error.message);
    // UPSERT pelo mesmo motivo do cadastro do cliente: o gatilho do banco já
    // criou o perfil junto com a conta, e o insert falhava em silêncio.
    const { error: erroPerfil } = await supabaseAdmin.from("perfis_usuario").upsert(
      {
        user_id: criado.user.id,
        nome: data.nome.trim(),
        email,
        perfil: "tecnico",
        fazendas_permitidas: [],
        ...(data.clienteId ? { cliente_id: data.clienteId } : {}),
      } as never,
      { onConflict: "user_id" },
    );
    if (erroPerfil)
      throw new Error(`Técnico criado, mas o perfil não gravou: ${erroPerfil.message}`);
    await supabaseAdmin.from("papeis_usuario").insert({ user_id: criado.user.id, role: "tecnico" });
    await auditar(
      supabaseAdmin,
      context.userId,
      "perfis_usuario",
      criado.user.id,
      `Técnico de campo "${data.nome.trim()}" criado`,
    );
    return { userId: criado.user.id, email, senha };
  });

export const excluirFazenda = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("fazendas").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    await auditar(supabaseAdmin, context.userId, "fazendas", data.id, "Fazenda excluída");
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Equipamentos                                                        */
/* ------------------------------------------------------------------ */

export const salvarEquipamento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id?: string;
      fazendaId: string;
      nome: string;
      tipo?: string;
      modelo?: string;
      ano?: number | null;
      condutor?: string;
      condutores?: Array<{ nome: string; telefone: string }>;
      valorSeguradoBRL?: number;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.nome.trim()) throw new Error("Nome do equipamento é obrigatório.");
    const linha = {
      fazenda_id: data.fazendaId,
      nome: data.nome.trim(),
      tipo: data.tipo ?? "trator",
      modelo: data.modelo?.trim() ?? "",
      ano: data.ano ?? null,
      // O texto legado recebe o primeiro condutor — telas antigas seguem lendo.
      condutor: (data.condutores?.[0]?.nome ?? data.condutor ?? "").trim(),
      condutores: (data.condutores ?? []).filter((c) => c.nome.trim()),
      valor_segurado_brl: data.valorSeguradoBRL ?? 0,
    };
    const consulta = data.id
      ? supabaseAdmin
          .from("equipamentos")
          .update(linha as never)
          .eq("id", data.id)
          .select("id")
          .single()
      : supabaseAdmin
          .from("equipamentos")
          .insert(linha as never)
          .select("id")
          .single();
    const { data: salvo, error } = await consulta;
    if (error) throw new Error(error.message);
    await auditar(
      supabaseAdmin,
      context.userId,
      "equipamentos",
      salvo.id,
      `Equipamento "${linha.nome}" ${data.id ? "atualizado" : "criado"}`,
    );
    return { id: salvo.id };
  });

export const excluirEquipamento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("equipamentos").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    await auditar(supabaseAdmin, context.userId, "equipamentos", data.id, "Equipamento excluído");
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Geofences (exclusão manual — a criação real já existe em /fazendas) */
/* ------------------------------------------------------------------ */

export const excluirGeofence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("geofences")
      .update({ ativo: false })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Diagnóstico do banco — o "está tudo ligado?" de /configuracoes      */
/* ------------------------------------------------------------------ */

const TABELAS_NECESSARIAS = [
  "perfis_usuario",
  "papeis_usuario",
  "configuracao_integracoes",
  "politicas_risco",
  "dispositivos_campo",
  "eventos_telemetria",
  "alertas_campo",
  "auditoria",
  "geofences",
  "clientes",
  "fazendas",
  "equipamentos",
  "checkins_condutor",
] as const;

/**
 * Confere tabela a tabela se o schema esperado existe no projeto Supabase
 * conectado — transforma "aplicar as migrações" de instrução em checklist
 * verificável com um clique.
 */
export const diagnosticoBanco = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const resultados = await Promise.all(
      TABELAS_NECESSARIAS.map(async (tabela) => {
        const { count, error } = await supabaseAdmin
          .from(tabela)
          .select("*", { count: "exact", head: true });
        return {
          tabela,
          ok: !error,
          linhas: count ?? 0,
          detalhe: error ? error.message : null,
        };
      }),
    );
    return {
      tabelas: resultados,
      completo: resultados.every((r) => r.ok),
      arquivo: "supabase/consolidado/schema-completo.sql",
    };
  });
