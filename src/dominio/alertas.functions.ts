/**
 * Alertas reais (tabela `alertas_campo`, gerada pela ingestão física em
 * /api/public/telemetria) — distintos dos alertas simulados que vivem em
 * memória no motor (src/dominio/motor.ts). Mesmo grant já concedido na
 * migração original (`SELECT, UPDATE ... TO authenticated`), então usa o
 * cliente escopado por RLS do usuário (`context.supabase`), sem exigir
 * admin — mesma régua do `atualizarAlerta()` simulado.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listarAlertasReais = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limite?: number } | undefined) => d ?? {})
  .handler(async ({ data, context }) => {
    const { data: linhas, error } = await context.supabase
      .from("alertas_campo")
      .select("*")
      .order("criado_em", { ascending: false })
      .limit(data.limite ?? 100);
    if (error) throw new Error(error.message);
    return linhas ?? [];
  });

export const atualizarAlertaReal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; estado: string; classificacao?: string | null }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("alertas_campo")
      .update({
        estado: data.estado,
        ...(data.classificacao !== undefined ? { classificacao: data.classificacao } : {}),
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
