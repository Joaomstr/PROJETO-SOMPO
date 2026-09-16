/**
 * Bloqueio remoto — as funções que a ficha do equipamento chama.
 *
 * Quem pode: administração da plataforma, e o gestor do cliente nas fazendas
 * dele. Técnico, analista e condutor veem a situação, mas não comandam — o
 * corte de ignição é decisão de quem responde pela máquina. O pedido exige
 * a confirmação digitada com o nome da máquina: é o que separa um clique
 * errado de uma decisão, sem pedir senha de novo numa sessão já autenticada.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { comandoEmCurso, reduzirComandos, type Comando, type TipoComando } from "./bloqueio";

type Ctx = { userId: string };

interface Acesso {
  podeVer: boolean;
  podeComandar: boolean;
  perfil: string;
}

/** Escopo do usuário sobre a fazenda, resolvido no servidor com os papéis reais. */
async function acessoAFazenda(userId: string, fazendaId: string): Promise<Acesso> {
  // Portal sem porta (acesso local): opera como administração, como em exigirAdmin.
  if (userId === "portal-aberto") return { podeVer: true, podeComandar: true, perfil: "admin" };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: papeis }, { data: perfil }, { data: fazenda }] = await Promise.all([
    supabaseAdmin.from("papeis_usuario").select("role").eq("user_id", userId),
    supabaseAdmin.from("perfis_usuario").select("*").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("fazendas").select("*").eq("id", fazendaId).maybeSingle(),
  ]);
  const roles = new Set((papeis ?? []).map((r) => String(r.role)));
  const administra = roles.has("superadmin") || roles.has("admin");
  const veTudo = administra || roles.has("analista");
  const p = (perfil ?? {}) as Record<string, unknown>;
  const f = (fazenda ?? {}) as Record<string, unknown>;
  const permitidas = Array.isArray(p["fazendas_permitidas"])
    ? (p["fazendas_permitidas"] as string[])
    : [];
  const clienteDoUsuario = typeof p["cliente_id"] === "string" ? p["cliente_id"] : null;
  const clienteDaFazenda = typeof f["cliente_id"] === "string" ? f["cliente_id"] : null;
  const noEscopo =
    permitidas.includes(fazendaId) ||
    (!!clienteDoUsuario && !!clienteDaFazenda && clienteDoUsuario === clienteDaFazenda);
  return {
    podeVer: veTudo || noEscopo,
    podeComandar: administra || (roles.has("gestor") && noEscopo),
    perfil: administra ? "admin" : roles.has("gestor") ? "gestor" : "usuario",
  };
}

async function equipamentoDe(equipamentoId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: eq } = await supabaseAdmin
    .from("equipamentos")
    .select("id, nome, fazenda_id")
    .eq("id", equipamentoId)
    .maybeSingle();
  if (!eq) throw new Error("Equipamento não encontrado.");
  return eq;
}

export interface RespostaComandos {
  comandos: Comando[];
  podeComandar: boolean;
}

export const listarComandosBloqueio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { equipamentoId: string }) => d)
  .handler(async ({ data, context }): Promise<RespostaComandos> => {
    const ctx = context as Ctx;
    const eq = await equipamentoDe(data.equipamentoId);
    const acesso = await acessoAFazenda(ctx.userId, eq.fazenda_id);
    if (!acesso.podeVer) throw new Error("Este equipamento está fora do seu escopo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerLogBloqueio } = await import("./bloqueio.server");
    return {
      comandos: reduzirComandos(await lerLogBloqueio(supabaseAdmin, eq.id)),
      podeComandar: acesso.podeComandar,
    };
  });

export const enviarComandoBloqueio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { equipamentoId: string; tipo: TipoComando; confirmacao: string }) => d)
  .handler(async ({ data, context }): Promise<Comando> => {
    const ctx = context as Ctx;
    if (data.tipo !== "desligar" && data.tipo !== "ligar") throw new Error("Comando inválido.");
    const eq = await equipamentoDe(data.equipamentoId);
    const acesso = await acessoAFazenda(ctx.userId, eq.fazenda_id);
    if (!acesso.podeComandar) {
      throw new Error("Só a administração ou o gestor da fazenda pode comandar esta máquina.");
    }
    const normal = (s: string) => s.trim().toLocaleLowerCase("pt-BR");
    if (normal(data.confirmacao) !== normal(eq.nome)) {
      throw new Error(
        `Confirmação não confere: digite o nome da máquina exatamente como cadastrado (${eq.nome}).`,
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: disp } = await supabaseAdmin
      .from("dispositivos_campo")
      .select("device_id")
      .eq("equipamento_id", eq.id)
      .eq("ativo", true)
      .order("provisionado_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!disp) {
      throw new Error(
        "Esta máquina não tem rastreador ativo: não há para quem entregar o comando.",
      );
    }

    const { lerLogBloqueio, gravarTransicao, registroBase } = await import("./bloqueio.server");
    const agora = new Date().toISOString();
    const comandos = reduzirComandos(await lerLogBloqueio(supabaseAdmin, eq.id));
    // Um comando em curso por máquina: o novo substitui o que ainda não foi executado.
    const anterior = comandoEmCurso(comandos);
    if (anterior) {
      await gravarTransicao(
        supabaseAdmin,
        {
          ...registroBase(anterior),
          estado: "cancelado",
          em: agora,
          ator: ctx.userId,
          detalhe: `substituído por um comando "${data.tipo}"`,
        },
        `Comando "${anterior.tipo}" cancelado: substituído por "${data.tipo}"`,
        acesso.perfil,
      );
    }

    const { randomUUID } = await import("node:crypto");
    const novo = {
      comandoId: randomUUID(),
      equipamentoId: eq.id,
      deviceId: disp.device_id,
      fazendaId: eq.fazenda_id,
      tipo: data.tipo,
      estado: "pendente" as const,
      em: agora,
      ator: ctx.userId,
    };
    await gravarTransicao(
      supabaseAdmin,
      novo,
      `${data.tipo === "desligar" ? "Desligamento" : "Religamento"} de ${eq.nome} pedido — aguardando o rastreador ${disp.device_id}`,
      acesso.perfil,
    );
    return {
      comandoId: novo.comandoId,
      equipamentoId: novo.equipamentoId,
      deviceId: novo.deviceId,
      fazendaId: novo.fazendaId,
      tipo: novo.tipo,
      estado: "pendente",
      criadoEm: agora,
      atualizadoEm: agora,
      ator: ctx.userId,
      entregueEm: null,
      confirmadoEm: null,
    };
  });

export const cancelarComandoBloqueio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { equipamentoId: string; comandoId: string }) => d)
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const ctx = context as Ctx;
    const eq = await equipamentoDe(data.equipamentoId);
    const acesso = await acessoAFazenda(ctx.userId, eq.fazenda_id);
    if (!acesso.podeComandar) {
      throw new Error("Só a administração ou o gestor da fazenda pode cancelar o comando.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerLogBloqueio, gravarTransicao, registroBase } = await import("./bloqueio.server");
    const comandos = reduzirComandos(await lerLogBloqueio(supabaseAdmin, eq.id));
    const alvo = comandos.find((c) => c.comandoId === data.comandoId);
    if (!alvo) throw new Error("Comando não encontrado.");
    if (alvo.estado === "confirmado") {
      throw new Error("Este comando já foi executado pelo rastreador; envie o comando oposto.");
    }
    if (alvo.estado === "cancelado") return { ok: true };
    await gravarTransicao(
      supabaseAdmin,
      {
        ...registroBase(alvo),
        estado: "cancelado",
        em: new Date().toISOString(),
        ator: ctx.userId,
        detalhe: "cancelado pelo operador",
      },
      `Comando "${alvo.tipo}" de ${eq.nome} cancelado pelo operador`,
      acesso.perfil,
    );
    return { ok: true };
  });
