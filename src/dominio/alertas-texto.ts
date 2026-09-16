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

/** Remove " · água N m" de um contexto gravado antes da mudança. */
export function contextoParaTela(contexto: string): string {
  return contexto.replace(/\s*·\s*água\s+\d+(?:[.,]\d+)?\s*m\b/gi, "").trim();
}
