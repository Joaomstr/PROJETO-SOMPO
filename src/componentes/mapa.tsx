import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCatalogo } from "@/app/estado";
import type { EstadoEquipamento, Equipamento, Fazenda, FaixaRisco } from "@/dominio/tipos";

/**
 * Enquadramento do mapa: centro e vão VERTICAL em graus. A largura em graus é
 * derivada da proporção do contêiner, então o desenho preenche a área inteira
 * — nunca sobra faixa vazia nas laterais quando o enquadramento muda.
 */
interface Vista {
  lat: number;
  lon: number;
  altura: number;
}

/** Retângulo geográfico, em graus. */
interface Caixa {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

/** Limites do vão vertical: ~170 m a meio continente. */
const ALTURA_MINIMA = 0.0015;
const ALTURA_MAXIMA = 60;
/** Vão vertical ao voar até uma máquina (~900 m): ela e o entorno imediato. */
const ALTURA_MAQUINA = 0.008;
/** Vão vertical mínimo ao voar até uma fazenda (~1,3 km). */
const ALTURA_FAZENDA = 0.012;
const GRAUS_POR_METRO = 1 / 111_320;
/** Quanto as camadas anteriores de tiles esperam pela nova antes de sumir sozinhas. */
const ESPERA_TILES_MS = 4000;
/** Níveis anteriores mantidos por baixo: 4 = a mais antiga ampliada no máximo 16×. */
const MAX_CAMADAS_ANTIGAS = 4;

const COR: Record<FaixaRisco, string> = {
  baixo: "var(--risco-baixo)",
  moderado: "var(--risco-moderado)",
  alto: "var(--risco-alto)",
  critico: "var(--risco-critico)",
};

const rad = (graus: number) => (graus * Math.PI) / 180;
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** Curva suave (smoothstep): parte e chega sem tranco, velocidade constante no meio. */
const suavizar = (t: number) => t * t * (3 - 2 * t);
/** Razão entre um grau de longitude e um de latitude nesta latitude — no Brasil, 0,85 a 1. */
const encolhimento = (lat: number) => Math.max(0.2, Math.cos(rad(lat)));

function caixaDe(v: Vista, largura: number, alturaPx: number): Caixa {
  const vaoLat = v.altura;
  const vaoLon = (v.altura * (largura / alturaPx)) / encolhimento(v.lat);
  return {
    minLat: v.lat - vaoLat / 2,
    maxLat: v.lat + vaoLat / 2,
    minLon: v.lon - vaoLon / 2,
    maxLon: v.lon + vaoLon / 2,
  };
}

/** A vista que mostra a caixa inteira com margem, na proporção do contêiner. */
function enquadrar(
  c: Caixa,
  largura: number,
  alturaPx: number,
  margem = 0.12,
  alturaMinima = ALTURA_MINIMA,
): Vista {
  const lat = (c.minLat + c.maxLat) / 2;
  const lon = (c.minLon + c.maxLon) / 2;
  const porLat = c.maxLat - c.minLat;
  const porLon = ((c.maxLon - c.minLon) * encolhimento(lat)) / (largura / alturaPx);
  const altura = Math.max(porLat, porLon) * (1 + 2 * margem);
  return { lat, lon, altura: limitar(altura, alturaMinima, ALTURA_MAXIMA) };
}

function caixaDosPontos(pontos: ReadonlyArray<readonly [number, number]>): Caixa | null {
  if (!pontos.length) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lat, lon] of pontos) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  return { minLat, maxLat, minLon, maxLon };
}

function unir(a: Caixa, b: Caixa): Caixa {
  return {
    minLat: Math.min(a.minLat, b.minLat),
    maxLat: Math.max(a.maxLat, b.maxLat),
    minLon: Math.min(a.minLon, b.minLon),
    maxLon: Math.max(a.maxLon, b.maxLon),
  };
}

/* ---------- tiles OSM reais (Web Mercator) sobre a projeção linear local ----------
 * A área tratada aqui é sempre pequena (uma ou poucas fazendas, poucos km), então a
 * diferença entre Mercator e a projeção equirretangular linear usada por px()/py()
 * é desprezível — em vez de reescrever toda a projeção, calculamos os cantos de cada
 * tile em lon/lat (matemática padrão de slippy map) e os posicionamos com o mesmo
 * px()/py() do resto do desenho, garantindo alinhamento com marcadores e geofences. */
function lon2frac(lon: number) {
  return (lon + 180) / 360;
}
function lat2frac(lat: number) {
  const r = rad(lat);
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
}
function tile2lon(x: number, z: number) {
  return (x / 2 ** z) * 360 - 180;
}
function tile2lat(y: number, z: number) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
/** Nível em que cada tile ocupa ~200 px de largura: nítido sem exagerar nas requisições. */
function escolherZoom(vaoLon: number, largura: number) {
  const alvoTiles = Math.max(2, largura / 200);
  return limitar(Math.round(Math.log2((360 * alvoTiles) / Math.max(0.0002, vaoLon))), 3, 18);
}

interface Tile {
  chave: string;
  url: string;
  lonA: number;
  lonB: number;
  latA: number;
  latB: number;
}

function tilesPara(
  z: number,
  txMin: number,
  txMax: number,
  tyMin: number,
  tyMax: number,
  template: string,
): Tile[] {
  const saida: Tile[] = [];
  const n = 2 ** z;
  for (let tx = txMin; tx <= txMax; tx++) {
    for (let ty = Math.max(0, tyMin); ty <= Math.min(n - 1, tyMax); ty++) {
      if (saida.length >= 120) return saida; // trava — nunca dispara uma avalanche de requisições
      const x = ((tx % n) + n) % n;
      saida.push({
        chave: `${z}/${tx}/${ty}`,
        url: template
          .replace("{z}", String(z))
          .replace("{x}", String(x))
          .replace("{y}", String(ty)),
        lonA: tile2lon(tx, z),
        lonB: tile2lon(tx + 1, z),
        latA: tile2lat(ty, z),
        latB: tile2lat(ty + 1, z),
      });
    }
  }
  return saida;
}

/**
 * Mapa operacional em SVG: tiles reais do OpenStreetMap (raster, configurável em
 * /configuracoes) por baixo, com geofences, equipamentos coloridos por faixa de
 * risco e — quando fornecida — uma rota OSRM sobrepostos.
 *
 * Navegação: arrastar move; clicar numa fazenda ou numa máquina VOA até ela,
 * numa animação contínua do enquadramento atual ao destino. Não há zoom pela
 * roda: o operador pediu que a aproximação seja guiada pelo clique, e a roda
 * trocava os tiles a cada passo, piscando a tela.
 */
export function MapaOperacional({
  fazendas,
  equipamentos,
  estados,
  selecionado,
  aoSelecionar,
  focar,
  pedidoFocar,
  altura = 460,
  tileUrl,
  atribuicao,
  rota,
}: {
  fazendas: Fazenda[];
  equipamentos: Equipamento[];
  estados: EstadoEquipamento[];
  selecionado?: string | null;
  aoSelecionar?: (equipamentoId: string) => void;
  /** Voa até este [lat, lon] (a máquina escolhida na lista). Voltar a null não move o mapa. */
  focar?: [number, number] | null;
  /** Incrementado a cada pedido: repetir a mesma máquina volta a voar até ela. */
  pedidoFocar?: number;
  altura?: number;
  /** Template XYZ (`{z}/{x}/{y}`) do superadmin; sem isso, usa o servidor padrão do OSM. */
  tileUrl?: string;
  atribuicao?: string;
  /** Rota alternativa (OSRM), em [lat, lon], desenhada por cima do mapa. */
  rota?: Array<[number, number]>;
}) {
  const [foco, setFoco] = useState<string | null>(null);
  const [tilesComFalha, setTilesComFalha] = useState(false);
  const { GEOFENCES } = useCatalogo();
  // Memoizado: um array novo a cada render mudaria a identidade dos pontos e
  // faria o enquadramento base "mudar" sem mudar.
  const geos = useMemo(() => {
    const idsFazenda = new Set(fazendas.map((f) => f.id));
    return GEOFENCES.filter((g) => idsFazenda.has(g.fazendaId));
  }, [GEOFENCES, fazendas]);
  const equipamentoPorId = useMemo(
    () => new Map(equipamentos.map((e) => [e.id, e] as const)),
    [equipamentos],
  );

  /* ---------- tamanho real do contêiner: o viewBox é em px de tela ---------- */
  const caixaRef = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ largura: 1000, alturaPx: altura });
  useLayoutEffect(() => {
    const el = caixaRef.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0)
        setTamanho({ largura: Math.round(r.width), alturaPx: Math.round(r.height) });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { largura: L, alturaPx: A } = tamanho;

  /* ---------- enquadramento base: tudo que o perfil enxerga ---------- */
  const pontos = useMemo(() => {
    const lista: Array<[number, number]> = [];
    for (const f of fazendas) lista.push([f.lat, f.lon]);
    for (const g of geos) lista.push(...g.pontos);
    for (const e of estados) lista.push([e.telemetria.lat, e.telemetria.lon]);
    if (rota) lista.push(...rota);
    return lista;
  }, [fazendas, geos, estados, rota]);
  const base = useMemo(() => caixaDosPontos(pontos), [pontos]);

  /* ---------- vista viva e o voo ---------- */
  const [vista, setVista] = useState<Vista | null>(null);
  const vistaRef = useRef<Vista | null>(null);
  vistaRef.current = vista;
  const vooRef = useRef<{ para: Vista; raf: number } | null>(null);
  /** Depois que o operador mexeu, a chegada de dados não refaz o enquadramento. */
  const interagiuRef = useRef(false);

  const pararVoo = useCallback(() => {
    if (vooRef.current) {
      cancelAnimationFrame(vooRef.current.raf);
      vooRef.current = null;
    }
  }, []);

  /**
   * Anima do enquadramento atual até `para`: o centro anda em linha reta e o vão
   * muda em escala logarítmica — cada quadro aproxima pelo mesmo fator, que é o
   * "zoom linear" que o olho espera. A duração cresce com quantos níveis de zoom
   * o voo cruza.
   */
  const voarPara = useCallback(
    (para: Vista, duracaoMs?: number) => {
      const de = vistaRef.current;
      pararVoo();
      if (!de) {
        setVista(para);
        return;
      }
      const niveis = Math.abs(Math.log2(para.altura / de.altura));
      const dur = duracaoMs ?? limitar(700 + 160 * niveis, 700, 1800);
      const inicio = performance.now();
      const passo = (agora: number) => {
        const t = limitar((agora - inicio) / dur, 0, 1);
        const s = suavizar(t);
        setVista({
          lat: de.lat + (para.lat - de.lat) * s,
          lon: de.lon + (para.lon - de.lon) * s,
          altura: de.altura * Math.pow(para.altura / de.altura, s),
        });
        vooRef.current = t < 1 ? { para, raf: requestAnimationFrame(passo) } : null;
      };
      vooRef.current = { para, raf: requestAnimationFrame(passo) };
    },
    [pararVoo],
  );
  useEffect(() => pararVoo, [pararVoo]);

  // Troca de unidade: o mapa volta a se enquadrar sozinho na nova carteira.
  const chaveFazendas = fazendas.map((f) => f.id).join("|");
  useEffect(() => {
    interagiuRef.current = false;
  }, [chaveFazendas]);
  // Enquanto o operador não mexeu, cada lote de posições que chega refaz o
  // enquadramento (a frota vai aparecendo). Depois disso, o mapa é dele.
  useEffect(() => {
    if (!base || interagiuRef.current) return;
    pararVoo();
    setVista(enquadrar(base, L, A));
  }, [base, L, A, pararVoo]);

  // "Voar até" vindo de fora (a lista da frota).
  const focarLat = focar?.[0];
  const focarLon = focar?.[1];
  useEffect(() => {
    if (focarLat === undefined || focarLon === undefined) return;
    interagiuRef.current = true;
    voarPara({ lat: focarLat, lon: focarLon, altura: ALTURA_MAQUINA });
  }, [focarLat, focarLon, pedidoFocar, voarPara]);

  const v = vista ?? (base ? enquadrar(base, L, A) : null);

  /* ---------- interação: arrastar, clicar, botões ---------- */
  const svgRef = useRef<SVGSVGElement>(null);
  const arrasto = useRef<{ x: number; y: number; vista: Vista; moveu: boolean } | null>(null);
  const [arrastando, setArrastando] = useState(false);

  /** Ponto do ponteiro em coordenadas do viewBox. */
  const paraViewBox = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = svg.createSVGPoint();
    p.x = clientX;
    p.y = clientY;
    const q = p.matrixTransform(ctm.inverse());
    return { x: q.x, y: q.y };
  };

  /** Aproxima (fator < 1) ou afasta (fator > 1) num voo curto, mantendo parado o ponto `em` ou o centro. */
  const aproximar = (fator: number, em?: { x: number; y: number } | null) => {
    // Parte do DESTINO do voo em curso: cliques seguidos no "+" acumulam.
    const de = vooRef.current?.para ?? vistaRef.current ?? v;
    if (!de) return;
    const alturaNova = limitar(de.altura * fator, ALTURA_MINIMA, ALTURA_MAXIMA);
    if (alturaNova === de.altura) return;
    const c = caixaDe(de, L, A);
    const fx = em ? em.x / L : 0.5;
    const fy = em ? em.y / A : 0.5;
    const lonAncora = c.minLon + fx * (c.maxLon - c.minLon);
    const latAncora = c.maxLat - fy * (c.maxLat - c.minLat);
    const nova = caixaDe({ lat: latAncora, lon: lonAncora, altura: alturaNova }, L, A);
    interagiuRef.current = true;
    voarPara(
      {
        lat: latAncora + (fy - 0.5) * alturaNova,
        lon: lonAncora - (fx - 0.5) * (nova.maxLon - nova.minLon),
        altura: alturaNova,
      },
      380,
    );
  };

  const enquadrarTudo = () => {
    if (!base) return;
    interagiuRef.current = true;
    voarPara(enquadrar(base, L, A));
  };

  /** Voa até a fazenda: geofences, máquinas dela e a área declarada em volta do centro. */
  const voarAteFazenda = (f: Fazenda) => {
    const pts: Array<[number, number]> = [[f.lat, f.lon]];
    for (const g of geos) if (g.fazendaId === f.id) pts.push(...g.pontos);
    for (const e of estados) {
      if (equipamentoPorId.get(e.equipamentoId)?.fazendaId === f.id)
        pts.push([e.telemetria.lat, e.telemetria.lon]);
    }
    // A área em hectares vira um quadrado em volta do centro, para a fazenda
    // sem geofence nem máquina ainda ter um enquadramento do seu tamanho.
    const meio = (Math.sqrt(Math.max(1, f.areaHa) * 10_000) / 2) * GRAUS_POR_METRO;
    const declarada: Caixa = {
      minLat: f.lat - meio,
      maxLat: f.lat + meio,
      minLon: f.lon - meio / encolhimento(f.lat),
      maxLon: f.lon + meio / encolhimento(f.lat),
    };
    interagiuRef.current = true;
    voarPara(enquadrar(unir(caixaDosPontos(pts)!, declarada), L, A, 0.1, ALTURA_FAZENDA));
  };

  const voarAteMaquina = (lat: number, lon: number) => {
    const de = vooRef.current?.para ?? vistaRef.current ?? v;
    interagiuRef.current = true;
    voarPara({ lat, lon, altura: Math.min(de?.altura ?? ALTURA_MAQUINA, ALTURA_MAQUINA) });
  };

  const aoPonteiroBaixo = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const p = paraViewBox(e.clientX, e.clientY);
    const atual = vistaRef.current ?? v;
    if (!p || !atual) return;
    pararVoo(); // pegar o mapa no meio do voo interrompe o voo
    arrasto.current = { x: p.x, y: p.y, vista: atual, moveu: false };
  };
  const aoPonteiroMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const a = arrasto.current;
    if (!a) return;
    const p = paraViewBox(e.clientX, e.clientY);
    if (!p) return;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    // Só vira arrasto depois de andar de verdade: um clique no marcador não
    // pode ser engolido por um tremor de 2 px. A captura entra só aqui, para
    // o clique simples continuar chegando ao marcador.
    if (!a.moveu) {
      if (Math.hypot(dx, dy) < 4) return;
      a.moveu = true;
      setArrastando(true);
      interagiuRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const c = caixaDe(a.vista, L, A);
    setVista({
      lat: a.vista.lat + (dy / A) * a.vista.altura,
      lon: a.vista.lon - (dx / L) * (c.maxLon - c.minLon),
      altura: a.vista.altura,
    });
  };
  const aoPonteiroCima = (e: React.PointerEvent<SVGSVGElement>) => {
    if (arrasto.current?.moveu) e.currentTarget.releasePointerCapture(e.pointerId);
    setArrastando(false);
    // O `click` do marcador dispara logo depois deste evento; `moveu` precisa
    // sobreviver até lá para o clique de fim de arrasto não selecionar nada.
    setTimeout(() => {
      arrasto.current = null;
    }, 0);
  };

  /* ---------- projeção ---------- */
  const cx = v ? caixaDe(v, L, A) : { minLat: 0, maxLat: 1, minLon: 0, maxLon: 1 };
  const px = (lon: number) => ((lon - cx.minLon) / (cx.maxLon - cx.minLon)) * L;
  const py = (lat: number) => ((cx.maxLat - lat) / (cx.maxLat - cx.minLat)) * A;

  /* ---------- tiles: níveis intermediários durante o voo, em camadas ----------
   * O nível segue a vista de cada quadro. Quando ele muda, a camada que estava
   * na tela NÃO é descartada: fica por baixo (ampliada no máximo ~16×) até a
   * nova estar toda carregada — é o que evita o buraco/piscada de antes. Em
   * voo, os tiles são pedidos numa densidade menor (~400 px cada) para uma
   * travessia Brasil → fazenda não virar centenas de requisições. */
  const template = tileUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const emVoo = !!vooRef.current;
  const z = escolherZoom(cx.maxLon - cx.minLon, emVoo ? L / 2 : L);
  const n = 2 ** z;
  const txMin = Math.floor(lon2frac(cx.minLon) * n);
  const txMax = Math.floor(lon2frac(cx.maxLon) * n);
  const tyMin = Math.floor(lat2frac(cx.maxLat) * n);
  const tyMax = Math.floor(lat2frac(cx.minLat) * n);
  const temMapa = !!v;
  const tilesAtual = useMemo(
    () => (temMapa ? tilesPara(z, txMin, txMax, tyMin, tyMax, template) : []),
    [z, txMin, txMax, tyMin, tyMax, template, temMapa],
  );

  const carregadasRef = useRef(new Set<string>());
  const errosRef = useRef(0);
  const todasCarregadas = (lista: Tile[]) => lista.every((t) => carregadasRef.current.has(t.chave));
  /** Camadas de níveis anteriores que ainda seguram a tela, da mais antiga à mais recente. */
  const [camadasAntigas, setCamadasAntigas] = useState<Array<{ z: number; tiles: Tile[] }>>([]);
  const ultimaRef = useRef<{ z: number; tiles: Tile[] } | null>(null);
  // Antes de pintar: o nível mudou e a camada nova ainda não está toda em
  // cache → a que estava na tela entra na pilha, por baixo.
  useLayoutEffect(() => {
    const ultima = ultimaRef.current;
    if (ultima && ultima.z !== z) {
      setCamadasAntigas((antigas) =>
        todasCarregadas(tilesAtual)
          ? []
          : [...antigas.filter((c) => c.z !== z && c.z !== ultima.z), ultima].slice(
              -MAX_CAMADAS_ANTIGAS,
            ),
      );
    }
    ultimaRef.current = { z, tiles: tilesAtual };
  }, [z, tilesAtual]);
  // Se algum tile da camada nova nunca chegar, as antigas não ficam para sempre.
  useEffect(() => {
    if (!camadasAntigas.length) return;
    const t = setTimeout(() => setCamadasAntigas([]), ESPERA_TILES_MS);
    return () => clearTimeout(t);
  }, [camadasAntigas]);

  // Uma casa decimal: o servidor (Bun) e o navegador divergem no último bit de
  // Math.exp/atan e a hidratação reclamava de "203.98979130077655" vs "…777".
  const arred = (x: number) => Math.round(x * 10) / 10;
  const desenharTiles = (lista: Tile[], comEventos: boolean) =>
    lista.map((t) => {
      const x1 = px(t.lonA);
      const x2 = px(t.lonB);
      const y1 = py(t.latA);
      const y2 = py(t.latB);
      return (
        <image
          key={t.chave}
          href={t.url}
          x={arred(Math.min(x1, x2))}
          y={arred(Math.min(y1, y2))}
          // +0,6 px: sem isso aparecem emendas claras entre tiles vizinhos.
          width={arred(Math.abs(x2 - x1) + 0.6)}
          height={arred(Math.abs(y2 - y1) + 0.6)}
          preserveAspectRatio="none"
          onLoad={
            comEventos
              ? () => {
                  carregadasRef.current.add(t.chave);
                  if (todasCarregadas(tilesAtual))
                    setCamadasAntigas((antigas) => (antigas.length ? [] : antigas));
                }
              : undefined
          }
          onError={
            comEventos
              ? () => {
                  errosRef.current += 1;
                  if (errosRef.current >= 4 && carregadasRef.current.size === 0)
                    setTilesComFalha(true);
                }
              : undefined
          }
        />
      );
    });

  return (
    <div
      ref={caixaRef}
      className="relative w-full overflow-hidden rounded-lg border border-linha bg-superficie-alta"
      style={{ height: altura }}
    >
      {!v ? (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          Sem posições para exibir.
        </div>
      ) : (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${L} ${A}`}
          className={`h-full w-full ${arrastando ? "cursor-grabbing" : "cursor-grab"}`}
          style={{ touchAction: "none" }}
          role="img"
          aria-label="Mapa operacional da frota com corpos d'água e risco por equipamento — arraste para mover, clique numa fazenda ou máquina para aproximar"
          onPointerDown={aoPonteiroBaixo}
          onPointerMove={aoPonteiroMove}
          onPointerUp={aoPonteiroCima}
          onPointerCancel={aoPonteiroCima}
          onDoubleClick={(e) => aproximar(0.5, paraViewBox(e.clientX, e.clientY))}
        >
          <defs>
            <pattern id="grade" width="50" height="50" patternUnits="userSpaceOnUse">
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="var(--linha)"
                strokeWidth="0.6"
                opacity="0.5"
              />
            </pattern>
          </defs>
          <rect width={L} height={A} fill="url(#grade)" />
          {!tilesComFalha && (
            <g opacity={0.9}>
              {camadasAntigas.map((c) => (
                <g key={`z${c.z}`}>{desenharTiles(c.tiles, false)}</g>
              ))}
              <g key="atual">{desenharTiles(tilesAtual, true)}</g>
            </g>
          )}
          {rota && rota.length > 1 && (
            <polyline
              points={rota.map(([lat, lon]) => `${px(lon)},${py(lat)}`).join(" ")}
              fill="none"
              stroke="var(--ia)"
              strokeWidth={3}
              strokeDasharray="7 5"
              strokeLinecap="round"
              opacity={0.9}
            />
          )}

          {geos.map((g) => {
            const d = g.pontos.map((p) => `${px(p[1])},${py(p[0])}`).join(" ");
            // Áreas do CAR têm leitura própria: o perímetro é só a linha (o que
            // está dentro é a fazenda inteira), a Reserva Legal é verde e a APP
            // segue a cor da água que ela protege.
            const estilo =
              g.tipo === "perimetro"
                ? { cor: "var(--primary)", preenche: 0, traco: "6 4" }
                : g.tipo === "reserva_legal"
                  ? { cor: "var(--risco-baixo)", preenche: 0.18, traco: undefined }
                  : g.tipo === "app"
                    ? { cor: "var(--agua)", preenche: 0.22, traco: "3 3" }
                    : g.tipo === "declive"
                      ? { cor: "var(--risco-moderado)", preenche: 0.14, traco: undefined }
                      : { cor: "var(--agua)", preenche: 0.28, traco: undefined };
            const cor = estilo.cor;
            return (
              <g key={g.id}>
                <polygon
                  points={d}
                  fill={cor}
                  fillOpacity={estilo.preenche}
                  stroke={cor}
                  strokeWidth={2}
                  strokeOpacity={0.8}
                  strokeDasharray={estilo.traco}
                />
                <text
                  x={px(g.pontos[0]![1])}
                  y={py(g.pontos[0]![0]) - 6}
                  fill={cor}
                  fontSize={12}
                  fontFamily="var(--font-mono)"
                >
                  {g.nome}
                </text>
              </g>
            );
          })}

          {fazendas.map((f) => (
            <g
              key={f.id}
              className="cursor-pointer"
              onClick={() => {
                if (arrasto.current?.moveu) return;
                voarAteFazenda(f);
              }}
            >
              <title>{`Aproximar ${f.nome}`}</title>
              <rect
                x={px(f.lon) - 7}
                y={py(f.lat) - 7}
                width={14}
                height={14}
                rx={2}
                fill="var(--foreground)"
                stroke="var(--background)"
                strokeWidth={2}
              />
              <text
                x={px(f.lon) + 12}
                y={py(f.lat) + 4}
                fill="var(--foreground)"
                fontSize={12}
                fontWeight={600}
                paintOrder="stroke"
                stroke="var(--background)"
                strokeWidth={3}
              >
                {f.nome}
              </text>
            </g>
          ))}

          {estados.map((e) => {
            const eq = equipamentoPorId.get(e.equipamentoId);
            if (!eq) return null;
            const x = px(e.telemetria.lon),
              y = py(e.telemetria.lat);
            const ativo = selecionado === e.equipamentoId || foco === e.equipamentoId;
            const cor = COR[e.avaliacao.faixa];
            return (
              <g
                key={e.equipamentoId}
                onMouseEnter={() => setFoco(e.equipamentoId)}
                onMouseLeave={() => setFoco(null)}
                onClick={() => {
                  if (arrasto.current?.moveu) return; // fim de arrasto não é seleção
                  aoSelecionar?.(e.equipamentoId);
                  voarAteMaquina(e.telemetria.lat, e.telemetria.lon);
                }}
                style={{ cursor: "pointer" }}
              >
                {e.avaliacao.faixa === "critico" && (
                  <circle cx={x} cy={y} r={18} fill={cor} fillOpacity={0.18} />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={ativo ? 11 : 8}
                  fill={cor}
                  stroke="var(--background)"
                  strokeWidth={2}
                />
                {/* Cor nunca é o único portador: forma indica estado de conexão */}
                {!e.online && (
                  <rect x={x - 3} y={y - 3} width={6} height={6} fill="var(--background)" />
                )}
                {e.telemetria.posicaoFallback && (
                  <path
                    d={`M ${x - 14} ${y - 14} L ${x + 14} ${y + 14}`}
                    stroke="var(--degradado)"
                    strokeWidth={2}
                  />
                )}
                {ativo && (
                  <g>
                    <rect
                      x={x + 14}
                      y={y - 26}
                      width={230}
                      height={46}
                      rx={6}
                      fill="var(--popover)"
                      stroke="var(--linha)"
                    />
                    <text
                      x={x + 24}
                      y={y - 8}
                      fill="var(--foreground)"
                      fontSize={13}
                      fontWeight={600}
                    >
                      {eq.nome}
                    </text>
                    <text x={x + 24} y={y + 10} fill="var(--muted-foreground)" fontSize={12}>
                      Score {e.avaliacao.score} ·{" "}
                      {e.avaliacao.drivers[0]?.rotulo ?? e.avaliacao.faixa}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}

      <div className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-md border border-linha bg-painel/90 text-sm shadow-sm">
        <button
          type="button"
          onClick={() => aproximar(0.5)}
          className="size-8 border-b border-linha hover:bg-superficie-alta"
          title="Aproximar"
          aria-label="Aproximar"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => aproximar(2)}
          className="size-8 border-b border-linha hover:bg-superficie-alta"
          title="Afastar"
          aria-label="Afastar"
        >
          −
        </button>
        <button
          type="button"
          onClick={enquadrarTudo}
          disabled={!base}
          className="size-8 text-[11px] hover:bg-superficie-alta disabled:opacity-40"
          title="Enquadrar tudo de novo"
          aria-label="Enquadrar tudo de novo"
        >
          ⤢
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-2 rounded-md border border-linha bg-painel/90 px-2 py-1.5 text-[11px]">
        {(["baixo", "moderado", "alto", "critico"] as FaixaRisco[]).map((f) => (
          <span key={f} className="flex items-center gap-1 text-muted-foreground">
            <span className="inline-block size-2.5 rounded-full" style={{ background: COR[f] }} />
            {f === "critico" ? "crítico" : f}
          </span>
        ))}
        <span className="flex items-center gap-1 text-muted-foreground">
          <span className="inline-block size-2.5" style={{ background: "var(--agua)" }} /> corpo
          d&apos;água
        </span>
        <span className="text-muted-foreground">
          ■ quadrado interno = sem contato · ╲ = posição em fallback
        </span>
        <span className="text-muted-foreground">
          arraste para mover · clique na fazenda ou na máquina para aproximar
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-painel/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">
        {tilesComFalha
          ? "tiles indisponíveis — exibindo grade"
          : atribuicao || "© OpenStreetMap contributors"}
      </div>
    </div>
  );
}
