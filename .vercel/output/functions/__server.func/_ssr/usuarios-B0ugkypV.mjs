import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { G as Mail, S as ShieldCheck, c as UserPlus } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { d as listarUsuarios, i as definirPapel, n as convidarUsuario } from "./admin.functions-DRygc-UJ.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/usuarios-B0ugkypV.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var PAPEIS = [
	"superadmin",
	"admin",
	"gestor",
	"analista",
	"tecnico",
	"condutor"
];
function Usuarios() {
	const [usuarios, setUsuarios] = (0, import_react.useState)([]);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [carregando, setCarregando] = (0, import_react.useState)(true);
	const [alterando, setAlterando] = (0, import_react.useState)(null);
	const [nome, setNome] = (0, import_react.useState)("");
	const [email, setEmail] = (0, import_react.useState)("");
	const [convidando, setConvidando] = (0, import_react.useState)(false);
	const [mensagemConvite, setMensagemConvite] = (0, import_react.useState)(null);
	const carregar = async () => {
		setCarregando(true);
		try {
			setUsuarios(await listarUsuarios());
			setErro(null);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao listar usuários — é preciso estar autenticado como superadmin.");
		} finally {
			setCarregando(false);
		}
	};
	(0, import_react.useEffect)(() => {
		carregar();
	}, []);
	const alternarPapel = async (userId, role, tem) => {
		setAlterando(`${userId}:${role}`);
		try {
			await definirPapel({ data: {
				userId,
				role,
				conceder: !tem
			} });
			await carregar();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao alterar papel.");
		} finally {
			setAlterando(null);
		}
	};
	const enviarConvite = async () => {
		if (!email.trim()) return;
		setConvidando(true);
		setMensagemConvite(null);
		try {
			await convidarUsuario({ data: {
				email: email.trim(),
				nome: nome.trim() || email.trim()
			} });
			setMensagemConvite(`Convite enviado para ${email}. Assim que o cadastro for concluído, atribua um papel abaixo.`);
			setNome("");
			setEmail("");
		} catch (e) {
			setMensagemConvite(null);
			setErro(e instanceof Error ? e.message : "Falha ao enviar convite — confirme que o SMTP está configurado no projeto Supabase.");
		} finally {
			setConvidando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Usuários e perfis",
			descricao: "Não existe cadastro público. Novos acessos reais nascem de um convite por e-mail emitido aqui; o papel controla o que a conta pode fazer no backend, independentemente da lente de visualização usada no app."
		}),
		erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
			children: erro
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mb-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: "Convidar novo usuário",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["Nome", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: nome,
								onChange: (e) => setNome(e.target.value),
								className: "mt-1 h-9 w-48 rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["E-mail", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "email",
								value: email,
								onChange: (e) => setEmail(e.target.value),
								className: "mt-1 h-9 w-64 rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
							variante: "primario",
							onClick: () => void enviarConvite(),
							disabled: convidando,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserPlus, {
									className: "size-4",
									"aria-hidden": true
								}),
								" ",
								convidando ? "Enviando…" : "Enviar convite"
							]
						})
					]
				}), mensagemConvite && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-2 flex items-center gap-1.5 text-xs text-risco-baixo",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mail, {
							className: "size-3.5",
							"aria-hidden": true
						}),
						" ",
						mensagemConvite
					]
				})]
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: `Usuários (${usuarios.length})`,
			semCorpo: true,
			children: carregando ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "p-4 text-sm text-muted-foreground",
				children: "Carregando…"
			}) : usuarios.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
				titulo: "Nenhum usuário",
				descricao: "Ainda não há usuários com perfil na plataforma."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "overflow-x-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "tabela",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Nome" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "E-mail" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Desde" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Ativo" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Papéis" })
					] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: usuarios.map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "font-medium",
							children: u.nome
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "text-muted-foreground",
							children: u.email
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							className: "numero text-xs text-muted-foreground",
							children: dataHora(u.created_at)
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `selo ${u.ativo ? "selo-baixo" : "selo-neutro"}`,
							children: u.ativo ? "ativo" : "inativo"
						}) }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-1",
							children: PAPEIS.map((p) => {
								const tem = u.papeis.includes(p);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									onClick: () => void alternarPapel(u.user_id, p, tem),
									disabled: alterando === `${u.user_id}:${p}`,
									className: `selo ${tem ? p === "superadmin" ? "selo-ia" : "selo-baixo" : "selo-neutro"}`,
									title: tem ? `Remover papel ${p}` : `Conceder papel ${p}`,
									children: [
										p === "superadmin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
											className: "size-3",
											"aria-hidden": true
										}),
										" ",
										p
									]
								}, p);
							})
						}) })
					] }, u.user_id)) })]
				})
			})
		})
	] });
}
//#endregion
export { Usuarios as component };
