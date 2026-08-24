import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { St as Building2, W as MapPin } from "../_libs/lucide-react.mjs";
import { g as Link, v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as useEstado, h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/selecionar-unidade-nQqh6cqF.js
var import_jsx_runtime = require_jsx_runtime();
function Selecionar() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const navigate = useNavigate();
	const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? catalogo.FAZENDAS.map((f) => f.id);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mx-auto max-w-5xl p-6",
		id: "conteudo",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-xl font-semibold",
				children: "Selecione o cliente e a unidade"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-xs text-muted-foreground",
				children: "A segregação por cliente e fazenda define quais equipamentos, alertas e trilhas de auditoria ficam visíveis para o seu perfil."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-6 space-y-6",
				children: catalogo.CLIENTES.map((c) => {
					const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "painel",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
							className: "painel-cabecalho",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, {
										className: "size-4 text-primary",
										"aria-hidden": true
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "text-sm font-semibold",
										children: c.nome
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-neutro numero",
										children: c.apolice
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs text-muted-foreground",
								children: c.segmento
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3",
							children: fazendas.map((f) => {
								const liberada = permitidas.includes(f.id);
								const equipamentos = catalogo.EQUIPAMENTOS.filter((e) => e.fazendaId === f.id).length;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									disabled: !liberada,
									onClick: () => {
										motor?.trocarFazenda(f.id);
										navigate({ to: "/painel" });
									},
									className: "rounded-lg border border-linha bg-superficie p-3 text-left transition-colors enabled:hover:bg-superficie-alta disabled:opacity-40",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-sm font-medium",
											children: f.nome
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "mt-0.5 flex items-center gap-1 text-xs text-muted-foreground",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, {
													className: "size-3",
													"aria-hidden": true
												}),
												" ",
												f.municipio,
												"/",
												f.uf,
												" · ",
												f.areaHa,
												" ",
												"ha"
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "numero mt-2 text-xs text-muted-foreground",
											children: [equipamentos, " equipamentos monitorados"]
										}),
										!liberada && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-1 text-[11px] text-risco-alto",
											children: "Sem permissão para este perfil"
										})
									]
								}, f.id);
							})
						})]
					}, c.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-6 text-xs text-muted-foreground",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/painel",
					className: "text-primary underline-offset-4 hover:underline",
					children: "Voltar ao painel"
				})
			})
		]
	});
}
//#endregion
export { Selecionar as component };
