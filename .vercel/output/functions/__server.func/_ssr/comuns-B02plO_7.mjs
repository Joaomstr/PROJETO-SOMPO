import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { et as Inbox } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/comuns-B02plO_7.js
var import_jsx_runtime = require_jsx_runtime();
function Painel({ titulo, acoes, children, className = "", semCorpo = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: `painel ${className}`,
		children: [(titulo || acoes) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "painel-cabecalho",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "painel-titulo",
				children: titulo
			}), acoes]
		}), semCorpo ? children : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "painel-corpo",
			children
		})]
	});
}
function KPI({ rotulo, valor, sufixo, detalhe, tom = "neutro", icone }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "painel px-4 py-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
					children: rotulo
				}), icone]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `numero mt-1 text-3xl font-semibold leading-none ${tom === "critico" ? "text-risco-critico" : tom === "alto" ? "text-risco-alto" : tom === "moderado" ? "text-risco-moderado" : tom === "baixo" ? "text-risco-baixo" : tom === "ia" ? "text-ia" : "text-foreground"}`,
				children: [valor, sufixo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "ml-1 text-base font-normal text-muted-foreground",
					children: sufixo
				})]
			}),
			detalhe && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1.5 text-xs text-muted-foreground",
				children: detalhe
			})
		]
	});
}
function Vazio({ titulo, descricao, acao }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex flex-col items-center justify-center gap-2 px-6 py-12 text-center",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Inbox, {
				className: "size-8 text-muted-foreground",
				"aria-hidden": true
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm font-medium text-foreground",
				children: titulo
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "max-w-md text-xs text-muted-foreground",
				children: descricao
			}),
			acao
		]
	});
}
function Esqueleto({ className = "h-4 w-full" }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `esqueleto ${className}`,
		"aria-hidden": true
	});
}
function EsqueletoPainel({ linhas = 5 }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "space-y-2 p-4",
		children: Array.from({ length: linhas }).map((_, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Esqueleto, { className: `h-6 ${i % 3 === 0 ? "w-3/4" : "w-full"}` }, i))
	});
}
function Campo({ rotulo, valor, mono = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "min-w-0",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
			className: "text-[11px] uppercase tracking-wide text-muted-foreground",
			children: rotulo
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
			className: `truncate text-sm text-foreground ${mono ? "numero" : ""}`,
			children: valor
		})]
	});
}
function Botao({ children, onClick, variante = "secundario", tamanho = "md", type = "button", disabled, titulo, className = "" }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type,
		onClick,
		disabled,
		title: titulo,
		className: `inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variante === "primario" ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : variante === "perigo" ? "border-destructive/60 bg-destructive/15 text-risco-critico hover:bg-destructive/25" : variante === "ia" ? "border-ia/50 bg-ia-fraco text-ia hover:bg-ia/20" : variante === "fantasma" ? "border-transparent bg-transparent text-muted-foreground hover:bg-superficie-alta hover:text-foreground" : "border-linha bg-superficie-alta text-foreground hover:bg-accent"} ${tamanho === "sm" ? "h-7 px-2 text-xs" : "h-9 px-3 text-sm"} ${className}`,
		children
	});
}
function baixarCSV(nome, linhas) {
	if (!linhas.length) return;
	const colunas = Object.keys(linhas[0]);
	const escapar = (v) => `"${String(v ?? "").replace(/"/g, "\"\"").replace(/\n/g, " ")}"`;
	const csv = [colunas.join(";"), ...linhas.map((l) => colunas.map((c) => escapar(l[c])).join(";"))].join("\n");
	const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
	const a = document.createElement("a");
	a.href = url;
	a.download = nome;
	a.click();
	URL.revokeObjectURL(url);
}
function tempoRelativo(iso) {
	const d = Date.now() - new Date(iso).getTime();
	const m = Math.round(d / 6e4);
	if (m < 1) return "agora";
	if (m < 60) return `há ${m} min`;
	const h = Math.round(m / 60);
	if (h < 24) return `há ${h} h`;
	return `há ${Math.round(h / 24)} d`;
}
function dataHora(iso) {
	return new Date(iso).toLocaleString("pt-BR", {
		day: "2-digit",
		month: "2-digit",
		hour: "2-digit",
		minute: "2-digit"
	});
}
//#endregion
export { Painel as a, dataHora as c, KPI as i, tempoRelativo as l, Campo as n, Vazio as o, EsqueletoPainel as r, baixarCSV as s, Botao as t };
