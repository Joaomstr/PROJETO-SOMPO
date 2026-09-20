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
 * vem do modelo de clima (Open-Meteo, na sede da unidade), e a do AR, que o
 * DHT22 da placa mede. Os rótulos já se chamaram "Umidade do solo" e "Umidade
 * do ar" — e, por um dia, os dois se chamaram "Umidade do ar". O título e o
 * contexto dos alertas guardam o rótulo da época em que nasceram, então a
 * correção é feita na hora de mostrar, como a da água: o dado gravado fica
 * intacto e toda tela lê o nome com a origem.
 */
export const ROTULO_UMIDADE_SOLO = "Umidade do solo (clima)";
export const ROTULO_UMIDADE_AR = "Umidade do ar (placa)";

/** "Umidade do solo|ar" ainda sem a origem entre parênteses. */
const UMIDADE_SEM_ORIGEM = /Umidade do (?:solo|ar)(?! \()/g;

/**
 * Põe a origem no nome da umidade de um alerta já gravado. Para saber QUAL das
 * duas é (no dia em que as duas se chamaram "do ar"), usa o próprio contexto: a
 * ingestão grava "<driver> <valor> % · solo <umidade do solo>%", e quando o
 * valor do driver é o mesmo da umidade do solo, o driver É a umidade do solo.
 */
export function umidadesParaTela(
  titulo: string,
  contexto: string,
): { titulo: string; contexto: string } {
  const temNoTitulo = titulo.search(UMIDADE_SEM_ORIGEM) >= 0;
  const temNoContexto = contexto.search(UMIDADE_SEM_ORIGEM) >= 0;
  if (!temNoTitulo && !temNoContexto) return { titulo, contexto };

  const m = contexto.match(
    /Umidade do (solo|ar)(?: \((?:clima|placa)\))? (-?[\d.,]+) % · solo (-?[\d.,]+)%/,
  );
  const numero = (s: string) => Number(s.replace(",", "."));
  const ehSolo = m
    ? m[1] === "solo" || numero(m[2]!) === numero(m[3]!)
    : /Umidade do solo/.test(titulo) || /Umidade do solo/.test(contexto);
  const rotulo = ehSolo ? ROTULO_UMIDADE_SOLO : ROTULO_UMIDADE_AR;
  return {
    titulo: titulo.replace(UMIDADE_SEM_ORIGEM, rotulo),
    contexto: contexto.replace(UMIDADE_SEM_ORIGEM, rotulo),
  };
}

/** Remove " · água N m" de um contexto gravado antes da mudança. */
export function contextoParaTela(contexto: string): string {
  return contexto.replace(/\s*·\s*água\s+\d+(?:[.,]\d+)?\s*m\b/gi, "").trim();
}
