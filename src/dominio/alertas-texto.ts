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
 * AS DUAS UMIDADES
 * O modelo tem duas variáveis de umidade, de origens diferentes: a do SOLO, que
 * é ESTIMADA pelo modelo de clima (Open-Meteo, na sede da unidade — a placa não
 * tem sonda de solo), e a do AR, que o DHT22 da placa mede. Os rótulos já se
 * chamaram "Umidade do solo" e "Umidade do ar"; por um dia os dois se chamaram
 * "Umidade do ar"; e por um commit levaram "(clima)" e "(placa)". O título e o
 * contexto dos alertas guardam o rótulo da época em que nasceram, então a
 * correção é feita na hora de mostrar, como a da água: o dado gravado fica
 * intacto e toda tela lê os nomes de hoje.
 */
export const ROTULO_UMIDADE_SOLO = "Umidade do solo estimada";
export const ROTULO_UMIDADE_AR = "Umidade do ar";

/** Qualquer variante já gravada: sem marca, "estimada", "(clima)" ou "(placa)". */
const UMIDADE = /Umidade do (solo|ar)( estimada| \((?:clima|placa)\))?/g;

/**
 * Traz o nome das umidades de um alerta já gravado para os rótulos de hoje.
 * Para saber QUAL das duas é um "do ar" sem marca (do dia em que as duas se
 * chamaram assim), usa o próprio contexto: a ingestão grava
 * "<driver> <valor> % · solo <umidade do solo>%", e quando o valor do driver é
 * o mesmo da umidade do solo, o driver É a umidade do solo.
 */
export function umidadesParaTela(
  titulo: string,
  contexto: string,
): { titulo: string; contexto: string } {
  const fala = /Umidade do (?:solo|ar)/;
  if (!fala.test(titulo) && !fala.test(contexto)) return { titulo, contexto };

  const m = contexto.match(
    /Umidade do (solo|ar)(?: estimada| \((?:clima|placa)\))? (-?[\d.,]+) % · solo (-?[\d.,]+)%/,
  );
  const numero = (t: string) => Number(t.replace(",", "."));
  const arSemMarcaEhSolo = !!m && m[1] === "ar" && numero(m[2]!) === numero(m[3]!);

  const trocar = (texto: string) =>
    texto.replace(UMIDADE, (_tudo, qual: string, marca: string | undefined) => {
      if (qual === "solo" || marca === " (clima)") return ROTULO_UMIDADE_SOLO;
      if (marca === " (placa)") return ROTULO_UMIDADE_AR;
      return arSemMarcaEhSolo ? ROTULO_UMIDADE_SOLO : ROTULO_UMIDADE_AR;
    });
  return { titulo: trocar(titulo), contexto: trocar(contexto) };
}

/** Remove " · água N m" de um contexto gravado antes da mudança. */
export function contextoParaTela(contexto: string): string {
  return contexto.replace(/\s*·\s*água\s+\d+(?:[.,]\d+)?\s*m\b/gi, "").trim();
}
