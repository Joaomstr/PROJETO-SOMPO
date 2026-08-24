import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { K as MailCheck, l as TriangleAlert } from "../_libs/lucide-react.mjs";
import { t as Botao } from "./comuns-B02plO_7.mjs";
import { t as supabase } from "./client-BH36c4Ch.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/recuperar-acesso-Dt_WAMjs.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Recuperar() {
	const [enviado, setEnviado] = (0, import_react.useState)(false);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [carregando, setCarregando] = (0, import_react.useState)(false);
	const [email, setEmail] = (0, import_react.useState)("");
	const enviar = async () => {
		setCarregando(true);
		setErro(null);
		try {
			const { error } = await supabase.auth.resetPasswordForEmail(email, typeof window !== "undefined" ? { redirectTo: `${window.location.origin}/` } : {});
			if (error) throw error;
			setEnviado(true);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao solicitar redefinição.");
		} finally {
			setCarregando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex min-h-screen items-center justify-center p-6",
		id: "conteudo",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-md painel p-6",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "text-lg font-semibold",
					children: "Recuperar acesso"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1 text-xs text-muted-foreground",
					children: "Envio real via Supabase Auth. Requer que o servidor de e-mail (SMTP) do projeto esteja configurado — sem isso, o Supabase não consegue entregar a mensagem mesmo que a solicitação seja aceita."
				}),
				enviado ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-5 flex items-start gap-3 rounded-md border border-primary/40 bg-primary/10 p-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MailCheck, {
						className: "mt-0.5 size-4 text-primary",
						"aria-hidden": true
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm",
						children: "Se o endereço existir, um link de redefinição foi enviado."
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 text-[11px] text-muted-foreground",
						children: [
							"Verifique a caixa de entrada (e o spam) de ",
							email,
							"."
						]
					})] })]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "mt-5 space-y-3",
					onSubmit: (e) => {
						e.preventDefault();
						enviar();
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs font-medium text-muted-foreground",
							children: ["E-mail", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "email",
								required: true,
								value: email,
								onChange: (e) => setEmail(e.target.value),
								className: "mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm"
							})]
						}),
						erro && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							role: "alert",
							className: "flex items-start gap-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
									className: "mt-0.5 size-3.5 shrink-0",
									"aria-hidden": true
								}),
								" ",
								erro
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							type: "submit",
							variante: "primario",
							className: "w-full",
							disabled: carregando,
							children: carregando ? "Enviando…" : "Enviar instruções"
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-5 text-xs",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/",
						className: "text-primary underline-offset-4 hover:underline",
						children: "Voltar ao login"
					})
				})
			]
		})
	});
}
//#endregion
export { Recuperar as component };
