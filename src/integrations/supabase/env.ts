/**
 * Resolução das variáveis de ambiente do Supabase.
 *
 * Por que este arquivo existe: cada forma de conectar o Supabase batiza as
 * mesmas três informações com nomes diferentes. O scaffold da Lovable grava
 * `SUPABASE_PUBLISHABLE_KEY`; a integração nativa da Vercel grava
 * `SUPABASE_ANON_KEY` (e às vezes só a variante `NEXT_PUBLIC_*`). Fixar um
 * único nome fazia o app quebrar com a mensagem "variável ausente" mesmo com
 * a integração corretamente conectada — o problema era de nomenclatura, não
 * de configuração.
 *
 * Aqui aceitamos qualquer um dos nomes usuais, na ordem de preferência, e
 * quando nada é encontrado devolvemos um diagnóstico que diz **quais nomes
 * existem** no ambiente (apenas os nomes, nunca os valores) — sem isso, achar
 * o nome certo vira adivinhação a cada deploy.
 */

const NOMES_URL = [
  "SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "VITE_SUPABASE_URL",
  "SUPABASE_NEXT_PUBLIC_SUPABASE_URL",
] as const;

/**
 * Chave pública (anon/publishable). É a que pode ir para o navegador — nunca
 * confundir com a service role, que fica só no servidor.
 */
const NOMES_CHAVE_PUBLICA = [
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

const NOMES_SERVICE_ROLE = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY"] as const;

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

/**
 * Nomes de variáveis relacionadas ao Supabase presentes no ambiente.
 * Só os NOMES — valor de variável nunca sai daqui. Serve para a mensagem de
 * erro dizer "achei SUPABASE_ANON_KEY, esperava SUPABASE_PUBLISHABLE_KEY"
 * em vez de só "faltou variável".
 */
export function nomesDisponiveis(fonte: Record<string, string | undefined>): string[] {
  return Object.keys(fonte)
    .filter((n) => /^(VITE_)?(NEXT_PUBLIC_)?(SUPABASE|POSTGRES)/.test(n))
    .sort();
}

export interface ConfigSupabase {
  url: string;
  chavePublica: string;
}

export function resolverConfigPublica(fonte: Record<string, string | undefined>): ConfigSupabase {
  const url = primeiroDefinido(NOMES_URL, fonte);
  const chavePublica = primeiroDefinido(NOMES_CHAVE_PUBLICA, fonte);
  if (!url || !chavePublica) {
    throw new Error(descreverFalta({ url, chavePublica }, fonte));
  }
  return { url, chavePublica };
}

export function resolverConfigServico(fonte: Record<string, string | undefined>): {
  url: string;
  serviceRole: string;
} {
  const url = primeiroDefinido(NOMES_URL, fonte);
  const serviceRole = primeiroDefinido(NOMES_SERVICE_ROLE, fonte);
  if (!url || !serviceRole) {
    throw new Error(descreverFalta({ url, serviceRole }, fonte));
  }
  return { url, serviceRole };
}

function descreverFalta(
  encontrado: {
    url?: string | undefined;
    chavePublica?: string | undefined;
    serviceRole?: string | undefined;
  },
  fonte: Record<string, string | undefined>,
): string {
  const faltando: string[] = [];
  if (!encontrado.url) faltando.push(`URL do projeto (aceita: ${NOMES_URL.join(", ")})`);
  if ("chavePublica" in encontrado && !encontrado.chavePublica) {
    faltando.push(`chave pública (aceita: ${NOMES_CHAVE_PUBLICA.join(", ")})`);
  }
  if ("serviceRole" in encontrado && !encontrado.serviceRole) {
    faltando.push(`service role (aceita: ${NOMES_SERVICE_ROLE.join(", ")})`);
  }
  const presentes = nomesDisponiveis(fonte);
  return (
    `Supabase não configurado. Faltando: ${faltando.join(" | ")}. ` +
    `Variáveis relacionadas presentes neste ambiente: ${presentes.length ? presentes.join(", ") : "nenhuma"}.`
  );
}
