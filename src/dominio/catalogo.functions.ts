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

export const salvarCliente = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id?: string; nome: string; apolice?: string; segmento?: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const linha = {
      nome: data.nome.trim(),
      apolice: data.apolice?.trim() ?? "",
      segmento: data.segmento?.trim() ?? "",
    };
    if (!linha.nome) throw new Error("Nome do cliente é obrigatório.");
    const consulta = data.id
      ? supabaseAdmin.from("clientes").update(linha).eq("id", data.id).select("id").single()
      : supabaseAdmin.from("clientes").insert(linha).select("id").single();
    const { data: salvo, error } = await consulta;
    if (error) throw new Error(error.message);
    await auditar(
      supabaseAdmin,
      context.userId,
      "clientes",
      salvo.id,
      `Cliente "${linha.nome}" ${data.id ? "atualizado" : "criado"}`,
    );
    return { id: salvo.id };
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
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.nome.trim()) throw new Error("Nome da fazenda é obrigatório.");
    if (!Number.isFinite(data.lat) || !Number.isFinite(data.lon)) {
      throw new Error("Coordenadas inválidas — informe lat/lon da sede.");
    }
    const linha = {
      cliente_id: data.clienteId,
      nome: data.nome.trim(),
      municipio: data.municipio?.trim() ?? "",
      uf: data.uf?.trim().toUpperCase() ?? "",
      lat: data.lat,
      lon: data.lon,
      area_ha: data.areaHa ?? 0,
    };
    const consulta = data.id
      ? supabaseAdmin.from("fazendas").update(linha).eq("id", data.id).select("id").single()
      : supabaseAdmin.from("fazendas").insert(linha).select("id").single();
    const { data: salvo, error } = await consulta;
    if (error) throw new Error(error.message);
    await auditar(
      supabaseAdmin,
      context.userId,
      "fazendas",
      salvo.id,
      `Fazenda "${linha.nome}" ${data.id ? "atualizada" : "criada"}`,
    );
    return { id: salvo.id };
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
      condutor: data.condutor?.trim() ?? "",
      valor_segurado_brl: data.valorSeguradoBRL ?? 0,
    };
    const consulta = data.id
      ? supabaseAdmin.from("equipamentos").update(linha).eq("id", data.id).select("id").single()
      : supabaseAdmin.from("equipamentos").insert(linha).select("id").single();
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
