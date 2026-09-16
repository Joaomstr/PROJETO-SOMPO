/**
 * Aviso de alerta novo para automações externas (n8n, Chatwoot, WhatsApp).
 *
 * Quando a ingestão grava uma linha em `alertas_campo`, a plataforma faz um
 * POST para a URL em `WEBHOOK_ALERTAS_URL` com o mesmo formato que o Database
 * Webhook do Supabase usaria (`{ type, table, schema, record }`). Assim o fluxo
 * do n8n é um só, receba ele daqui ou direto do banco.
 *
 * É um aviso, não uma dependência: sem a variável nada é enviado; com a URL
 * fora do ar a ingestão segue normalmente e o erro só vai para o log. O envio
 * é aguardado (com limite curto) porque em função serverless o processo pode
 * ser congelado assim que a resposta sai — um `fetch` solto sem `await` nem
 * sempre chega ao destino.
 *
 * Só roda no servidor: lê `process.env` e nunca é importado pelo navegador.
 */
import type { Tables } from "@/integrations/supabase/types";

export type LinhaAlertaCampo = Tables<"alertas_campo">;

/** Nomes aceitos para a URL do webhook, em ordem de preferência. */
const NOMES_URL = ["WEBHOOK_ALERTAS_URL", "N8N_WEBHOOK_ALERTAS_URL"] as const;
/** Segredo opcional: vai em `Authorization: Bearer …` para o n8n conferir (Header Auth). */
const NOMES_TOKEN = ["WEBHOOK_ALERTAS_TOKEN", "N8N_WEBHOOK_ALERTAS_TOKEN"] as const;
/** O n8n responde na hora quando o Webhook está em "Immediately"; mais que isso é rede ruim. */
export const TEMPO_LIMITE_WEBHOOK_MS = 4000;

export type ResultadoWebhook = "enviado" | "sem_url" | "falhou";

/** Corpo do POST — espelha o Database Webhook do Supabase para o fluxo ser o mesmo. */
export interface PayloadWebhookAlerta {
  type: "INSERT";
  table: "alertas_campo";
  schema: "public";
  record: LinhaAlertaCampo;
  old_record: null;
}

function primeiroDefinido(
  nomes: readonly string[],
  fonte: Record<string, string | undefined>,
): string | undefined {
  for (const nome of nomes) {
    const valor = fonte[nome];
    if (valor && valor.trim().length > 0) return valor.trim();
  }
  return undefined;
}

/** URL configurada, ou `null` quando a automação está desligada. Aceita só http(s). */
export function urlWebhookAlertas(
  fonte: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string | null {
  const url = primeiroDefinido(NOMES_URL, fonte);
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    console.error(`[webhook-alertas] URL inválida em ${NOMES_URL[0]}; aviso desligado.`);
    return null;
  }
}

export function montarPayloadWebhookAlerta(record: LinhaAlertaCampo): PayloadWebhookAlerta {
  return { type: "INSERT", table: "alertas_campo", schema: "public", record, old_record: null };
}

/**
 * Envia o alerta recém-gravado. Nunca lança: a ingestão não pode falhar por
 * causa de uma automação. Devolve o que aconteceu para quem quiser registrar.
 */
export async function avisarWebhookAlerta(
  record: LinhaAlertaCampo | null | undefined,
  fonte: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): Promise<ResultadoWebhook> {
  if (!record) return "sem_url";
  const url = urlWebhookAlertas(fonte);
  if (!url) return "sem_url";

  const cabecalhos: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "agro-risco/alertas-webhook",
  };
  const token = primeiroDefinido(NOMES_TOKEN, fonte);
  if (token) cabecalhos["Authorization"] = `Bearer ${token}`;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE_WEBHOOK_MS);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: cabecalhos,
      body: JSON.stringify(montarPayloadWebhookAlerta(record)),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      // Só o status: o corpo pode ecoar o payload e não queremos alerta duplicado no log.
      console.error(`[webhook-alertas] destino respondeu ${r.status} para o alerta ${record.id}`);
      return "falhou";
    }
    return "enviado";
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    console.error(`[webhook-alertas] falha ao avisar o alerta ${record.id}: ${motivo}`);
    return "falhou";
  } finally {
    clearTimeout(t);
  }
}
