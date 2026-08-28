/**
 * Classificação de cobertura do solo a partir da IMAGEM de satélite: onde a
 * fotografia mostra mata fechada nascem árvores 3D, onde mostra telhado nasce
 * uma construção, onde mostra água escura nasce lâmina d'água — cada volume
 * NO PONTO em que a imagem o mostra.
 *
 * É heurística de COR, e assume isso: verde escuro denso = copa de árvore,
 * pixel claro e acinzentado (ou terracota) = telhado, pixel escuro azulado =
 * água. Funciona bem em imagem rural de 0,5–1 m/pixel; erra em sombra de
 * nuvem e asfalto — por isso o resultado alimenta SÓ a cena. Física, sensores
 * e modelo de risco nunca leem esta classificação.
 *
 * A convenção de eixos segue a grade de alturas: célula [iz][ix] cobre
 * x = -metade + ix·célula, z = -metade + iz·célula (+z = norte). A amostra da
 * imagem vem com a linha 0 no NORTE, então a linha `r` da imagem vira
 * iz = res - 1 - r.
 */
import type { CoberturaCampo, TexturaSatelite } from "./terreno";
import type { DeteccaoIA } from "./cobertura-ia.functions";

/** Jitter determinístico por célula — mesma floresta em toda sessão. */
function hashCelula(ix: number, iz: number, semente: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7 + semente * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

const ARVORES_MAXIMO = 20000;
const CONSTRUCOES_MAXIMO = 60;
const AGUA_MAXIMO = 5000;

export function montarCobertura(foto: TexturaSatelite, origem: string): CoberturaCampo | null {
  const amostra = foto.celulas;
  if (!amostra) return null;
  const res = amostra.res;
  const rgba = amostra.rgba;
  const ladoM = foto.ladoM;
  const celulaM = ladoM / res;
  const metade = ladoM / 2;

  const classes = new Uint8Array(res * res);

  /* ---- 1. classe por célula, direto da cor ---- */
  for (let r = 0; r < res; r++) {
    const iz = res - 1 - r; // linha 0 da imagem = norte = +z
    for (let ix = 0; ix < res; ix++) {
      const p = (r * res + ix) * 4;
      const vr = rgba[p]!;
      const vg = rgba[p + 1]!;
      const vb = rgba[p + 2]!;
      const brilho = (vr + vg + vb) / 3;

      let classe = 0;
      // Água: escura SEM verde dominante (sombra de copa é escura mas puxa o
      // verde) e sem vermelho acima do azul (solo escuro puxa o vermelho).
      if (brilho < 56 && vg < vr + 5 && vb > vr - 8) classe = 3;
      else if (vb > vg + 10 && vb > 82 && brilho < 120) classe = 3;
      // Mata: verde dominante e ESCURO — copa fechada. Pasto/lavoura são
      // verdes claros e ficam de fora (viram só textura do chão).
      else if (vg > vr + 6 && vg > vb + 14 && brilho < 96) classe = 1;
      else if (vg > vr + 14 && vg > vb + 22 && brilho < 118) classe = 1;
      else if (vg > vr + 18 && vg > vb + 26 && brilho < 138) classe = 1;
      // Telhado: claro e quase sem saturação, ou terracota.
      else if (
        (brilho > 168 && Math.abs(vr - vg) < 26 && Math.abs(vg - vb) < 30) ||
        (vr > 148 && vr > vg + 34 && vg > vb - 8 && brilho > 92)
      ) {
        classe = 2;
      }
      classes[iz * res + ix] = classe;
    }
  }

  /* ---- 1b. água só em mancha contígua: rio e açude são contínuos ---- */
  // Sombra de árvore e mancha de solo escuro salpicam células isoladas;
  // exige componente conexo de pelo menos 6 células (~300 m² em campo de
  // 2 km) para a célula continuar sendo água.
  {
    const visto = new Uint8Array(res * res);
    for (let i0 = 0; i0 < classes.length; i0++) {
      if (classes[i0] !== 3 || visto[i0]) continue;
      const componente = [i0];
      const fila = [i0];
      visto[i0] = 1;
      while (fila.length) {
        const atual = fila.pop()!;
        const ax = atual % res;
        const az = Math.floor(atual / res);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = ax + dx;
          const nz = az + dz;
          if (nx < 0 || nz < 0 || nx >= res || nz >= res) continue;
          const ni = nz * res + nx;
          if (classes[ni] === 3 && !visto[ni]) {
            visto[ni] = 1;
            componente.push(ni);
            fila.push(ni);
          }
        }
      }
      if (componente.length < 6) for (const i of componente) classes[i] = 0;
    }
  }

  /* ---- 2. limpeza: telhado isolado é ruído, não casa ---- */
  // Uma casa em célula de ~2–7 m ocupa um bloco; um único pixel claro no meio
  // do talhão é palha, pedra ou carro. Exige pelo menos um vizinho da mesma
  // classe.
  const limpo = Uint8Array.from(classes);
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      if (classes[iz * res + ix] !== 2) continue;
      let vizinhos = 0;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = ix + dx;
        const nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= res || nz >= res) continue;
        if (classes[nz * res + nx] === 2) vizinhos++;
      }
      if (!vizinhos) limpo[iz * res + ix] = 0;
    }
  }

  /* ---- 3. árvores: 1–2 por célula de mata, com jitter determinístico ---- */
  const arvores: CoberturaCampo["arvores"] = [];
  // Passo adaptativo: floresta grande demais para o teto → rareia por stride.
  let celulasMata = 0;
  for (let i = 0; i < limpo.length; i++) if (limpo[i] === 1) celulasMata++;
  const porCelula = celulasMata > 0 ? Math.min(3, ARVORES_MAXIMO / celulasMata) : 0;
  for (let iz = 0; iz < res && arvores.length < ARVORES_MAXIMO; iz++) {
    for (let ix = 0; ix < res && arvores.length < ARVORES_MAXIMO; ix++) {
      if (limpo[iz * res + ix] !== 1) continue;
      const quantas =
        porCelula >= 1 ? Math.round(porCelula) : hashCelula(ix, iz, 1) < porCelula ? 1 : 0;
      for (let k = 0; k < quantas; k++) {
        arvores.push({
          x: -metade + (ix + hashCelula(ix, iz, 2 + k)) * celulaM,
          z: -metade + (iz + hashCelula(ix, iz, 5 + k)) * celulaM,
          escala: 0.8 + hashCelula(ix, iz, 9 + k) * 0.9,
        });
      }
    }
  }

  /* ---- 4. construções: componentes conexos de células de telhado ---- */
  const construcoes: CoberturaCampo["construcoes"] = [];
  const visitado = new Uint8Array(res * res);
  for (let iz = 0; iz < res && construcoes.length < CONSTRUCOES_MAXIMO; iz++) {
    for (let ix = 0; ix < res && construcoes.length < CONSTRUCOES_MAXIMO; ix++) {
      const i0 = iz * res + ix;
      if (limpo[i0] !== 2 || visitado[i0]) continue;
      // Varredura em largura do componente.
      const fila = [i0];
      visitado[i0] = 1;
      let minX = ix;
      let maxX = ix;
      let minZ = iz;
      let maxZ = iz;
      let n = 0;
      while (fila.length && n < 400) {
        const atual = fila.pop()!;
        n++;
        const ax = atual % res;
        const az = Math.floor(atual / res);
        if (ax < minX) minX = ax;
        if (ax > maxX) maxX = ax;
        if (az < minZ) minZ = az;
        if (az > maxZ) maxZ = az;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = ax + dx;
          const nz = az + dz;
          if (nx < 0 || nz < 0 || nx >= res || nz >= res) continue;
          const ni = nz * res + nx;
          if (limpo[ni] === 2 && !visitado[ni]) {
            visitado[ni] = 1;
            fila.push(ni);
          }
        }
      }
      // Grande demais é afloramento/estrada clara; pequeno demais já caiu na limpeza.
      if (n < 2 || n > 60) continue;
      construcoes.push({
        x: -metade + ((minX + maxX + 1) / 2) * celulaM,
        z: -metade + ((minZ + maxZ + 1) / 2) * celulaM,
        larguraM: Math.max(6, Math.min(28, (maxX - minX + 1) * celulaM)),
        profundidadeM: Math.max(6, Math.min(28, (maxZ - minZ + 1) * celulaM)),
      });
    }
  }

  /* ---- 5. água: centros de célula ---- */
  const agua: CoberturaCampo["agua"] = [];
  for (let iz = 0; iz < res && agua.length < AGUA_MAXIMO; iz++) {
    for (let ix = 0; ix < res && agua.length < AGUA_MAXIMO; ix++) {
      if (limpo[iz * res + ix] !== 3) continue;
      agua.push({ x: -metade + (ix + 0.5) * celulaM, z: -metade + (iz + 0.5) * celulaM });
    }
  }

  return {
    ladoM,
    res,
    classes: limpo,
    celulaM,
    arvores,
    construcoes,
    agua,
    origem,
  };
}

/* ------------------------------------------------------------------ */
/* Mescla com as detecções da IA                                       */
/* ------------------------------------------------------------------ */

/**
 * Aplica sobre a cobertura heurística o que a visão do modelo encontrou.
 * As detecções chegam em frações da IMAGEM (origem noroeste, y para o sul) e
 * viram metros locais aqui — a mesma conversão de eixos do classificador.
 * A heurística permanece por baixo: a IA acrescenta e corrige, não recomeça.
 */
export function aplicarDeteccoesIA(
  base: CoberturaCampo,
  deteccoes: DeteccaoIA[],
  origem: string,
  /** Janela em metros locais quando a imagem analisada foi RECORTADA ao imóvel. */
  janela?: { minX: number; maxX: number; minZ: number; maxZ: number },
  /** Amostra RGBA da imagem original — o portão de forma: a detecção só pinta
   *  célula onde a COR concorda (água escura, mata verde). Sem ela, o
   *  retângulo da IA viraria mancha — um rio que serpenteia inundaria o
   *  próprio bounding box. */
  amostra?: { res: number; rgba: Uint8ClampedArray },
): CoberturaCampo {
  const res = base.res;
  const celulaM = base.celulaM;
  const metade = base.ladoM / 2;
  const classes = Uint8Array.from(base.classes);
  const arvores = [...base.arvores];
  const agua = [...base.agua];
  const construcoes = [...base.construcoes];

  const larguraJanela = janela ? janela.maxX - janela.minX : base.ladoM;
  const alturaJanela = janela ? janela.maxZ - janela.minZ : base.ladoM;
  const paraLocal = (cx: number, cy: number) => ({
    x: (janela ? janela.minX : -metade) + cx * larguraJanela,
    z: (janela ? janela.maxZ : metade) - cy * alturaJanela, // y da imagem cresce para o SUL
  });

  for (const d of deteccoes) {
    const centro = paraLocal(d.cx, d.cy);
    const larguraM = d.larguraFrac * larguraJanela;
    const alturaM = d.alturaFrac * alturaJanela;

    if (d.classe === "construcao") {
      // Perto de uma já detectada (heurística ou IA anterior)? É a mesma.
      const repetida = construcoes.some(
        (c) => Math.hypot(c.x - centro.x, c.z - centro.z) < Math.max(12, larguraM * 0.8),
      );
      if (!repetida) {
        construcoes.push({
          x: centro.x,
          z: centro.z,
          // O tamanho que o modelo VIU, sem inflar: casinha pequena continua
          // pequena (piso de 4 m só para não sumir na cena).
          larguraM: Math.max(4, Math.min(30, larguraM)),
          profundidadeM: Math.max(4, Math.min(30, alturaM)),
        });
      }
      continue;
    }

    const codigo = d.classe === "arvores" ? 1 : 3;
    const ix0 = Math.max(0, Math.floor((centro.x - larguraM / 2 + metade) / celulaM));
    const ix1 = Math.min(res - 1, Math.ceil((centro.x + larguraM / 2 + metade) / celulaM));
    const iz0 = Math.max(0, Math.floor((centro.z - alturaM / 2 + metade) / celulaM));
    const iz1 = Math.min(res - 1, Math.ceil((centro.z + alturaM / 2 + metade) / celulaM));

    // O portão de cor: dentro do retângulo detectado, cada célula só muda se
    // o pixel dela for compatível com a classe — é o que transforma bounding
    // box em FORMA.
    const corCompativel = (ix: number, iz: number): boolean => {
      if (!amostra) return true;
      const ax = Math.min(amostra.res - 1, Math.floor((ix / res) * amostra.res));
      const az = Math.min(amostra.res - 1, Math.floor((iz / res) * amostra.res));
      // linha 0 da amostra = norte = iz máximo
      const pAmostra = ((amostra.res - 1 - az) * amostra.res + ax) * 4;
      const vr = amostra.rgba[pAmostra]!;
      const vg = amostra.rgba[pAmostra + 1]!;
      const vb = amostra.rgba[pAmostra + 2]!;
      const brilho = (vr + vg + vb) / 3;
      if (codigo === 3) {
        // Água: escura ou azulada — nunca verde vivo nem solo claro.
        return brilho < 105 && !(vg > vr + 18 && vg > vb + 22) && !(brilho > 90 && vr > vb + 25);
      }
      // Mata: verde tem que dominar.
      return vg > vr + 4 && vg > vb + 8;
    };

    // ÁGUA da IA VENCE mata e vazio: açude esverdeado/barrento é o caso em que
    // a cor engana (vira "mata" na heurística) e a visão acerta. Só telhado
    // detectado não é sobrescrito. Mata da IA continua só preenchendo vazio.
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = iz * res + ix;
        if (codigo === 3 ? classes[i] === 2 : classes[i] !== 0) continue;
        if (!corCompativel(ix, iz)) continue;
        classes[i] = codigo;
        // Árvore plantada onde a célula VIROU água sai da cena (célula a
        // célula, nunca o retângulo inteiro).
        if (codigo === 3) {
          const cxIni = -metade + ix * celulaM;
          const czIni = -metade + iz * celulaM;
          for (let a = arvores.length - 1; a >= 0; a--) {
            const arv = arvores[a]!;
            if (
              arv.x >= cxIni &&
              arv.x < cxIni + celulaM &&
              arv.z >= czIni &&
              arv.z < czIni + celulaM
            ) {
              arvores.splice(a, 1);
            }
          }
        }
        const x = -metade + (ix + hashCelula(ix, iz, 21)) * celulaM;
        const z = -metade + (iz + hashCelula(ix, iz, 22)) * celulaM;
        if (codigo === 1 && arvores.length < ARVORES_MAXIMO) {
          arvores.push({ x, z, escala: 0.8 + hashCelula(ix, iz, 23) * 0.9 });
        } else if (codigo === 3 && agua.length < AGUA_MAXIMO) {
          agua.push({ x: -metade + (ix + 0.5) * celulaM, z: -metade + (iz + 0.5) * celulaM });
        }
      }
    }
  }

  return { ...base, classes, arvores, agua, construcoes, origem };
}

/* ------------------------------------------------------------------ */
/* Desconto de copa (correção bare-earth)                              */
/* ------------------------------------------------------------------ */

/**
 * O MDE aberto (SRTM/Copernicus) é modelo de SUPERFÍCIE: dentro da mata ele
 * mede a COPA, não o chão — a fazenda ganha um "morro" falso de 10–15 m onde
 * há floresta. O FABDEM corrige isso globalmente, mas a licença dele é
 * não-comercial; aqui aplicamos a MESMA ideia com o dado que já temos: onde a
 * classificação da imagem diz mata fechada, desconta-se a altura típica de
 * copa, com a máscara borrada para a borda da mata virar rampa e não degrau.
 *
 * É correção declarada (entra no rótulo), conservadora (12 m — copa de mata
 * atlântica secundária/eucaliptal jovem) e reversível: a grade original está
 * no MDE de origem.
 */
export function descontarCopaDaMata(
  alturas: Float32Array,
  res: number,
  ladoM: number,
  cobertura: CoberturaCampo,
  alturaCopaM = 12,
): { alturas: Float32Array; celulasDeMata: number } {
  const resCob = cobertura.res;
  // Máscara 0..1 da mata, borrada duas vezes (3×3) — borda vira rampa.
  let mascara = new Float32Array(resCob * resCob);
  let celulasDeMata = 0;
  for (let i = 0; i < mascara.length; i++) {
    if (cobertura.classes[i] === 1) {
      mascara[i] = 1;
      celulasDeMata++;
    }
  }
  if (!celulasDeMata) return { alturas: Float32Array.from(alturas), celulasDeMata: 0 };
  for (let passo = 0; passo < 2; passo++) {
    const borrada = new Float32Array(resCob * resCob);
    for (let iz = 0; iz < resCob; iz++) {
      for (let ix = 0; ix < resCob; ix++) {
        let soma = 0;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = ix + dx;
            const nz = iz + dz;
            if (nx < 0 || nz < 0 || nx >= resCob || nz >= resCob) continue;
            soma += mascara[nz * resCob + nx]!;
            n++;
          }
        }
        borrada[iz * resCob + ix] = soma / n;
      }
    }
    mascara = borrada;
  }

  const saida = Float32Array.from(alturas);
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      // Amostra bilinear da máscara (grades de resoluções diferentes).
      const fx = (ix / (res - 1)) * (resCob - 1);
      const fz = (iz / (res - 1)) * (resCob - 1);
      const cx = Math.min(resCob - 2, Math.floor(fx));
      const cz = Math.min(resCob - 2, Math.floor(fz));
      const tx = fx - cx;
      const tz = fz - cz;
      const m =
        (mascara[cz * resCob + cx]! * (1 - tx) + mascara[cz * resCob + cx + 1]! * tx) * (1 - tz) +
        (mascara[(cz + 1) * resCob + cx]! * (1 - tx) + mascara[(cz + 1) * resCob + cx + 1]! * tx) *
          tz;
      if (m > 0.02) saida[iz * res + ix] = saida[iz * res + ix]! - alturaCopaM * m;
    }
  }
  return { alturas: saida, celulasDeMata };
}
