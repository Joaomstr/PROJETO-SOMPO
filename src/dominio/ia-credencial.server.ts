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
