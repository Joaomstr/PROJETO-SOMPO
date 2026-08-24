import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { $ as KeyRound, l as TriangleAlert, r as Wrench, ut as Copy } from "../_libs/lucide-react.mjs";
import { a as Painel, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { p as provisionarDispositivo } from "./admin.functions-DRygc-UJ.mjs";
import { h as useCatalogo, v as useMotor } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/provisionamento-DztV_byz.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function Provisionamento() {
	const catalogo = useCatalogo();
	const motor = useMotor();
	const [deviceId, setDeviceId] = (0, import_react.useState)("");
	const [equipamentoId, setEquipamentoId] = (0, import_react.useState)("");
	const [apelido, setApelido] = (0, import_react.useState)("");
	const [firmware, setFirmware] = (0, import_react.useState)("REV J");
	const [intervalo, setIntervalo] = (0, import_react.useState)(10);
	const [temGps, setTemGps] = (0, import_react.useState)(false);
	const [temCan, setTemCan] = (0, import_react.useState)(false);
	const [calibrarPressao, setCalibrarPressao] = (0, import_react.useState)(false);
	const [pVMin, setPVMin] = (0, import_react.useState)(.5);
	const [pVMax, setPVMax] = (0, import_react.useState)(4.5);
	const [pBarMin, setPBarMin] = (0, import_react.useState)(0);
	const [pBarMax, setPBarMax] = (0, import_react.useState)(10);
	const [token, setToken] = (0, import_react.useState)(null);
	const [deviceIdCriado, setDeviceIdCriado] = (0, import_react.useState)(null);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [enviando, setEnviando] = (0, import_react.useState)(false);
	const equipamento = catalogo.EQUIPAMENTOS.find((e) => e.id === equipamentoId) ?? catalogo.EQUIPAMENTOS[0];
	const fazendaId = equipamento?.fazendaId ?? "";
	const provisionar = async () => {
		setErro(null);
		if (!deviceId.trim()) return setErro("Informe o identificador do dispositivo (deviceId).");
		if (!equipamento) return setErro("Cadastre ao menos um equipamento em /fazendas antes.");
		setEnviando(true);
		try {
			const r = await provisionarDispositivo({ data: {
				deviceId: deviceId.trim(),
				equipamentoId: equipamento.id,
				fazendaId,
				apelido,
				firmware,
				intervaloReporteS: intervalo,
				temGps,
				temCan,
				pressaoVMin: calibrarPressao ? pVMin : null,
				pressaoVMax: calibrarPressao ? pVMax : null,
				pressaoBarMin: calibrarPressao ? pBarMin : null,
				pressaoBarMax: calibrarPressao ? pBarMax : null
			} });
			setToken(r.token);
			setDeviceIdCriado(deviceId.trim());
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao provisionar dispositivo.");
		} finally {
			setEnviando(false);
		}
	};
	const origem = typeof window !== "undefined" ? window.location.origin : "";
	const backendUrl = token && deviceIdCriado ? `${origem}/api/public/telemetria?id=${deviceIdCriado}&token=${token}` : "";
	const exemploCurl = backendUrl ? `curl -X POST "${backendUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"device":"${deviceIdCriado}","profile":"physical","uptime_ms":1000,"sensors":{"ds18b20_ok":true,"dht22_ok":true,"mpu6050_ok":true},"temperature":{"ds18b20_c":92.5,"dht22_c":31},"humidity_percent":55,"imu":{"ax_g":0.02,"ay_g":0.01,"az_g":0.99,"tilt_deg":4,"vibration_g":0.05},"pressure":{"adc":2048,"gpio34_v":1.65,"sensor_input_v_est":3.3},"alert":false}'` : "";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: "Provisionamento de dispositivos",
		descricao: "Cada rastreador físico recebe um token único, exibido apenas uma vez. Guarde-o com segurança: ele é o que autentica o pacote de telemetria no endpoint público.",
		acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
			to: "/dispositivos",
			className: "selo selo-neutro",
			children: "Ver dispositivos provisionados"
		})
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grid grid-cols-1 gap-4 lg:grid-cols-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
			titulo: "Novo dispositivo",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-xs text-muted-foreground",
						children: ["Device ID (identificador do rastreador)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: deviceId,
							onChange: (e) => setDeviceId(e.target.value),
							placeholder: "ex.: TRATOR-0001",
							className: "numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-xs text-muted-foreground",
						children: ["Equipamento vinculado", catalogo.EQUIPAMENTOS.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
							titulo: "Nenhum equipamento cadastrado",
							descricao: "O rastreador precisa estar vinculado a um equipamento real para que a telemetria saiba a que máquina e fazenda pertence.",
							acao: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/fazendas",
								className: "selo selo-neutro",
								children: "Cadastrar frota"
							})
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
							value: equipamento?.id ?? "",
							onChange: (e) => setEquipamentoId(e.target.value),
							className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm",
							children: catalogo.EQUIPAMENTOS.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
								value: e.id,
								children: [
									e.nome,
									" · ",
									catalogo.FAZENDAS.find((f) => f.id === e.fazendaId)?.nome ?? "—"
								]
							}, e.id))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-xs text-muted-foreground",
						children: ["Apelido (opcional)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: apelido,
							onChange: (e) => setApelido(e.target.value),
							placeholder: "ex.: Trator do José — talhão 4",
							className: "mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["Firmware", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: firmware,
								onChange: (e) => setFirmware(e.target.value),
								className: "numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs text-muted-foreground",
							children: ["Intervalo de reporte (s)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								value: intervalo,
								onChange: (e) => setIntervalo(Number(e.target.value) || 30),
								className: "numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", {
						className: "rounded-md border border-linha p-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("legend", {
								className: "px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
								children: "Capacidades do hardware"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "flex items-center gap-2 text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: temGps,
										onChange: (e) => setTemGps(e.target.checked)
									}), "Tem GPS"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "flex items-center gap-2 text-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: temCan,
										onChange: (e) => setTemCan(e.target.checked)
									}), "Lê a ECU pela CAN"]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: "A SAM-001 REV J não tem nenhum dos dois: J4 é expansão futura e a CAN dela transmite quadro próprio em vez de ler J1939. Sem GPS, a posição usa a sede da fazenda e o pacote sai marcado como degradado."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", {
						className: "rounded-md border border-linha p-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("legend", {
								className: "px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
								children: "Calibração do sensor de pressão"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex items-center gap-2 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: calibrarPressao,
									onChange: (e) => setCalibrarPressao(e.target.checked)
								}), "Sensor de pressão escolhido e calibrado"]
							}),
							calibrarPressao ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] text-muted-foreground",
										children: ["V mín.", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											step: "0.05",
											value: pVMin,
											onChange: (e) => setPVMin(Number(e.target.value)),
											className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] text-muted-foreground",
										children: ["V máx.", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											step: "0.05",
											value: pVMax,
											onChange: (e) => setPVMax(Number(e.target.value)),
											className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] text-muted-foreground",
										children: ["bar mín.", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											step: "0.1",
											value: pBarMin,
											onChange: (e) => setPBarMin(Number(e.target.value)),
											className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] text-muted-foreground",
										children: ["bar máx.", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											step: "0.1",
											value: pBarMax,
											onChange: (e) => setPBarMax(Number(e.target.value)),
											className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
										})]
									})
								]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: [
									"Enquanto não for calibrado, o firmware continua enviando a tensão medida e o servidor a guarda — mas a pressão ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "não entra no score" }),
									". É o comportamento correto: converter tensão em bar sem conhecer o sensor produziria um número plausível e errado."
								]
							})
						]
					}),
					erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
						children: erro
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
						variante: "primario",
						className: "w-full",
						onClick: () => void provisionar(),
						disabled: enviando,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrench, {
								className: "size-4",
								"aria-hidden": true
							}),
							" ",
							enviando ? "Provisionando…" : "Provisionar e gerar token"
						]
					})
				]
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "space-y-4",
			children: [token ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
				titulo: "Token gerado — copie agora",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2 rounded-md border border-risco-alto/40 bg-risco-alto-fraco p-3 text-xs text-risco-alto",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
							className: "mt-0.5 size-4 shrink-0",
							"aria-hidden": true
						}), "Este token só é exibido uma vez. Se perdê-lo, reprovisione o dispositivo para gerar um novo."]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
							className: "numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs",
							children: token
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							tamanho: "sm",
							onClick: () => void navigator.clipboard.writeText(token),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								className: "size-3.5",
								"aria-hidden": true
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-4 text-xs font-semibold text-muted-foreground",
						children: [
							"1. Cole isto em ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "BACKEND_URL"
							}),
							", no",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "config.h"
							}),
							" da SAM-001:"
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-1 flex items-start gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
							className: "numero max-h-24 flex-1 overflow-auto rounded border border-linha bg-background p-2 text-[10.5px] leading-relaxed",
							children: backendUrl
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							tamanho: "sm",
							titulo: "Copiar BACKEND_URL",
							onClick: () => void navigator.clipboard.writeText(backendUrl),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								className: "size-3.5",
								"aria-hidden": true
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1.5 text-[11px] text-muted-foreground",
						children: "O token vai na URL porque o firmware REV J não tem como colocá-lo no corpo do JSON — assim ele autentica sem precisar de nenhuma alteração de código."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-xs font-semibold text-muted-foreground",
						children: "2. Teste de bancada, sem a placa:"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-1 flex items-start gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
							className: "numero max-h-40 flex-1 overflow-auto rounded border border-linha bg-background p-2 text-[10.5px] leading-relaxed",
							children: exemploCurl
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
							tamanho: "sm",
							titulo: "Copiar comando",
							onClick: () => void navigator.clipboard.writeText(exemploCurl),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								className: "size-3.5",
								"aria-hidden": true
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 text-[11px] text-muted-foreground",
						children: "Contrato completo em /documentacao. O primeiro pacote aparece em /dispositivos já com o score calculado no servidor, com clima e geofence reais."
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Como funciona",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
					className: "space-y-2 text-xs text-muted-foreground",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "1. Preencha o formulário e gere o token — ele fica com hash salvo no banco, nunca em texto puro." }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
							"2. Grave o ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "deviceId"
							}),
							" e o token no firmware do ESP32 (ou em qualquer cliente HTTP para o teste de bancada)."
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
							"3. O firmware envia um ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "POST"
							}),
							" para o endpoint de ingestão a cada ciclo de deep sleep."
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: "4. O servidor valida o token, roda o modelo de risco com dados reais e grava telemetria, score e — se preciso — um alerta." })
					]
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Segurança do token",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-2 text-xs text-muted-foreground",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, {
						className: "mt-0.5 size-4 shrink-0 text-muted-foreground",
						"aria-hidden": true
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Apenas o hash SHA-256 do token é persistido. Revogar acesso é possível em /dispositivos (botão \"Desativar\"), sem precisar apagar o histórico de telemetria já recebido." })]
				})
			})]
		})]
	})] });
}
//#endregion
export { Provisionamento as component };
