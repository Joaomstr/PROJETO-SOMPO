import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as createServerRpc } from "./createServerRpc-B90ckaqP.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ambiente.functions-jwXFRfwF.js
/**
* Integração com APIs abertas (sem chave) + cache por célula geográfica e janela temporal.
*
* Regras do projeto:
*  - nunca consultar API pesada por posição bruta recebida: agregamos por célula;
*  - indisponibilidade externa gera degradação explícita, nunca valor "favorável" silencioso;
*  - sempre registrar fonte, horário da coleta, idade do dado e status do cache.
*/
var CELULA_GRAU = .05;
var TTL_CLIMA_MS = 900 * 1e3;
var TTL_AGUA_MS = 720 * 60 * 1e3;
var TTL_GEO_MS = 1440 * 60 * 1e3;
function celulaDe(lat, lon) {
	const a = Math.round(lat / CELULA_GRAU) * CELULA_GRAU;
	const b = Math.round(lon / CELULA_GRAU) * CELULA_GRAU;
	return `${a.toFixed(3)},${b.toFixed(3)}`;
}
var cache = /* @__PURE__ */ new Map();
function ler(chave, ttl) {
	const e = cache.get(chave);
	if (!e) return null;
	const idadeMs = Date.now() - e.em;
	return {
		valor: e.valor,
		idadeMs,
		status: idadeMs > ttl ? "expirado" : "hit"
	};
}
async function buscarClima(lat, lon) {
	const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation,soil_moisture_0_to_1cm,wind_speed_10m,temperature_2m&past_days=1&forecast_days=1&timezone=UTC`;
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), 7e3);
	try {
		const r = await fetch(url, { signal: ctrl.signal });
		if (!r.ok) throw new Error(`Open-Meteo respondeu ${r.status}`);
		const j = await r.json();
		const agora = Date.now();
		let idx = j.hourly.time.findIndex((t2) => (/* @__PURE__ */ new Date(t2 + "Z")).getTime() > agora);
		idx = idx <= 0 ? j.hourly.time.length - 1 : idx - 1;
		const soma24 = j.hourly.precipitation.slice(Math.max(0, idx - 23), idx + 1).reduce((a, b) => a + (b ?? 0), 0);
		return {
			precipitacao1hMm: Number(j.hourly.precipitation[idx] ?? 0),
			precipitacao24hMm: Number(soma24.toFixed(1)),
			umidadeSoloPct: Number(((j.hourly.soil_moisture_0_to_1cm[idx] ?? .25) * 100).toFixed(1)),
			ventoKmh: Number(j.hourly.wind_speed_10m[idx] ?? 0),
			temperaturaC: Number(j.hourly.temperature_2m[idx] ?? 0),
			fonte: "Open-Meteo (aberta, sem chave)",
			coletadoEm: (/* @__PURE__ */ new Date()).toISOString()
		};
	} finally {
		clearTimeout(t);
	}
}
async function climaComCache(lat, lon) {
	const celula = celulaDe(lat, lon);
	const chave = `clima:${celula}`;
	const cached = ler(chave, TTL_CLIMA_MS);
	if (cached && cached.status === "hit") return {
		...cached.valor,
		cache: "hit",
		idadeSegundos: Math.round(cached.idadeMs / 1e3),
		celula,
		degradado: false
	};
	try {
		const valor = await buscarClima(lat, lon);
		cache.set(chave, {
			valor,
			em: Date.now()
		});
		return {
			...valor,
			cache: "miss",
			idadeSegundos: 0,
			celula,
			degradado: false
		};
	} catch (e) {
		if (cached) return {
			...cached.valor,
			cache: "expirado",
			idadeSegundos: Math.round(cached.idadeMs / 1e3),
			celula,
			degradado: true
		};
		throw new Error(`Serviço de clima indisponível para a célula ${celula}: ${e instanceof Error ? e.message : "erro desconhecido"}`);
	}
}
var obterClima_createServerFn_handler = createServerRpc({
	id: "f2997941d02567df8c78d705fd435ea18bfbdec0b5b5b0618a1bb2cd05514b73",
	name: "obterClima",
	filename: "src/dominio/ambiente.functions.ts"
}, (opts) => obterClima.__executeServer(opts));
var obterClima = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(obterClima_createServerFn_handler, async ({ data }) => climaComCache(data.lat, data.lon));
async function buscarCorposDeAguaOverpass(lat, lon, raioM, urlBase) {
	const q = `[out:json][timeout:20];(way["natural"="water"](around:${raioM},${lat},${lon});way["waterway"~"river|stream|canal"](around:${raioM},${lat},${lon}););out geom 40;`;
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), 2e4);
	try {
		const r = await fetch(urlBase || "https://overpass-api.de/api/interpreter", {
			method: "POST",
			body: "data=" + encodeURIComponent(q),
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			signal: ctrl.signal
		});
		if (!r.ok) throw new Error(`Overpass respondeu ${r.status}`);
		return (await r.json()).elements.filter((e) => e.geometry?.length || e.center).map((e) => {
			const geometria = e.geometry?.map((p) => [p.lat, p.lon]);
			const centro = e.center ?? (geometria ? {
				lat: geometria[0][0],
				lon: geometria[0][1]
			} : {
				lat,
				lon
			});
			return {
				nome: e.tags?.["name"] ?? "Corpo d'água sem nome",
				lat: centro.lat,
				lon: centro.lon,
				tipo: e.tags?.["waterway"] ?? e.tags?.["natural"] ?? "water",
				...geometria && geometria.length >= 3 ? { geometria } : {}
			};
		});
	} finally {
		clearTimeout(t);
	}
}
/** Versão cacheada reutilizável no servidor (mesma lógica do serverFn público). */
async function corposDeAguaComCache(lat, lon, raioM = 4e3, urlBase) {
	const celula = celulaDe(lat, lon);
	const chave = `agua:${celula}`;
	const cached = ler(chave, TTL_AGUA_MS);
	if (cached && cached.status === "hit") return {
		corpos: cached.valor,
		fonte: "Overpass API / OpenStreetMap",
		coletadoEm: new Date(Date.now() - cached.idadeMs).toISOString(),
		idadeSegundos: Math.round(cached.idadeMs / 1e3),
		cache: "hit",
		celula,
		degradado: false
	};
	try {
		const corpos = await buscarCorposDeAguaOverpass(lat, lon, raioM, urlBase);
		cache.set(chave, {
			valor: corpos,
			em: Date.now()
		});
		return {
			corpos,
			fonte: "Overpass API / OpenStreetMap",
			coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			idadeSegundos: 0,
			cache: "miss",
			celula,
			degradado: false
		};
	} catch (e) {
		if (cached) return {
			corpos: cached.valor,
			fonte: "Overpass API / OpenStreetMap (cache expirado)",
			coletadoEm: new Date(Date.now() - cached.idadeMs).toISOString(),
			idadeSegundos: Math.round(cached.idadeMs / 1e3),
			cache: "expirado",
			celula,
			degradado: true
		};
		return {
			corpos: [],
			fonte: `Overpass indisponível: ${e instanceof Error ? e.message : "erro"}`,
			coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			idadeSegundos: 0,
			cache: "indisponivel",
			celula,
			degradado: true
		};
	}
}
var obterCorposDeAgua_createServerFn_handler = createServerRpc({
	id: "ed4efe30e7775293be192aaf76139abd53b287c666ae12697c59a12d80c37edb",
	name: "obterCorposDeAgua",
	filename: "src/dominio/ambiente.functions.ts"
}, (opts) => obterCorposDeAgua.__executeServer(opts));
var obterCorposDeAgua = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(obterCorposDeAgua_createServerFn_handler, async ({ data }) => corposDeAguaComCache(data.lat, data.lon, data.raioM ?? 4e3));
async function regiaoComCache(lat, lon) {
	const celula = celulaDe(lat, lon);
	const chave = `geo:${celula}`;
	const cached = ler(chave, TTL_GEO_MS);
	if (cached && cached.status === "hit") return {
		regiao: cached.valor,
		cache: "hit",
		celula,
		degradado: false
	};
	try {
		const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14`, { headers: { "User-Agent": "agro-risco-farm-guardian/1.0 (contato: superadmin@farmguardian.ai)" } });
		if (!r.ok) throw new Error(String(r.status));
		const regiao = (await r.json()).display_name ?? "Região não identificada";
		cache.set(chave, {
			valor: regiao,
			em: Date.now()
		});
		return {
			regiao,
			cache: "miss",
			celula,
			degradado: false
		};
	} catch {
		return {
			regiao: "Região indisponível (geocodificação offline)",
			cache: "indisponivel",
			celula,
			degradado: true
		};
	}
}
var obterRegiao_createServerFn_handler = createServerRpc({
	id: "3aad2a382772d0a7ab268c08b61d3671930334db420905633680b39b0c3462e0",
	name: "obterRegiao",
	filename: "src/dominio/ambiente.functions.ts"
}, (opts) => obterRegiao.__executeServer(opts));
var obterRegiao = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(obterRegiao_createServerFn_handler, async ({ data }) => regiaoComCache(data.lat, data.lon));
//#endregion
export { obterClima_createServerFn_handler, obterCorposDeAgua_createServerFn_handler, obterRegiao_createServerFn_handler };
