import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { h as useCatalogo } from "./estado-DEL90OQy.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/mapa-DPm0LMPo.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var COR = {
	baixo: "var(--risco-baixo)",
	moderado: "var(--risco-moderado)",
	alto: "var(--risco-alto)",
	critico: "var(--risco-critico)"
};
function lon2frac(lon) {
	return (lon + 180) / 360;
}
function lat2frac(lat) {
	const r = lat * Math.PI / 180;
	return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
}
function tile2lon(x, z) {
	return x / 2 ** z * 360 - 180;
}
function tile2lat(y, z) {
	const n = Math.PI - 2 * Math.PI * y / 2 ** z;
	return 180 / Math.PI * Math.atan(.5 * (Math.exp(n) - Math.exp(-n)));
}
function escolherZoom(minLon, maxLon, alvoTiles = 6) {
	const vao = Math.max(4e-4, maxLon - minLon);
	return Math.min(17, Math.max(3, Math.round(Math.log2(360 * alvoTiles / vao))));
}
/**
* Mapa operacional em SVG: tiles reais do OpenStreetMap (raster, configurável em
* /configuracoes) por baixo, com geofences, equipamentos coloridos por faixa de
* risco, trilha recente e — quando fornecida — uma rota OSRM sobrepostos.
*/
function MapaOperacional({ fazendas, equipamentos, estados, selecionado, aoSelecionar, altura = 460, tileUrl, atribuicao, rota }) {
	const [foco, setFoco] = (0, import_react.useState)(null);
	const [tilesComFalha, setTilesComFalha] = (0, import_react.useState)(false);
	const { GEOFENCES } = useCatalogo();
	const idsFazenda = new Set(fazendas.map((f) => f.id));
	const geos = GEOFENCES.filter((g) => idsFazenda.has(g.fazendaId));
	const pontos = (0, import_react.useMemo)(() => {
		const lista = [];
		for (const f of fazendas) lista.push([f.lat, f.lon]);
		for (const g of geos) lista.push(...g.pontos);
		for (const e of estados) lista.push([e.telemetria.lat, e.telemetria.lon]);
		if (rota) lista.push(...rota);
		return lista;
	}, [
		fazendas,
		geos,
		estados,
		rota
	]);
	const margem = .006;
	const lats = pontos.length ? pontos.map((p) => p[0]) : [0];
	const lons = pontos.length ? pontos.map((p) => p[1]) : [0];
	const minLat = Math.min(...lats) - margem, maxLat = Math.max(...lats) + margem;
	const minLon = Math.min(...lons) - margem, maxLon = Math.max(...lons) + margem;
	const L = 1e3;
	const A = Math.round(L * (maxLat - minLat) / Math.max(1e-4, maxLon - minLon)) || 600;
	const px = (lon) => (lon - minLon) / (maxLon - minLon) * L;
	const py = (lat) => A - (lat - minLat) / (maxLat - minLat) * A;
	const template = tileUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
	const tiles = (0, import_react.useMemo)(() => {
		if (!pontos.length) return [];
		const z = escolherZoom(minLon, maxLon);
		const n = 2 ** z;
		const txMin = Math.floor(lon2frac(minLon) * n);
		const txMax = Math.floor(lon2frac(maxLon) * n);
		const tyMin = Math.floor(lat2frac(maxLat) * n);
		const tyMax = Math.floor(lat2frac(minLat) * n);
		const saida = [];
		for (let tx = txMin; tx <= txMax; tx++) for (let ty = tyMin; ty <= tyMax; ty++) {
			if (saida.length >= 120) break;
			const x1 = px(tile2lon(tx, z)), x2 = px(tile2lon(tx + 1, z));
			const y1 = py(tile2lat(ty, z)), y2 = py(tile2lat(ty + 1, z));
			saida.push({
				chave: `${z}/${tx}/${ty}`,
				url: template.replace("{z}", String(z)).replace("{x}", String(tx)).replace("{y}", String(ty)),
				x: Math.min(x1, x2),
				y: Math.min(y1, y2),
				w: Math.abs(x2 - x1),
				h: Math.abs(y2 - y1)
			});
		}
		return saida;
	}, [
		minLon,
		maxLon,
		minLat,
		maxLat,
		template,
		pontos.length
	]);
	if (!pontos.length) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex h-64 items-center justify-center text-sm text-muted-foreground",
		children: "Sem posições para exibir."
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative w-full overflow-hidden rounded-lg border border-linha bg-[oklch(0.21_0.016_250)]",
		style: { height: altura },
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
				viewBox: `0 0 ${L} ${A}`,
				className: "h-full w-full",
				role: "img",
				"aria-label": "Mapa operacional da frota com corpos d'água e risco por equipamento",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pattern", {
						id: "grade",
						width: "50",
						height: "50",
						patternUnits: "userSpaceOnUse",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
							d: "M 50 0 L 0 0 0 50",
							fill: "none",
							stroke: "var(--linha)",
							strokeWidth: "0.6",
							opacity: "0.5"
						})
					}) }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						width: L,
						height: A,
						fill: "url(#grade)"
					}),
					!tilesComFalha && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
						opacity: .85,
						children: tiles.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("image", {
							href: t.url,
							x: t.x,
							y: t.y,
							width: t.w,
							height: t.h,
							preserveAspectRatio: "none",
							onError: () => setTilesComFalha(true)
						}, t.chave))
					}),
					rota && rota.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
						points: rota.map(([lat, lon]) => `${px(lon)},${py(lat)}`).join(" "),
						fill: "none",
						stroke: "var(--ia)",
						strokeWidth: 3,
						strokeDasharray: "7 5",
						strokeLinecap: "round",
						opacity: .9
					}),
					geos.map((g) => {
						const d = g.pontos.map((p) => `${px(p[1])},${py(p[0])}`).join(" ");
						const cor = g.tipo === "declive" ? "var(--risco-moderado)" : "var(--agua)";
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", {
							points: d,
							fill: cor,
							fillOpacity: g.tipo === "declive" ? .14 : .28,
							stroke: cor,
							strokeWidth: 2,
							strokeOpacity: .8
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
							x: px(g.pontos[0][1]),
							y: py(g.pontos[0][0]) - 6,
							fill: cor,
							fontSize: 13,
							fontFamily: "var(--font-mono)",
							children: g.nome
						})] }, g.id);
					}),
					fazendas.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x: px(f.lon) - 5,
						y: py(f.lat) - 5,
						width: 10,
						height: 10,
						fill: "var(--muted-foreground)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: px(f.lon) + 10,
						y: py(f.lat) + 4,
						fill: "var(--muted-foreground)",
						fontSize: 13,
						children: f.nome
					})] }, f.id)),
					estados.map((e) => {
						const eq = equipamentos.find((x) => x.id === e.equipamentoId);
						if (!eq) return null;
						const x = px(e.telemetria.lon), y = py(e.telemetria.lat);
						const ativo = selecionado === e.equipamentoId || foco === e.equipamentoId;
						const cor = COR[e.avaliacao.faixa];
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
							onMouseEnter: () => setFoco(e.equipamentoId),
							onMouseLeave: () => setFoco(null),
							onClick: () => aoSelecionar?.(e.equipamentoId),
							style: { cursor: aoSelecionar ? "pointer" : "default" },
							children: [
								e.avaliacao.faixa === "critico" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: x,
									cy: y,
									r: 18,
									fill: cor,
									fillOpacity: .18
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: x,
									cy: y,
									r: ativo ? 11 : 8,
									fill: cor,
									stroke: "var(--background)",
									strokeWidth: 2
								}),
								!e.online && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
									x: x - 3,
									y: y - 3,
									width: 6,
									height: 6,
									fill: "var(--background)"
								}),
								e.telemetria.posicaoFallback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: `M ${x - 14} ${y - 14} L ${x + 14} ${y + 14}`,
									stroke: "var(--degradado)",
									strokeWidth: 2
								}),
								ativo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
										x: x + 14,
										y: y - 26,
										width: 230,
										height: 46,
										rx: 6,
										fill: "var(--popover)",
										stroke: "var(--linha)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
										x: x + 24,
										y: y - 8,
										fill: "var(--foreground)",
										fontSize: 14,
										fontWeight: 600,
										children: eq.nome
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("text", {
										x: x + 24,
										y: y + 10,
										fill: "var(--muted-foreground)",
										fontSize: 13,
										children: [
											"Score ",
											e.avaliacao.score,
											" · água ",
											e.avaliacao.features.distanciaAguaM,
											" m"
										]
									})
								] })
							]
						}, e.equipamentoId);
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-2 rounded-md border border-linha bg-painel/90 px-2 py-1.5 text-[11px]",
				children: [
					[
						"baixo",
						"moderado",
						"alto",
						"critico"
					].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1 text-muted-foreground",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "inline-block size-2.5 rounded-full",
							style: { background: COR[f] }
						}), f === "critico" ? "crítico" : f]
					}, f)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1 text-muted-foreground",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "inline-block size-2.5",
							style: { background: "var(--agua)" }
						}), " corpo d'água"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-muted-foreground",
						children: "■ quadrado interno = sem contato · ╲ = posição em fallback"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute bottom-2 right-2 rounded bg-painel/80 px-1.5 py-0.5 text-[10px] text-muted-foreground",
				children: tilesComFalha ? "tiles indisponíveis — exibindo grade" : atribuicao || "© OpenStreetMap contributors"
			})
		]
	});
}
//#endregion
export { MapaOperacional as t };
