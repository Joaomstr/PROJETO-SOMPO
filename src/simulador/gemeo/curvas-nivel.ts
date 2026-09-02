/**
 * Curvas de nível do campo — o relevo lido como carta topográfica.
 *
 * É a feature que o three-geo traria em `getTerrainVector`, feita aqui contra
 * o nosso próprio relevo. A diferença importa: lá as curvas viriam do DEM do
 * Mapbox, que é uma SEGUNDA fonte de altura, e desenhariam um terreno que não
 * é o terreno onde as máquinas pisam. Aqui cada linha sai de `alturaEm` — a
 * mesma função que a física consulta —, então a carta e o chão são o mesmo
 * objeto. Nenhuma altura nova é guardada e nenhuma chave de API é necessária.
 *
 * COMO SÃO TRAÇADAS
 * Marching squares sobre uma amostragem do campo: para cada célula, os quatro
 * cantos dizem de que lado do nível estão, e o desenho da curva dentro da
 * célula decorre disso. O y de cada vértice é o PRÓPRIO nível — uma curva de
 * 620 m está, por definição, a 620 m —, então ela assenta no relevo sem
 * precisar consultar altura de novo.
 *
 * O intervalo é escolhido pela amplitude do campo, não fixado: uma várzea de
 * 6 m e uma encosta de 200 m precisam de cartas diferentes para dizer a mesma
 * coisa. Campo plano demais não ganha curva nenhuma — carta sem relevo é só
 * sujeira sobre a imagem.
 */
import * as THREE from "three";
import { alturaEm, LADO, METADE, RES } from "@/dominio/campo3d/terreno";

/** Alvo de curvas no campo: abaixo disso a carta não informa, acima vira hachura. */
const CURVAS_ALVO = 18;
/** Intervalos "redondos", em metros — carta com intervalo quebrado não se lê. */
const INTERVALOS = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100] as const;
/** A cada N curvas, uma mestra: é ela que dá a leitura rápida da encosta. */
const A_CADA_MESTRA = 5;
/** Levanta a linha do chão, para não brigar com a malha no teste de profundidade. */
const LEVANTE_M = 0.35;
/** Teto de amostras por lado: 192² células desenham a carta sem pesar o quadro. */
const AMOSTRAS_MAXIMO = 192;
/** Abaixo desta amplitude o campo é plano para efeito de carta. */
const AMPLITUDE_MINIMA_M = 1;

export interface CurvasNivel {
  grupo: THREE.Group;
  /** Intervalo escolhido, em metros — a legenda da tela mostra este número. */
  intervaloM: number;
  /** Quantas curvas couberam entre o ponto mais baixo e o mais alto. */
  quantidade: number;
}

/**
 * Traça as curvas do campo inteiro. Devolve `null` quando o relevo é raso
 * demais para a carta dizer alguma coisa — quem chama simplesmente não
 * acrescenta camada nenhuma.
 */
export function construirCurvasNivel(): CurvasNivel | null {
  const passo = Math.max(1, Math.ceil((RES - 1) / AMOSTRAS_MAXIMO));
  const n = Math.floor((RES - 1) / passo) + 1;
  if (n < 4) return null;
  const passoM = LADO / (n - 1);

  const h = new Float32Array(n * n);
  let minimo = Infinity;
  let maximo = -Infinity;
  for (let iz = 0; iz < n; iz++) {
    const z = -METADE + iz * passoM;
    for (let ix = 0; ix < n; ix++) {
      const a = alturaEm(-METADE + ix * passoM, z);
      h[iz * n + ix] = a;
      if (a < minimo) minimo = a;
      if (a > maximo) maximo = a;
    }
  }

  const amplitude = maximo - minimo;
  if (!Number.isFinite(amplitude) || amplitude < AMPLITUDE_MINIMA_M) return null;

  const intervalo =
    INTERVALOS.find((i) => amplitude / i <= CURVAS_ALVO) ?? INTERVALOS[INTERVALOS.length - 1]!;

  const finas: number[] = [];
  const mestras: number[] = [];

  for (let iz = 0; iz < n - 1; iz++) {
    const z0 = -METADE + iz * passoM;
    const z1 = z0 + passoM;
    for (let ix = 0; ix < n - 1; ix++) {
      const x0 = -METADE + ix * passoM;
      const x1 = x0 + passoM;

      // Cantos em sentido horário no plano xz: a, b, c, d.
      const a = h[iz * n + ix]!;
      const b = h[iz * n + ix + 1]!;
      const c = h[(iz + 1) * n + ix + 1]!;
      const d = h[(iz + 1) * n + ix]!;

      const menor = Math.min(a, b, c, d);
      const maior = Math.max(a, b, c, d);
      // Só os níveis que realmente atravessam esta célula. É o que mantém o
      // custo baixo: a esmagadora maioria das células não cruza nenhum.
      const primeiro = Math.ceil(menor / intervalo) * intervalo;

      for (let nivel = primeiro; nivel <= maior; nivel += intervalo) {
        const dentro = (v: number) => v >= nivel;
        const caso =
          (dentro(a) ? 1 : 0) | (dentro(b) ? 2 : 0) | (dentro(c) ? 4 : 0) | (dentro(d) ? 8 : 0);
        if (caso === 0 || caso === 15) continue;

        // Ponto onde o nível corta cada aresta, por interpolação linear.
        const ab = (): [number, number] => [x0 + passoM * fracao(a, b, nivel), z0];
        const bc = (): [number, number] => [x1, z0 + passoM * fracao(b, c, nivel)];
        const cd = (): [number, number] => [x0 + passoM * fracao(d, c, nivel), z1];
        const da = (): [number, number] => [x0, z0 + passoM * fracao(a, d, nivel)];

        const alvo = Math.round(nivel / intervalo) % A_CADA_MESTRA === 0 ? mestras : finas;
        const y = nivel + LEVANTE_M;
        const traco = (p: [number, number], q: [number, number]) => {
          alvo.push(p[0], y, p[1], q[0], y, q[1]);
        };

        switch (caso) {
          case 1:
          case 14:
            traco(da(), ab());
            break;
          case 2:
          case 13:
            traco(ab(), bc());
            break;
          case 3:
          case 12:
            traco(da(), bc());
            break;
          case 4:
          case 11:
            traco(bc(), cd());
            break;
          case 6:
          case 9:
            traco(ab(), cd());
            break;
          case 7:
          case 8:
            traco(da(), cd());
            break;
          // Selas: o nível entra e sai duas vezes na mesma célula.
          case 5:
            traco(da(), ab());
            traco(bc(), cd());
            break;
          case 10:
            traco(ab(), bc());
            traco(cd(), da());
            break;
        }
      }
    }
  }

  if (!finas.length && !mestras.length) return null;

  const grupo = new THREE.Group();
  grupo.add(linhas(finas, "#241a10", 0.28));
  grupo.add(linhas(mestras, "#140d06", 0.5));

  return {
    grupo,
    intervaloM: intervalo,
    quantidade: Math.floor(amplitude / intervalo),
  };
}

/** Onde, entre dois cantos, o nível cai. Cantos iguais caem no meio da aresta. */
function fracao(inicio: number, fim: number, nivel: number): number {
  const d = fim - inicio;
  if (Math.abs(d) < 1e-6) return 0.5;
  return Math.min(1, Math.max(0, (nivel - inicio) / d));
}

function linhas(posicoes: number[], cor: string, opacidade: number): THREE.LineSegments {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(posicoes, 3));
  return new THREE.LineSegments(
    g,
    new THREE.LineBasicMaterial({
      color: cor,
      transparent: true,
      opacity: opacidade,
      // A curva é acabamento sobre o chão: ela testa profundidade (some atrás
      // do morro, como deve) mas não escreve, para não recortar o que vier
      // depois — árvores e máquinas passam por cima sem franja.
      depthWrite: false,
    }),
  );
}
