import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { $ as KeyRound, S as ShieldCheck, bt as Check, k as RotateCcw, l as TriangleAlert, ut as Copy } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { a as restaurarCredencial, i as gerarHash, n as conferirSenha, o as salvarCredencial, r as credencialAtual } from "./acesso-local-ra61w6UE.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/acesso-local-D42tI_Oi.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function AcessoLocal() {
	const [atual, setAtual] = (0, import_react.useState)(null);
	const [email, setEmail] = (0, import_react.useState)("");
	const [senhaAtual, setSenhaAtual] = (0, import_react.useState)("");
	const [senhaNova, setSenhaNova] = (0, import_react.useState)("");
	const [senhaConfirma, setSenhaConfirma] = (0, import_react.useState)("");
	const [erro, setErro] = (0, import_react.useState)(null);
	const [ok, setOk] = (0, import_react.useState)(null);
	const [salvando, setSalvando] = (0, import_react.useState)(false);
	const [hashGerado, setHashGerado] = (0, import_react.useState)(null);
	const [copiado, setCopiado] = (0, import_react.useState)(false);
	const recarregar = () => {
		const c = credencialAtual();
		setAtual(c);
		setEmail(c.email);
	};
	(0, import_react.useEffect)(recarregar, []);
	const trocar = async () => {
		setErro(null);
		setOk(null);
		if (!atual) return;
		if (!await conferirSenha(senhaAtual, atual.hash)) {
			setErro("A senha atual não confere.");
			return;
		}
		if (senhaNova.length < 8) {
			setErro("A senha nova precisa ter pelo menos 8 caracteres.");
			return;
		}
		if (senhaNova !== senhaConfirma) {
			setErro("A confirmação não bate com a senha nova.");
			return;
		}
		if (!email.trim().includes("@")) {
			setErro("Informe um e-mail válido.");
			return;
		}
		setSalvando(true);
		try {
			const nova = await salvarCredencial(email, senhaNova);
			setAtual(nova);
			setSenhaAtual("");
			setSenhaNova("");
			setSenhaConfirma("");
			setOk("Credencial atualizada neste navegador. Ela já vale no próximo login.");
			setHashGerado(nova.hash);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar a credencial.");
		} finally {
			setSalvando(false);
		}
	};
	const restaurar = () => {
		restaurarCredencial();
		recarregar();
		setHashGerado(null);
		setOk("Credencial local removida deste navegador. Voltou a valer a variável de ambiente ou o padrão de fábrica.");
	};
	const gerarSomenteHash = async () => {
		setErro(null);
		if (senhaNova.length < 8) {
			setErro("Digite a senha desejada no campo \"Senha nova\" (mínimo 8 caracteres) para gerar o hash.");
			return;
		}
		setHashGerado(await gerarHash(senhaNova));
		setOk("Hash gerado. Cole em VITE_ACESSO_LOCAL_HASH na Vercel — a senha em si nunca sai daqui.");
	};
	const rotuloOrigem = atual?.origem === "localStorage" ? "salva neste navegador" : atual?.origem === "variavel-de-ambiente" ? "definida por variável de ambiente" : "padrão de fábrica";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Acesso local",
			descricao: "Credencial de entrada que não depende do Supabase. Serve para trabalhar e apresentar a plataforma enquanto o banco não está ligado.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
				to: "/configuracoes",
				className: "selo selo-neutro",
				children: "Ir para Configurações"
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 gap-4 lg:grid-cols-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, {
						className: "size-4 text-primary",
						"aria-hidden": true
					}), " Credencial em uso"]
				}),
				children: !atual ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-muted-foreground",
					children: "Carregando…"
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
						className: "grid grid-cols-2 gap-3 text-sm",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
								className: "text-[11px] uppercase tracking-wide text-muted-foreground",
								children: "E-mail"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
								className: "numero truncate",
								children: atual.email
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
								className: "text-[11px] uppercase tracking-wide text-muted-foreground",
								children: "Origem"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `selo ${atual.origem === "padrao" ? "selo-moderado" : "selo-baixo"}`,
								children: rotuloOrigem
							}) })] }),
							atual.alteradaEm && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "col-span-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-[11px] uppercase tracking-wide text-muted-foreground",
									children: "Alterada em"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
									className: "numero",
									children: dataHora(atual.alteradaEm)
								})]
							})
						]
					}),
					atual.origem === "padrao" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex items-start gap-2 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco p-3 text-xs text-risco-moderado",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
							className: "mt-0.5 size-4 shrink-0",
							"aria-hidden": true
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "A senha de fábrica está embutida no JavaScript público do site. Troque-a abaixo — e, para valer em todos os dispositivos, defina também a variável de ambiente na Vercel." })]
					}),
					atual.origem === "localStorage" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
						tamanho: "sm",
						variante: "fantasma",
						className: "mt-3",
						onClick: restaurar,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, {
							className: "size-3.5",
							"aria-hidden": true
						}), " Descartar a credencial deste navegador"]
					})
				] })
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Trocar usuário e senha",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["Usuário de acesso", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: email,
								onChange: (e) => setEmail(e.target.value),
								type: "text",
								autoComplete: "username",
								className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["Senha atual", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: senhaAtual,
								onChange: (e) => setSenhaAtual(e.target.value),
								type: "password",
								autoComplete: "current-password",
								className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-xs text-muted-foreground",
								children: ["Senha nova", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: senhaNova,
									onChange: (e) => setSenhaNova(e.target.value),
									type: "password",
									autoComplete: "new-password",
									className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-xs text-muted-foreground",
								children: ["Confirmar senha nova", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: senhaConfirma,
									onChange: (e) => setSenhaConfirma(e.target.value),
									type: "password",
									autoComplete: "new-password",
									className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
								})]
							})]
						}),
						erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							role: "alert",
							className: "rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
							children: erro
						}),
						ok && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-md border border-risco-baixo/40 bg-risco-baixo-fraco px-3 py-2 text-xs text-risco-baixo",
							children: ok
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "primario",
								onClick: () => void trocar(),
								disabled: salvando,
								children: salvando ? "Salvando…" : "Salvar credencial"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
								variante: "secundario",
								onClick: () => void gerarSomenteHash(),
								children: "Só gerar o hash"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-muted-foreground",
							children: "A senha nunca é gravada em texto puro: guardamos apenas o hash PBKDF2-SHA256 com 150 000 iterações e salt próprio."
						})
					]
				})
			})]
		}),
		hashGerado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: "Levar esta credencial para todos os dispositivos",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-muted-foreground",
					children: "A troca acima vale só neste navegador. Para valer em qualquer dispositivo — e para tirar a senha de fábrica do código público — cadastre estas duas variáveis de ambiente no projeto da Vercel e faça um novo deploy:"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-2 space-y-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", {
						className: "numero block truncate rounded border border-linha bg-background px-2 py-1.5 text-xs",
						children: ["VITE_ACESSO_LOCAL_EMAIL = ", email]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", {
							className: "numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs",
							children: ["VITE_ACESSO_LOCAL_HASH = ", hashGerado]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							tamanho: "sm",
							titulo: "Copiar hash",
							onClick: () => {
								navigator.clipboard.writeText(hashGerado);
								setCopiado(true);
								setTimeout(() => setCopiado(false), 2e3);
							},
							children: copiado ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, {
								className: "size-3.5",
								"aria-hidden": true
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								className: "size-3.5",
								"aria-hidden": true
							})
						})]
					})]
				})]
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
						className: "size-4 text-primary",
						"aria-hidden": true
					}), " O que este acesso libera — e o que não libera"]
				}),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 gap-4 md:grid-cols-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-risco-baixo",
						children: "Libera"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
						className: "space-y-1 text-xs text-muted-foreground",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Dashboard, mapa operacional e ficha dos equipamentos" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Centro de alertas e inbox de ações da IA (lógica determinística)" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Central de simulação, comparação, relatórios e portfólio" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Trilha de auditoria e o seletor \"Visualizar como\"" })
						]
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-risco-alto",
						children: "Não libera"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
						className: "space-y-1 text-xs text-muted-foreground",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Salvar configurações e chaves de API no banco" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Convidar usuários e conceder papéis reais" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Provisionar rastreadores e emitir tokens" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "• Ler telemetria física, alertas reais e geofences do Supabase" })
						]
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-3 text-[11px] text-muted-foreground",
					children: "Isso é deliberado. Essas ações são verificadas no servidor, contra o papel gravado no banco — se o acesso local pudesse liberá-las, qualquer pessoa com o endereço público do site teria escrita no banco. Para ter superadmin de verdade, é preciso concluir a ligação com o Supabase: aplicar as migrações e cadastrar as variáveis de ambiente do servidor na Vercel."
				})]
			})
		})
	] });
}
//#endregion
export { AcessoLocal as component };
