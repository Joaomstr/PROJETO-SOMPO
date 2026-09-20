/**
 * Texto de alerta para a tela.
 *
 * A distância de água saiu do produto: a busca de corpos d'água nunca chegou a
 * funcionar em campo, e o número que sobrava — "água 999 m", o valor neutro de
 * "nenhum corpo d'água conhecido" — só confundia quem lia. A ingestão não grava
 * mais esse trecho no contexto do alerta, mas os alertas já gravados o carregam
 * para sempre. Em vez de reescrever o banco, a tela (e a mensagem de WhatsApp)
 * tiram o trecho na hora de mostrar. O dado gravado fica intacto.
 */

/**
 * A UMIDADE DO SOLO SAIU DO PRODUTO
 * A plataforma não mede umidade do solo (a placa não tem sonda); o número vinha
 * de uma estimativa do modelo de clima e deixou o modelo de risco em
 * 20/09/2026. Os alertas já gravados, porém, carregam o que se escrevia na
 * época: o driver "Umidade do solo" no título e no contexto (que por um dia se
 * chamou "Umidade do ar", e por dois commits levou "(clima)" ou "estimada"), e
 * o trecho " · solo N%" em todo contexto. Como com a água, a correção é feita
 * na hora de mostrar: o dado gravado fica intacto, e nenhuma tela fala de uma
 * variável que o produto não tem mais.
 *
 * A umidade que fica é a do AR, medida pelo DHT22 da placa — sempre com este
 * nome, qualquer que seja a variante gravada.
 */
export const ROTULO_UMIDADE_AR = "Umidade do ar";

const VARIANTE = "(?: estimada| \\((?:clima|placa)\\))?";
/** "<driver de umidade> <valor> % · solo <N>%", como a ingestão gravava. */
const DRIVER_NO_CONTEXTO = new RegExp(
  `Umidade do (solo|ar)(${VARIANTE}) (-?[\\d.,]+) % · solo (-?[\\d.,]+)%`,
);

/**
 * Traz título e contexto de um alerta já gravado para o produto de hoje:
 *  - se o driver era a umidade do SOLO, ele some do título e do contexto;
 *  - se era a umidade do AR, fica "Umidade do ar", sem marca;
 *  - o trecho " · solo N%" some de qualquer contexto.
 *
 * Para saber qual das duas é um "Umidade do ar" sem marca (do dia em que as
 * duas se chamaram assim), usa o próprio contexto: quando o valor do driver é
 * o mesmo do "solo N%", o driver ERA a umidade do solo.
 */
export function umidadesParaTela(
  titulo: string,
  contexto: string,
): { titulo: string; contexto: string } {
  const semSolo = (c: string) =>
    c
      .replace(/\s*·\s*solo\s+-?[\d.,]+\s*%/gi, "")
      .replace(/\s*·\s*$/, "")
      .trim();
  if (!/Umidade do (?:solo|ar)/.test(titulo) && !/Umidade do (?:solo|ar)/.test(contexto)) {
    return { titulo, contexto: semSolo(contexto) };
  }

  const m = contexto.match(DRIVER_NO_CONTEXTO);
  const numero = (t: string) => Number(t.replace(",", "."));
  const marca = m?.[2] ?? "";
  const eraSolo = m
    ? m[1] === "solo" || marca === " (clima)" || (marca === "" && numero(m[3]!) === numero(m[4]!))
    : /Umidade do solo/.test(titulo) || /Umidade do solo/.test(contexto);

  const umidade = new RegExp(`Umidade do (?:solo|ar)${VARIANTE}`, "g");
  if (eraSolo) {
    return {
      // "TR-01 em risco alto · Umidade do solo" → "TR-01 em risco alto"
      titulo: titulo
        .replace(new RegExp(`\\s*·\\s*Umidade do (?:solo|ar)${VARIANTE}`, "g"), "")
        .trim(),
      // "… · Umidade do solo 47.3 % · solo 47.3%" → "…"
      contexto: semSolo(
        contexto.replace(
          new RegExp(`\\s*·?\\s*Umidade do (?:solo|ar)${VARIANTE} -?[\\d.,]+ %`, "g"),
          "",
        ),
      ),
    };
  }
  return {
    titulo: titulo.replace(umidade, ROTULO_UMIDADE_AR),
    contexto: semSolo(contexto.replace(umidade, ROTULO_UMIDADE_AR)),
  };
}

/** Remove " · água N m" e " · solo N%" de um contexto gravado antes das mudanças. */
export function contextoParaTela(contexto: string): string {
  return contexto
    .replace(/\s*·\s*água\s+\d+(?:[.,]\d+)?\s*m\b/gi, "")
    .replace(/\s*·\s*solo\s+-?[\d.,]+\s*%/gi, "")
    .trim();
}
