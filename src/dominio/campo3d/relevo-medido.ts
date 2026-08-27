/**
 * Relevo medido PELA MÁQUINA — o refinamento honesto do gêmeo digital.
 *
 * A ideia (do próprio operador do produto): cada pacote de telemetria real
 * traz a altitude do GPS. Onde o trator passa, existe uma medição de campo do
 * relevo — mais fiel que o MDE aberto de ~30 m exatamente nos lugares que
 * importam, que são os carreadores e talhões onde a máquina trabalha.
 *
 * O CUIDADO QUE FAZ ISSO SER MEDIÇÃO E NÃO RUÍDO
 * Altitude de GPS tem dois defeitos conhecidos: um viés sistemático (altura
 * elipsoidal × ortométrica — a ondulação do geoide no Brasil vale vários
 * metros — somado ao viés do receptor) e picos ocasionais. Os dois são
 * tratados:
 *
 *  1. O VIÉS sai pela mediana: `mediana(altGPS − altMDE)` sobre todas as
 *     medições é o deslocamento sistemático, e é subtraído inteiro. Sobra o
 *     RESIDUAL local — a forma do terreno que o MDE alisou.
 *  2. Os PICOS saem por teto: residual além de ±6 m é descartado (GPS ruim,
 *     não morro), e a correção aplicada satura em ±4 m.
 *
 * O residual é espalhado na grade por média ponderada pela distância
 * (peso gaussiano, alcance ~35 m): a correção vale onde a máquina passou e
 * morre suavemente longe do rastro — longe dele, o MDE continua mandando.
 *
 * Só entra pacote REAL (nunca `simulado` — a altitude do simulador é derivada
 * DA grade, refinaria em círculo), com fix válido e sem fallback de posição.
 */

export interface MedicaoAltitude {
  /** Posição local (m), origem no centro do campo. */
  x: number;
  z: number;
  /** Altitude GPS absoluta (m). */
  altitudeM: number;
}

export interface ResultadoRefino {
  /** Grade refinada (res*res, relativa à cota média original). */
  alturas: Float32Array;
  /** Quantas medições passaram nos filtros e entraram na conta. */
  pontosUsados: number;
  /** Viés sistemático removido (mediana GPS − MDE), em metros. */
  viesM: number;
  /** Maior correção local aplicada, em metros (absoluto). */
  maiorAjusteM: number;
}

const ALCANCE_M = 35;
const RESIDUAL_DESCARTE_M = 6;
const CORRECAO_TETO_M = 4;

export function refinarGradePorMedicoes(
  alturas: Float32Array,
  res: number,
  ladoM: number,
  cotaMediaM: number,
  medicoes: MedicaoAltitude[],
): ResultadoRefino | null {
  const metade = ladoM / 2;
  const passo = ladoM / (res - 1);

  const alturaNa = (x: number, z: number): number => {
    const fx = (x + metade) / passo;
    const fz = (z + metade) / passo;
    const ix = Math.max(0, Math.min(res - 2, Math.floor(fx)));
    const iz = Math.max(0, Math.min(res - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));
    const h00 = alturas[iz * res + ix]!;
    const h10 = alturas[iz * res + ix + 1]!;
    const h01 = alturas[(iz + 1) * res + ix]!;
    const h11 = alturas[(iz + 1) * res + ix + 1]!;
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };

  /* ---- 1. dentro do campo e com diferença calculável ---- */
  const dentro = medicoes.filter(
    (m) => Math.abs(m.x) <= metade && Math.abs(m.z) <= metade && Number.isFinite(m.altitudeM),
  );
  if (dentro.length < 8) return null; // pouca medição = mais ruído que forma

  /* ---- 2. viés sistemático pela mediana ---- */
  const diferencas = dentro
    .map((m) => m.altitudeM - (cotaMediaM + alturaNa(m.x, m.z)))
    .sort((a, b) => a - b);
  const viesM = diferencas[Math.floor(diferencas.length / 2)]!;

  /* ---- 3. residuais locais, sem os picos ---- */
  const pontos: Array<{ x: number; z: number; residual: number }> = [];
  for (const m of dentro) {
    const residual = m.altitudeM - (cotaMediaM + alturaNa(m.x, m.z)) - viesM;
    if (Math.abs(residual) > RESIDUAL_DESCARTE_M) continue;
    pontos.push({
      x: m.x,
      z: m.z,
      residual: Math.max(-CORRECAO_TETO_M, Math.min(CORRECAO_TETO_M, residual)),
    });
  }
  if (pontos.length < 8) return null;

  /* ---- 4. espalhar por peso gaussiano, célula a célula ---- */
  // Indexa as medições numa grade grossa para não varrer todas por célula.
  const celulaIndice = ALCANCE_M;
  const balde = new Map<string, typeof pontos>();
  for (const p of pontos) {
    const chave = `${Math.floor(p.x / celulaIndice)},${Math.floor(p.z / celulaIndice)}`;
    const lista = balde.get(chave);
    if (lista) lista.push(p);
    else balde.set(chave, [p]);
  }

  const refinada = Float32Array.from(alturas);
  const sigma2 = (ALCANCE_M / 2) ** 2;
  let maiorAjusteM = 0;
  for (let iz = 0; iz < res; iz++) {
    const z = -metade + iz * passo;
    for (let ix = 0; ix < res; ix++) {
      const x = -metade + ix * passo;
      let somaPeso = 0;
      let somaResidual = 0;
      const bx = Math.floor(x / celulaIndice);
      const bz = Math.floor(z / celulaIndice);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const vizinhos = balde.get(`${bx + dx},${bz + dz}`);
          if (!vizinhos) continue;
          for (const p of vizinhos) {
            const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d2 > ALCANCE_M * ALCANCE_M) continue;
            const peso = Math.exp(-d2 / (2 * sigma2));
            somaPeso += peso;
            somaResidual += peso * p.residual;
          }
        }
      }
      if (somaPeso < 0.05) continue; // longe do rastro: o MDE continua mandando
      // Confiança cresce com a densidade de medições no entorno.
      const confianca = Math.min(1, somaPeso / 2);
      const ajuste = (somaResidual / somaPeso) * confianca;
      refinada[iz * res + ix] = alturas[iz * res + ix]! + ajuste;
      if (Math.abs(ajuste) > maiorAjusteM) maiorAjusteM = Math.abs(ajuste);
    }
  }

  return { alturas: refinada, pontosUsados: pontos.length, viesM, maiorAjusteM };
}
