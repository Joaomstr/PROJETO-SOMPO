import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { A as RefreshCw, lt as Cpu } from "../_libs/lucide-react.mjs";
import { a as Painel, c as dataHora, i as KPI, l as tempoRelativo, o as Vazio, s as baixarCSV, t as Botao } from "./comuns-B02plO_7.mjs";
import { l as listarDispositivos, t as alternarDispositivo, u as listarTelemetriaReal } from "./admin.functions-DRygc-UJ.mjs";
import { _ as useEstado, h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { r as SeloOnline } from "./selos-r0frgZRy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/dispositivos-xO-hUuj8.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/**
* Saúde dos três sensores da SAM-001, como o próprio firmware reporta.
* Distingue "sensor com falha" de "dispositivo sem esse sensor" (null) — a
* diferença importa em campo: um pede manutenção, o outro é o hardware que é assim.
*/
function SaudeSensores({ ds, dht, imu }) {
	const itens = [
		["T", ds],
		["H", dht],
		["I", imu]
	];
	if (itens.every(([, v]) => v === null)) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: "text-muted-foreground",
		children: "—"
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: "flex gap-1",
		children: itens.map(([rotulo, estado]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			title: `${rotulo === "T" ? "DS18B20 (temperatura do motor)" : rotulo === "H" ? "DHT22 (ambiente)" : "MPU6050 (inclinação/vibração)"}: ${estado === null ? "não reportado" : estado ? "ok" : "falha"}`,
			className: `numero inline-flex size-4 items-center justify-center rounded text-[10px] font-semibold ${estado === null ? "bg-superficie-alta text-muted-foreground" : estado ? "bg-risco-baixo-fraco text-risco-baixo" : "bg-risco-critico-fraco text-risco-critico"}`,
			children: rotulo
		}, rotulo))
	});
}
function Dispositivos() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const [reais, setReais] = (0, import_react.useState)([]);
	const [eventos, setEventos] = (0, import_react.useState)([]);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [carregando, setCarregando] = (0, import_react.useState)(false);
	const carregar = async () => {
		setCarregando(true);
		try {
			const [d, t] = await Promise.all([listarDispositivos(), listarTelemetriaReal({ data: { limite: 60 } })]);
			setReais(d);
			setEventos(t);
			setErro(null);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao consultar o backend.");
		} finally {
			setCarregando(false);
		}
	};
	(0, import_react.useEffect)(() => {
		carregar();
		const t = setInterval(() => void carregar(), 3e4);
		return () => clearInterval(t);
	}, []);
	const ativos = reais.filter((d) => d.ativo).length;
	const comContato = reais.filter((d) => d.ultimo_contato).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Dispositivos de campo",
			descricao: "Os dispositivos abaixo são os rastreadores físicos provisionados no backend. Enquanto nenhum hardware estiver enviando pacotes, a plataforma continua operando com o parque simulado, sempre identificado como tal.",
			acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => void carregar(),
				disabled: carregando,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, {
						className: `size-3.5 ${carregando ? "animate-spin" : ""}`,
						"aria-hidden": true
					}),
					" ",
					"Atualizar"
				]
			})
		}),
		erro && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
			children: [erro, " — faça login com uma conta da plataforma para consultar o parque físico."]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 gap-3 lg:grid-cols-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Dispositivos provisionados",
					valor: reais.length,
					icone: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "size-4 text-muted-foreground" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Ativos",
					valor: ativos,
					tom: "baixo",
					detalhe: "Autorizados a ingerir telemetria"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Já reportaram",
					valor: comContato,
					tom: comContato ? "baixo" : "moderado",
					detalhe: "Pelo menos um pacote recebido"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KPI, {
					rotulo: "Pacotes físicos",
					valor: eventos.length,
					tom: "ia",
					detalhe: "Últimos eventos armazenados"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Parque físico provisionado",
				semCorpo: true,
				children: reais.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: "Nenhum rastreador provisionado ainda",
					descricao: "Cadastre o primeiro dispositivo na tela de Provisionamento para liberar o teste físico em campo."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Device ID"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Apelido"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Equipamento"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Firmware"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Reporte"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Último contato"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Bateria"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Capacidades declaradas no provisionamento",
									children: "Recursos"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Estado"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { className: "px-3 py-2" })
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: reais.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-2 text-xs",
									children: d.device_id
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2 text-xs",
									children: d.apelido || "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2 text-xs",
									children: catalogo.EQUIPAMENTOS.find((e) => e.id === d.equipamento_id)?.nome ?? d.equipamento_id ?? "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-2 text-xs",
									children: d.firmware
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "numero px-3 py-2 text-xs",
									children: [d.intervalo_reporte_s, "s"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2 text-xs text-muted-foreground",
									children: d.ultimo_contato ? tempoRelativo(d.ultimo_contato) : "nunca"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-2 text-xs",
									children: d.ultima_bateria_v ? `${Number(d.ultima_bateria_v).toFixed(2)} V` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap gap-1",
										children: [
											d.tem_gps && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "selo selo-neutro",
												title: "Reporta posição própria",
												children: "GPS"
											}),
											d.tem_can && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "selo selo-neutro",
												title: "Lê a ECU pelo barramento CAN",
												children: "CAN"
											}),
											d.pressao_v_min != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "selo selo-baixo",
												title: `Sensor calibrado: ${d.pressao_v_min}–${d.pressao_v_max} V = ${d.pressao_bar_min}–${d.pressao_bar_max} bar`,
												children: "pressão"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "selo selo-moderado",
												title: "Sem calibração: a pressão é gravada mas fica fora do score",
												children: "pressão s/ calibrar"
											})
										]
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `selo ${d.ativo ? "selo-baixo" : "selo-neutro"}`,
										children: d.ativo ? "ativo" : "inativo"
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-2 text-right",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
										tamanho: "sm",
										variante: d.ativo ? "perigo" : "secundario",
										onClick: async () => {
											await alternarDispositivo({ data: {
												deviceId: d.device_id,
												ativo: !d.ativo
											} });
											carregar();
										},
										children: d.ativo ? "Desativar" : "Ativar"
									})
								})
							] }, d.id))
						})]
					})
				})
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Telemetria física recebida",
				semCorpo: true,
				acoes: eventos.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					onClick: () => baixarCSV("telemetria-fisica.csv", eventos.map((e) => ({
						recebido_em: e.recebido_em,
						device_id: e.device_id,
						lat: e.lat,
						lon: e.lon,
						velocidade_kmh: e.velocidade_kmh,
						satelites: e.satelites,
						impacto_g: e.pico_impacto_g,
						temperatura_motor_c: e.temperatura_motor_c,
						pressao_bar: e.pressao_bar,
						inclinacao_graus: e.inclinacao_graus,
						vibracao_g: e.vibracao_g,
						perfil: e.perfil,
						alerta_dispositivo: e.alerta_dispositivo,
						ds18b20_ok: e.ds18b20_ok,
						dht22_ok: e.dht22_ok,
						mpu6050_ok: e.mpu6050_ok,
						pressao_adc: e.pressao_adc,
						pressao_entrada_v: e.pressao_entrada_v,
						accel_x_g: e.accel_x_g,
						accel_y_g: e.accel_y_g,
						accel_z_g: e.accel_z_g,
						temperatura_ambiente_c: e.temperatura_ambiente_c,
						umidade_ar_pct: e.umidade_ar_pct,
						rpm_motor: e.rpm_motor,
						carga_motor_pct: e.carga_motor_pct,
						nivel_combustivel_pct: e.nivel_combustivel_pct,
						horas_motor: e.horas_motor,
						codigo_falha_can: e.codigo_falha_can,
						bateria_v: e.bateria_v,
						score: e.score,
						score_ambiental: e.score_ambiental,
						score_mecanico: e.score_mecanico,
						score_dispositivo: e.score_dispositivo,
						faixa: e.faixa
					}))),
					children: "Exportar"
				}),
				children: eventos.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
					titulo: "Nenhum pacote físico recebido",
					descricao: "Assim que um ESP32 provisionado enviar telemetria para /api/public/telemetria, os pacotes aparecem aqui em tempo quase real."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "max-h-80 overflow-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "sticky top-0 border-b border-linha bg-painel text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Recebido"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Dispositivo"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Posição"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Vel."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Temperatura do motor (DS18B20)",
									children: "Motor"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Pressão hidráulica/óleo",
									children: "Pressão"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Inclinação do chassi (MPU6050)",
									children: "Inclin."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Vibração do chassi (MPU6050)",
									children: "Vibr."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Saúde reportada pelo firmware: DS18B20 · DHT22 · MPU6050",
									children: "Sensores"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "physical = campo · wokwi = bancada",
									children: "Perfil"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Código de falha da ECU",
									children: "DTC"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									title: "Score final · ambiental / mecânico",
									children: "Score"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: eventos.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs text-muted-foreground",
									children: dataHora(e.recebido_em)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: e.device_id
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: [e.lat != null && e.lon != null ? `${Number(e.lat).toFixed(5)}, ${Number(e.lon).toFixed(5)}` : "sem fix", e.posicao_fallback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "ml-1 selo selo-simulado",
										children: "fallback"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: e.velocidade_kmh ?? "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: `numero px-3 py-1.5 text-xs ${Number(e.temperatura_motor_c) > 100 ? "text-risco-critico" : Number(e.temperatura_motor_c) > 95 ? "text-risco-alto" : ""}`,
									children: e.temperatura_motor_c != null ? `${Number(e.temperatura_motor_c).toFixed(1)} °C` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: `numero px-3 py-1.5 text-xs ${e.pressao_bar != null && Number(e.pressao_bar) < 2.5 ? "text-risco-critico" : ""}`,
									children: e.pressao_bar != null ? `${Number(e.pressao_bar).toFixed(1)} bar` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: `numero px-3 py-1.5 text-xs ${Math.abs(Number(e.inclinacao_graus)) > 20 ? "text-risco-critico" : Math.abs(Number(e.inclinacao_graus)) > 12 ? "text-risco-alto" : ""}`,
									children: e.inclinacao_graus != null ? `${Number(e.inclinacao_graus).toFixed(0)}°` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: e.vibracao_g != null ? `${Number(e.vibracao_g).toFixed(2)} g` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-1.5 text-xs",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SaudeSensores, {
										ds: e.ds18b20_ok,
										dht: e.dht22_ok,
										imu: e.mpu6050_ok
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "px-3 py-1.5 text-xs",
									children: e.perfil === "wokwi" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-simulado",
										title: "Pacote de simulação de bancada — não é dado de campo",
										children: "bancada"
									}) : e.perfil === "physical" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-baixo",
										children: "campo"
									}) : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: e.codigo_falha_can ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "selo selo-critico",
										children: e.codigo_falha_can
									}) : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "numero px-3 py-1.5 text-xs",
									children: [e.score ?? "—", e.score_mecanico != null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "ml-1 text-[10px] text-muted-foreground",
										children: [
											"(",
											Number(e.score_ambiental ?? 0).toFixed(0),
											"/",
											Number(e.score_mecanico).toFixed(0),
											")"
										]
									})]
								})
							] }, e.id))
						})]
					})
				})
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: "Parque simulado (demonstração)",
				semCorpo: true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-sm",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Dispositivo"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Equipamento"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Hardware"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Firmware"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-3 py-2",
									children: "Conexão"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-linha/60",
							children: catalogo.DISPOSITIVOS.map((d) => {
								const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === d.equipamentoId);
								const st = estado.estados.find((s) => s.equipamentoId === eq?.id);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "numero px-3 py-1.5 text-xs",
										children: d.deviceId
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-1.5 text-xs",
										children: eq?.nome ?? "—"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-1.5 text-xs text-muted-foreground",
										children: d.modeloHardware
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "numero px-3 py-1.5 text-xs",
										children: d.firmware
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-1.5",
										children: st ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeloOnline, { online: st.online }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "selo selo-neutro",
											children: "sem dado"
										})
									})
								] }, d.id);
							})
						})]
					})
				})
			})
		})
	] });
}
//#endregion
export { Dispositivos as component };
