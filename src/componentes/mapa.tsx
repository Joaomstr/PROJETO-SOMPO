import { useMemo, useState } from "react";
import { useCatalogo } from "@/app/estado";
import type { EstadoEquipamento, Equipamento, Fazenda, FaixaRisco } from "@/dominio/tipos";

const COR: Record<FaixaRisco, string> = {
  baixo: "var(--risco-baixo)",
  moderado: "var(--risco-moderado)",
  alto: "var(--risco-alto)",
  critico: "var(--risco-critico)",
};

/* ---------- tiles OSM reais (Web Mercator) sobre a projeção linear local ----------
 * A bbox tratada aqui é sempre pequena (uma ou poucas fazendas, poucos km), então a
 * diferença entre Mercator e a projeção equirretangular linear já usada por px()/py()
 * é desprezível — em vez de reescrever toda a projeção, calculamos os cantos de cada
 * tile em lon/lat (matemática padrão de slippy map) e os posicionamos com o mesmo
 * px()/py() do resto do desenho, garantindo alinhamento com marcadores e geofences. */
function lon2frac(lon: number) {
  return (lon + 180) / 360;
}
function lat2frac(lat: number) {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
}
function tile2lon(x: number, z: number) {
  return (x / 2 ** z) * 360 - 180;
}
function tile2lat(y: number, z: number) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
function escolherZoom(minLon: number, maxLon: number, alvoTiles = 6) {
  const vao = Math.max(0.0004, maxLon - minLon);
  return Math.min(17, Math.max(3, Math.round(Math.log2((360 * alvoTiles) / vao))));
}

/**
 * Mapa operacional em SVG: tiles reais do OpenStreetMap (raster, configurável em
 * /configuracoes) por baixo, com geofences, equipamentos coloridos por faixa de
 * risco, trilha recente e — quando fornecida — uma rota OSRM sobrepostos.
 */
export function MapaOperacional({
  fazendas,
  equipamentos,
  estados,
  selecionado,
  aoSelecionar,
  focar,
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
  /** Voa até este [lat, lon]: o enquadramento passa a ser só ele, aproximado. */
  focar?: [number, number] | null;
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
  const idsFazenda = new Set(fazendas.map((f) => f.id));
  const geos = GEOFENCES.filter((g) => idsFazenda.has(g.fazendaId));

  const pontos = useMemo(() => {
    // Com foco, o enquadramento é SÓ o ponto focado — é o "voar até o trator".
    if (focar) return [focar];
    const lista: Array<[number, number]> = [];
    for (const f of fazendas) lista.push([f.lat, f.lon]);
    for (const g of geos) lista.push(...g.pontos);
    for (const e of estados) lista.push([e.telemetria.lat, e.telemetria.lon]);
    if (rota) lista.push(...rota);
    return lista;
  }, [fazendas, geos, estados, rota, focar]);

  // Todo hook abaixo precisa rodar incondicionalmente (Rules of Hooks) — o early
  // return "sem posições" só acontece depois, na hora de decidir o que renderizar.
  const margem = 0.006;
  const lats = pontos.length ? pontos.map((p) => p[0]) : [0];
  const lons = pontos.length ? pontos.map((p) => p[1]) : [0];
  const minLat = Math.min(...lats) - margem,
    maxLat = Math.max(...lats) + margem;
  const minLon = Math.min(...lons) - margem,
    maxLon = Math.max(...lons) + margem;
  const L = 1000;
  const A = Math.round((L * (maxLat - minLat)) / Math.max(0.0001, maxLon - minLon)) || 600;

  const px = (lon: number) => ((lon - minLon) / (maxLon - minLon)) * L;
  const py = (lat: number) => A - ((lat - minLat) / (maxLat - minLat)) * A;

  const template = tileUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const tiles = useMemo(() => {
    if (!pontos.length) return [];
    const z = escolherZoom(minLon, maxLon);
    const n = 2 ** z;
    const txMin = Math.floor(lon2frac(minLon) * n);
    const txMax = Math.floor(lon2frac(maxLon) * n);
    const tyMin = Math.floor(lat2frac(maxLat) * n);
    const tyMax = Math.floor(lat2frac(minLat) * n);
    const saida: Array<{ chave: string; url: string; x: number; y: number; w: number; h: number }> =
      [];
    for (let tx = txMin; tx <= txMax; tx++) {
      for (let ty = tyMin; ty <= tyMax; ty++) {
        if (saida.length >= 120) break; // trava de segurança — nunca dispara uma avalanche de requisições
        const x1 = px(tile2lon(tx, z)),
          x2 = px(tile2lon(tx + 1, z));
        const y1 = py(tile2lat(ty, z)),
          y2 = py(tile2lat(ty + 1, z));
        saida.push({
          chave: `${z}/${tx}/${ty}`,
          url: template
            .replace("{z}", String(z))
            .replace("{x}", String(tx))
            .replace("{y}", String(ty)),
          x: Math.min(x1, x2),
          y: Math.min(y1, y2),
          w: Math.abs(x2 - x1),
          h: Math.abs(y2 - y1),
        });
      }
    }
    return saida;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minLon, maxLon, minLat, maxLat, template, pontos.length]);

  if (!pontos.length) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Sem posições para exibir.
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg border border-linha bg-[oklch(0.21_0.016_250)]"
      style={{ height: altura }}
    >
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="h-full w-full"
        role="img"
        aria-label="Mapa operacional da frota com corpos d'água e risco por equipamento"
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
          <g opacity={0.85}>
            {tiles.map((t) => (
              <image
                key={t.chave}
                href={t.url}
                x={t.x}
                y={t.y}
                width={t.w}
                height={t.h}
                preserveAspectRatio="none"
                onError={() => setTilesComFalha(true)}
              />
            ))}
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
          const cor = g.tipo === "declive" ? "var(--risco-moderado)" : "var(--agua)";
          return (
            <g key={g.id}>
              <polygon
                points={d}
                fill={cor}
                fillOpacity={g.tipo === "declive" ? 0.14 : 0.28}
                stroke={cor}
                strokeWidth={2}
                strokeOpacity={0.8}
              />
              <text
                x={px(g.pontos[0]![1])}
                y={py(g.pontos[0]![0]) - 6}
                fill={cor}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {g.nome}
              </text>
            </g>
          );
        })}

        {fazendas.map((f) => (
          <g key={f.id}>
            <rect
              x={px(f.lon) - 5}
              y={py(f.lat) - 5}
              width={10}
              height={10}
              fill="var(--muted-foreground)"
            />
            <text x={px(f.lon) + 10} y={py(f.lat) + 4} fill="var(--muted-foreground)" fontSize={13}>
              {f.nome}
            </text>
          </g>
        ))}

        {estados.map((e) => {
          const eq = equipamentos.find((x) => x.id === e.equipamentoId);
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
              onClick={() => aoSelecionar?.(e.equipamentoId)}
              style={{ cursor: aoSelecionar ? "pointer" : "default" }}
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
                    fontSize={14}
                    fontWeight={600}
                  >
                    {eq.nome}
                  </text>
                  <text x={x + 24} y={y + 10} fill="var(--muted-foreground)" fontSize={13}>
                    Score {e.avaliacao.score} · água {e.avaliacao.features.distanciaAguaM} m
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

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
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-painel/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">
        {tilesComFalha
          ? "tiles indisponíveis — exibindo grade"
          : atribuicao || "© OpenStreetMap contributors"}
      </div>
    </div>
  );
}
