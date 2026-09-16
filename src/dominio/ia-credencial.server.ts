/**
 * De onde vem a chave da IA generativa.
 *
 * A configuração de /configuracoes (tabela `configuracao_integracoes`, chave
 * "ia") manda: provedor e chave gravados lá são usados como estão. Quando o
 * banco não tem chave — ou não tem provedor escolhido — vale a variável de
 * ambiente da Vercel: `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`. Assim a chave
 * pode viver onde o operador preferir, e trocar a chave na Vercel funciona sem
 * editar o banco. Para desligar a IA de vez, o cartão em /configuracoes tem o
 * interruptor "ativo" — ele vale antes de qualquer chave.
 *
 * Só roda no servidor: lê `process.env` e nunca é importado pelo navegador.
 */
export type ProvedorIA = "openai" | "anthropic";

export interface CredencialIA {
  provedor: ProvedorIA | "determinístico";
  chaveApi: string | null;
  /** Onde a chave foi encontrada — ou null quando não há chave. */
  origem: "configuracoes" | "ambiente" | null;
  /** A variável de ambiente que atenderia este provedor. */
  variavel: string;
}

const VARIAVEL: Record<ProvedorIA, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
};

function limpa(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function resolverCredencialIA(
  cfg: { provedor?: unknown; chaveApi?: unknown },
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): CredencialIA {
  const doBanco = limpa(cfg.chaveApi);
  let provedor: ProvedorIA | null =
    cfg.provedor === "openai" || cfg.provedor === "anthropic" ? cfg.provedor : null;

  if (!provedor) {
    // Sem provedor escolhido no banco: a chave presente no ambiente decide.
    if (limpa(env[VARIAVEL.anthropic])) provedor = "anthropic";
    else if (limpa(env[VARIAVEL.openai])) provedor = "openai";
    else {
      return {
        provedor: "determinístico",
        chaveApi: null,
        origem: null,
        variavel: VARIAVEL.anthropic,
      };
    }
  }

  if (doBanco) {
    return { provedor, chaveApi: doBanco, origem: "configuracoes", variavel: VARIAVEL[provedor] };
  }
  const doAmbiente = limpa(env[VARIAVEL[provedor]]);
  return {
    provedor,
    chaveApi: doAmbiente || null,
    origem: doAmbiente ? "ambiente" : null,
    variavel: VARIAVEL[provedor],
  };
}

/**
 * Descreve a chave SEM revelá-la — só o tipo, pelo prefixo, e o tamanho.
 *
 * É o que o "Testar" mostra quando o provedor recusa a chave: um 401 seco não
 * diz se o operador colou um token de sessão do Claude Code, uma chave da
 * OpenAI no provedor errado ou uma chave cortada no meio. O prefixo diz.
 */
export function descreverChave(chave: string, provedor: ProvedorIA): string {
  const n = chave.length;
  const tamanho = `Ela tem ${n} caracteres.`;
  if (provedor === "anthropic") {
    if (chave.startsWith("sk-ant-api")) {
      return (
        `A chave gravada tem o formato de chave de API da Anthropic (sk-ant-api…). ${tamanho} ` +
        "O normal é cerca de 108. Se está inteira, confira em console.anthropic.com → API Keys " +
        "se ela ainda existe e se a organização dela tem crédito ativo."
      );
    }
    if (chave.startsWith("sk-ant-oat")) {
      return (
        "A chave gravada é um token de sessão do Claude Code (sk-ant-oat…), que não vale na API. " +
        "Gere uma chave em console.anthropic.com → API Keys: ela começa com sk-ant-api03-."
      );
    }
    if (chave.startsWith("sk-ant-admin")) {
      return (
        "A chave gravada é uma Admin Key da Anthropic (sk-ant-admin…), que administra a " +
        "organização e não chama modelos. Gere uma chave comum em console.anthropic.com → API Keys."
      );
    }
    if (chave.startsWith("sk-")) {
      return (
        "A chave gravada não tem o formato da Anthropic (sk-ant-api03-…) — parece ser de outro " +
        `provedor, como a OpenAI. ${tamanho}`
      );
    }
    return (
      "A chave gravada não tem o formato de uma chave da Anthropic (sk-ant-api03-…, cerca de " +
      `108 caracteres). ${tamanho} Confira se a chave foi colada inteira.`
    );
  }
  if (chave.startsWith("sk-ant-")) {
    return (
      "A chave gravada é da Anthropic (sk-ant-…), não da OpenAI. Troque o provedor para " +
      "Anthropic ou cole uma chave da OpenAI (sk-proj-… ou sk-…)."
    );
  }
  if (chave.startsWith("sk-")) {
    return (
      `A chave gravada tem o formato da OpenAI. ${tamanho} Confira em platform.openai.com → ` +
      "API keys se ela ainda existe e se o projeto tem crédito."
    );
  }
  return `A chave gravada não tem o formato da OpenAI (sk-…). ${tamanho} Confira se foi colada inteira.`;
}

/** Texto único para "não há chave", usado pelas telas e pelos fallbacks. */
export function semChaveTexto(cred: CredencialIA): string {
  if (cred.provedor === "determinístico") {
    return (
      "Nenhum provedor de IA generativa configurado. Escolha OpenAI ou Anthropic, com chave " +
      "própria, em /configuracoes → Provedores de IA — ou defina ANTHROPIC_API_KEY (ou " +
      "OPENAI_API_KEY) nas variáveis de ambiente."
    );
  }
  return (
    `Nenhuma chave de API cadastrada para ${cred.provedor}. Cole em /configuracoes → ` +
    `Provedores de IA ou defina ${cred.variavel} nas variáveis de ambiente.`
  );
}
