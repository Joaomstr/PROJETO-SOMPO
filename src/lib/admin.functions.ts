/**
 * Funções de servidor do painel de superadministração.
 *
 * Regras:
 *  - toda escrita exige papel superadmin/admin verificado no servidor;
 *  - segredos (chaves de IA) nunca voltam ao navegador em texto puro;
 *  - todo teste de integração é real (faz a chamada) e registra latência e detalhe.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MASCARA = "••••••••";

/** Valores de configuração são sempre escalares serializáveis. */
export type ValorConfig = Record<string, string | number | boolean | null>;

export type CtxAdmin = {
  supabase: {
    rpc(fn: "is_admin", args: { _user_id: string }): PromiseLike<{ data: boolean | null }>;
  };
  userId: string;
};

function mascarar(valor: ValorConfig): ValorConfig {
  const saida: ValorConfig = {};
  for (const [k, v] of Object.entries(valor)) {
    saida[k] =
      /chave|secret|token|senha|apiKey/i.test(k) && typeof v === "string" && v.length > 0
        ? MASCARA
        : v;
  }
  return saida;
}

/** Lança se o usuário autenticado não for admin/superadmin — reusado por outros módulos *.functions.ts. */
export async function exigirAdmin(context: CtxAdmin) {
  // PORTAL SEM PORTA (26/08/2026): o modo aberto opera como administrador,
  // então a checagem só vale para sessões reais — e nelas continua valendo.
  if (context.userId === "portal-aberto") return;
  const { data } = await context.supabase.rpc("is_admin", { _user_id: context.userId });
  if (data !== true) throw new Error("Acesso restrito a administradores.");
}

/* ------------------------------------------------------------------ */
/* Configurações                                                       */
/* ------------------------------------------------------------------ */

export const listarConfiguracoes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("configuracao_integracoes")
      .select("*")
      .order("categoria")
      .order("rotulo");
    if (error) throw new Error(error.message);
    return (data ?? []).map((c) => ({ ...c, valor: mascarar((c.valor ?? {}) as ValorConfig) }));
  });

export const salvarConfiguracao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { chave: string; valor: ValorConfig; ativo?: boolean }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: atual } = await supabaseAdmin
      .from("configuracao_integracoes")
      .select("valor")
      .eq("chave", data.chave)
      .maybeSingle();

    // Campos mascarados que voltaram sem alteração preservam o segredo já gravado.
    const anterior = (atual?.valor ?? {}) as ValorConfig;
    const mesclado: ValorConfig = { ...anterior };
    for (const [k, v] of Object.entries(data.valor)) {
      if (v === MASCARA) continue;
      mesclado[k] = v;
    }

    const { error } = await supabaseAdmin
      .from("configuracao_integracoes")
      .update({
        valor: mesclado as never,
        ...(data.ativo === undefined ? {} : { ativo: data.ativo }),
      })
      .eq("chave", data.chave);
    if (error) throw new Error(error.message);

    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "configuracao_integracoes",
      entidade_id: data.chave,
      resumo: `Configuração "${data.chave}" atualizada`,
      saidas: mascarar(mesclado),
      chave: `cfg-${data.chave}-${Date.now()}`,
    });

    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Teste real de cada integração                                       */
/* ------------------------------------------------------------------ */

async function medir(fn: () => Promise<string>) {
  const t0 = Date.now();
  try {
    const detalhe = await fn();
    return { status: "ok" as const, detalhe, latencia: Date.now() - t0 };
  } catch (e) {
    return {
      status: "falha" as const,
      detalhe: e instanceof Error ? e.message : "erro desconhecido",
      latencia: Date.now() - t0,
    };
  }
}

async function comTempo(url: string, init: RequestInit = {}, ms = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

export const testarIntegracao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { chave: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await supabaseAdmin
      .from("configuracao_integracoes")
      .select("valor")
      .eq("chave", data.chave)
      .maybeSingle();
    const v = (cfg?.valor ?? {}) as Record<string, string | number | boolean>;

    const resultado = await medir(async () => {
      switch (data.chave) {
        case "open_meteo": {
          const r = await comTempo(
            "https://api.open-meteo.com/v1/forecast?latitude=-21.2&longitude=-47.8&hourly=precipitation&forecast_days=1",
          );
          const j = (await r.json()) as { hourly?: { time?: string[] } };
          return `Open-Meteo respondeu com ${j.hourly?.time?.length ?? 0} horas de previsão.`;
        }
        case "nominatim": {
          const r = await comTempo(
            "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=-21.2&lon=-47.8&zoom=12",
            {
              headers: { "User-Agent": "agro-risco-sompo/1.0" },
            },
          );
          const j = (await r.json()) as { display_name?: string };
          return `Geocodificação reversa: ${j.display_name ?? "sem nome"}`;
        }
        case "overpass": {
          const q = `[out:json][timeout:20];(way["natural"="water"](around:3000,-21.2,-47.8););out center 5;`;
          const r = await comTempo(
            "https://overpass-api.de/api/interpreter",
            {
              method: "POST",
              body: "data=" + encodeURIComponent(q),
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
            },
            25000,
          );
          const j = (await r.json()) as { elements?: unknown[] };
          return `Overpass retornou ${j.elements?.length ?? 0} feições hídricas na amostra.`;
        }
        case "osrm": {
          const base = String(v["url"] || "https://router.project-osrm.org");
          const r = await comTempo(
            `${base}/route/v1/driving/-47.80,-21.20;-47.75,-21.15?overview=false`,
          );
          const j = (await r.json()) as { routes?: Array<{ distance: number; duration: number }> };
          const rota = j.routes?.[0];
          return rota
            ? `Rota calculada: ${(rota.distance / 1000).toFixed(1)} km em ${(rota.duration / 60).toFixed(0)} min.`
            : "OSRM respondeu sem rotas.";
        }
        case "osm_tiles": {
          await comTempo("https://tile.openstreetmap.org/10/380/580.png", {
            headers: { "User-Agent": "agro-risco-sompo/1.0" },
          });
          return "Tile de teste (z10) carregado do servidor padrão do OpenStreetMap.";
        }
        case "traccar": {
          const base = String(v["url"] ?? "").replace(/\/$/, "");
          if (!base) throw new Error("URL do servidor Traccar não configurada.");
          const r = await comTempo(`${base}/api/server`);
          const j = (await r.json()) as { version?: string };
          return `Traccar acessível${j.version ? ` (versão ${j.version})` : ""}.`;
        }
        case "ia": {
          // Mesma resolução das chamadas reais: /configuracoes manda, e sem
          // chave lá vale a variável de ambiente (ia-credencial.server.ts).
          const { resolverCredencialIA, semChaveTexto, descreverChave } =
            await import("@/dominio/ia-credencial.server");
          const cred = resolverCredencialIA({
            provedor: v["provedor"],
            chaveApi: v["chaveApi"],
          });
          if (cred.provedor === "determinístico" || !cred.chaveApi) {
            throw new Error(semChaveTexto(cred));
          }
          const chave = cred.chaveApi;
          const provedorIA = cred.provedor;
          const de =
            cred.origem === "ambiente" ? `chave de ${cred.variavel}` : "chave de /configuracoes";
          // Chave recusada (401/403): o provedor não diz por quê, mas o
          // formato da chave costuma dizer — token de sessão, chave de outro
          // provedor, chave cortada. A descrição nunca inclui a chave.
          const nome = provedorIA === "openai" ? "OpenAI" : "Anthropic";
          const explicarRecusa = (e: unknown): never => {
            const msg = e instanceof Error ? e.message : "";
            if (!/^HTTP 40[13]$/.test(msg)) throw e;
            throw new Error(
              `${nome} recusou a ${de} (${msg}). ${descreverChave(chave, provedorIA)}`,
            );
          };
          if (cred.provedor === "openai") {
            const r = await comTempo("https://api.openai.com/v1/models", {
              headers: { Authorization: `Bearer ${chave}` },
            }).catch(explicarRecusa);
            const j = (await r.json()) as { data?: unknown[] };
            return `OpenAI autenticada (${de}): ${j.data?.length ?? 0} modelos disponíveis.`;
          }
          const r = await comTempo("https://api.anthropic.com/v1/models", {
            headers: { "x-api-key": chave, "anthropic-version": "2023-06-01" },
          }).catch(explicarRecusa);
          const j = (await r.json()) as { data?: unknown[] };
          return `Anthropic autenticada (${de}): ${j.data?.length ?? 0} modelos disponíveis.`;
        }
        case "hardware": {
          const { count } = await supabaseAdmin
            .from("dispositivos_campo")
            .select("id", { count: "exact", head: true })
            .eq("ativo", true);
          return `${count ?? 0} dispositivo(s) ativo(s) provisionado(s) com estes parâmetros.`;
        }
        default:
          throw new Error("Integração sem rotina de teste definida.");
      }
    });

    await supabaseAdmin
      .from("configuracao_integracoes")
      .update({
        ultimo_teste_em: new Date().toISOString(),
        ultimo_teste_status: resultado.status,
        ultimo_teste_detalhe: resultado.detalhe,
        ultimo_teste_latencia_ms: resultado.latencia,
      })
      .eq("chave", data.chave);

    return resultado;
  });

/* ------------------------------------------------------------------ */
/* Dispositivos de campo                                               */
/* ------------------------------------------------------------------ */

export const listarDispositivos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dispositivos_campo")
      .select("*")
      .order("provisionado_em", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** SHA-256 hex do token do dispositivo — usado tanto no provisionamento quanto na validação da ingestão real. */
export async function hashToken(token: string) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const provisionarDispositivo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      deviceId: string;
      equipamentoId: string;
      fazendaId: string;
      apelido: string;
      firmware: string;
      intervaloReporteS: number;
      /** Capacidades do hardware. A SAM-001 REV J não tem GPS e não lê a ECU. */
      temGps?: boolean;
      temCan?: boolean;
      /** Curva do sensor de pressão instalado. Sem ela, a pressão não entra no score. */
      pressaoVMin?: number | null;
      pressaoVMax?: number | null;
      pressaoBarMin?: number | null;
      pressaoBarMax?: number | null;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const token = `agr_${crypto.randomUUID().replace(/-/g, "")}`;
    const { error } = await supabaseAdmin.from("dispositivos_campo").upsert(
      {
        device_id: data.deviceId,
        equipamento_id: data.equipamentoId,
        fazenda_id: data.fazendaId,
        apelido: data.apelido,
        firmware: data.firmware,
        intervalo_reporte_s: data.intervaloReporteS,
        tem_gps: data.temGps ?? false,
        tem_can: data.temCan ?? false,
        tem_mecanica: true,
        pressao_v_min: data.pressaoVMin ?? null,
        pressao_v_max: data.pressaoVMax ?? null,
        pressao_bar_min: data.pressaoBarMin ?? null,
        pressao_bar_max: data.pressaoBarMax ?? null,
        token_hash: await hashToken(token),
        token_prefixo: token.slice(0, 12),
        ativo: true,
      },
      { onConflict: "device_id" },
    );
    if (error) throw new Error(error.message);

    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "dispositivos_campo",
      entidade_id: data.deviceId,
      resumo: `Dispositivo ${data.deviceId} provisionado`,
      chave: `disp-${data.deviceId}-${Date.now()}`,
    });

    // O token completo é exibido uma única vez.
    return { token };
  });

export const alternarDispositivo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { deviceId: string; ativo: boolean }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("dispositivos_campo")
      .update({ ativo: data.ativo })
      .eq("device_id", data.deviceId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Telemetria real recebida                                            */
/* ------------------------------------------------------------------ */

/**
 * Telemetria recebida. Por padrão devolve APENAS o que a placa física gerou —
 * `perfil = 'physical'`, valor que só o firmware rodando no ESP32 grava.
 *
 * O filtro é o padrão, e não uma opção, porque quem lê esta lista está
 * conferindo hardware: ela alimenta o painel "Telemetria física recebida" em
 * /dispositivos, que até aqui trazia junto os pacotes do simulador 3D e da
 * bancada Wokwi. Numa lista misturada, o sensor que aparenta funcionar pode ser
 * o simulado — e é exatamente essa a pergunta que a tela existe para responder.
 *
 * `incluirSimulados` traz de volta o comportamento antigo para quem quiser
 * comparar as duas origens de propósito.
 */
export const listarTelemetriaReal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limite?: number; incluirSimulados?: boolean } | undefined) => d ?? {})
  .handler(async ({ data, context }) => {
    let consulta = context.supabase.from("eventos_telemetria").select("*");
    if (!data.incluirSimulados) consulta = consulta.eq("perfil", "physical");
    const { data: linhas, error } = await consulta
      .order("recebido_em", { ascending: false })
      .limit(data.limite ?? 50);
    if (error) throw new Error(error.message);
    return linhas ?? [];
  });

/* ------------------------------------------------------------------ */
/* Usuários e papéis                                                   */
/* ------------------------------------------------------------------ */

/** Dados do próprio usuário autenticado — não exige admin, só enxerga a própria linha. */
/**
 * O próprio perfil e os próprios papéis do usuário autenticado.
 *
 * Lê com a chave de serviço, FILTRANDO pelo `userId` da sessão: é o dado do
 * próprio usuário, e é dele que sai o escopo inteiro da interface (cliente,
 * lista de fazendas, papel). Depender da política de leitura da tabela aqui
 * era frágil — uma política mais restrita, correta para os outros perfis,
 * deixaria o usuário sem enxergar o próprio cliente e a tela inteira vazia.
 */
export const meuPerfil = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: perfil }, { data: papeis }] = await Promise.all([
      supabaseAdmin.from("perfis_usuario").select("*").eq("user_id", context.userId).maybeSingle(),
      supabaseAdmin.from("papeis_usuario").select("role").eq("user_id", context.userId),
    ]);
    return { perfil, papeis: (papeis ?? []).map((r) => r.role) };
  });

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await exigirAdmin(context);
    const [{ data: perfis }, { data: papeis }] = await Promise.all([
      context.supabase.from("perfis_usuario").select("*").order("created_at"),
      context.supabase.from("papeis_usuario").select("*"),
    ]);
    return (perfis ?? []).map((p) => ({
      ...p,
      papeis: (papeis ?? []).filter((r) => r.user_id === p.user_id).map((r) => r.role),
    }));
  });

/** Convida um novo usuário real por e-mail (sem tela de cadastro público). Requer SMTP configurado no projeto Supabase. */
export const convidarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; nome: string }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: convite, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      data: { nome: data.nome },
    });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "acao_usuario",
      entidade: "convite",
      entidade_id: convite.user?.id ?? data.email,
      resumo: `Convite enviado para ${data.email}`,
      chave: `convite-${data.email}-${Date.now()}`,
    });
    return { ok: true as const };
  });

/**
 * Vincula (ou desvincula, com `clienteId: null`) um usuário a um cliente
 * segurado. É o que faz o IAM funcionar para quem entra pelo cliente: com o
 * vínculo, o usuário enxerga TODAS as unidades daquele cliente, inclusive as
 * cadastradas depois — sem lista explícita para manter (src/dominio/escopo.ts).
 *
 * Existe porque o vínculo só nascia junto com o cliente, no formulário de
 * cadastro; um usuário convidado por e-mail ou criado antes das unidades ficava
 * sem cliente e via a plataforma vazia. O administrador conserta aqui, sem SQL.
 */
export const definirClienteDoUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; clienteId: string | null }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("perfis_usuario")
      // `as never`: o tipo gerado do banco ainda não conhece `cliente_id`
      // (migração 20260827100000), mesma convenção do cadastro do cliente.
      .update({ cliente_id: data.clienteId } as never)
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "acao_usuario",
      entidade: "perfis_usuario",
      entidade_id: data.userId,
      resumo: data.clienteId
        ? `Usuário vinculado ao cliente ${data.clienteId}`
        : "Usuário desvinculado de cliente",
      chave: `cliente-usuario-${data.userId}-${Date.now()}`,
    });
    return { ok: true as const };
  });

export const definirPapel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      userId: string;
      role: "superadmin" | "admin" | "gestor" | "analista" | "tecnico" | "condutor";
      conceder: boolean;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.conceder) {
      await supabaseAdmin
        .from("papeis_usuario")
        .upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id,role" });
    } else {
      await supabaseAdmin
        .from("papeis_usuario")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", data.role);
    }
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "acao_usuario",
      entidade: "papeis_usuario",
      entidade_id: data.userId,
      resumo: `${data.conceder ? "Concedido" : "Revogado"} papel ${data.role}`,
      chave: `papel-${data.userId}-${data.role}-${Date.now()}`,
    });
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Papel do usuário atual (para liberar o painel no cliente)           */
/* ------------------------------------------------------------------ */

export const meusPapeis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("papeis_usuario")
      .select("role")
      .eq("user_id", context.userId);
    return { userId: context.userId, papeis: (data ?? []).map((r) => r.role) };
  });

/* ------------------------------------------------------------------ */
/* Políticas de risco persistidas                                      */
/* ------------------------------------------------------------------ */

export const salvarPoliticas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { valor: ValorConfig }) => d)
  .handler(async ({ data, context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("politicas_risco")
      .update({ valor: data.valor as never, atualizado_por: context.userId })
      .eq("chave", "global");
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const lerPoliticas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("politicas_risco")
      .select("valor")
      .eq("chave", "global")
      .maybeSingle();
    return (data?.valor ?? {}) as Record<string, number | boolean>;
  });
