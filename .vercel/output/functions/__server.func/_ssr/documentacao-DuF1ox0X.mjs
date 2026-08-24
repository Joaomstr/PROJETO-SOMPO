import { r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { S as ShieldCheck, Tt as BookOpen, _ as Sparkles, j as Radio, lt as Cpu } from "../_libs/lucide-react.mjs";
import { a as Painel } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/documentacao-DuF1ox0X.js
var import_jsx_runtime = require_jsx_runtime();
function Documentacao() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Documentação",
			descricao: "Visão geral do produto, das integrações reais e o passo a passo para levar um rastreador físico do zero até um alerta aparecendo na tela."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 gap-4 lg:grid-cols-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, {
							className: "size-4 text-primary",
							"aria-hidden": true
						}), " O que é a plataforma"]
					}),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm leading-relaxed text-muted-foreground",
						children: "Agro Risco monitora equipamentos agrícolas segurados (tratores, colheitadeiras, pulverizadores) com um módulo ESP32 de baixo custo (GNSS + IMU), calcula um score de risco explicável — eixo principal: proximidade de água e terreno crítico — e gera alertas e recomendações acionáveis, com trilha de auditoria completa. Um simulador de frota permanece disponível para demonstração e testes de carga; dados reais e simulados são sempre marcados como tal, nunca misturados silenciosamente."
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
							className: "size-4 text-primary",
							"aria-hidden": true
						}), " Acesso e papéis"]
					}),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-sm leading-relaxed text-muted-foreground",
						children: [
							"Há dois níveis de entrada. O ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "login real" }),
							" (Supabase Auth) é o único que o servidor reconhece: só ele libera gravar configurações, convidar usuários e provisionar rastreadores. O",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/acesso-local",
								className: "text-primary underline-offset-4 hover:underline",
								children: "acesso local"
							}),
							" ",
							"não depende do Supabase e destrava a interface para trabalho e apresentação, sem nenhum privilégio de servidor — essa verificação mora no banco, de propósito. Em qualquer um dos dois, o menu ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Visualizar como" }),
							" no cabeçalho troca a lente entre gestor, analista, técnico e condutor sem exigir nova autenticação. Convites para logins reais ficam em",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/usuarios",
								className: "text-primary underline-offset-4 hover:underline",
								children: "/usuarios"
							}),
							"."
						]
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, {
							className: "size-4 text-primary",
							"aria-hidden": true
						}), " Integrações reais configuráveis"]
					}),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
						className: "space-y-1.5 text-sm text-muted-foreground",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Open-Meteo"
								}),
								" — clima, precipitação, vento e umidade do solo por célula geográfica."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Nominatim"
								}),
								" — geocodificação reversa (endereço legível a partir de lat/lon)."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Overpass API"
								}),
								" — polígonos reais de corpos d'água, usados como geofence na ingestão física."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "OSRM"
								}),
								" — rota alternativa até a sede, calculada sob demanda na ficha do equipamento."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "Tiles OpenStreetMap"
								}),
								" — camada de mapa real (raster) no mapa operacional."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								"• ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "OpenAI / Anthropic"
								}),
								" — narrativas e respostas geradas por IA real, com fallback determinístico automático."
							] })
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-2 text-xs text-muted-foreground",
						children: [
							"Tudo configurável, testável e com status visível em",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/configuracoes",
								className: "text-primary underline-offset-4 hover:underline",
								children: "/configuracoes"
							}),
							"."
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, {
							className: "size-4 text-primary",
							"aria-hidden": true
						}), " Contrato do endpoint de ingestão"]
					}),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-xs text-muted-foreground",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "POST /api/public/telemetria"
								}),
								" — autenticado por token de dispositivo (query ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "token="
								}),
								" ou header",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "Authorization: Bearer"
								}),
								")."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-2 rounded-md border border-primary/40 bg-primary/10 p-2.5 text-[11px] text-muted-foreground",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-foreground",
									children: "SAM-001 REV J:"
								}),
								" o endpoint reconhece o JSON nativo do firmware automaticamente — não é preciso alterar o",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "sketch.ino"
								}),
								". Basta colar em",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "BACKEND_URL"
								}),
								" a URL com o token que",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/provisionamento",
									className: "text-primary underline-offset-4 hover:underline",
									children: "/provisionamento"
								}),
								" ",
								"gera. A tabela abaixo é o contrato plano, para firmwares próprios e testes com curl."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-2 overflow-x-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
								className: "tabela",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Campo" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Origem" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Obrigatório" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Formato" })
								] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tbody", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "id"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "—" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "sim" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "deviceId provisionado" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "token"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "—" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "sim" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { children: [
											"token de /provisionamento (ou header",
											" ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
												className: "numero",
												children: "Authorization: Bearer"
											}),
											")"
										] })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "lat, lon"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "NEO-6M" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não*" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "graus decimais — sem fix, cai para a sede da fazenda" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "vel / speed"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "NEO-6M" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "km/h · nós (convenção OsmAnd)" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "timestamp"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "NEO-6M" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "epoch em segundos" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "bearing, altitude, sat, hdop"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "NEO-6M" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "numéricos" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "fix, fallback"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "NEO-6M" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "\"1\" ou \"0\"" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "tmotor"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "DS18B20" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "temperatura do motor em °C" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "pressao"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "Sensor 0–10 bar" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "pressão hidráulica em bar" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "incl"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "MPU6050" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "inclinação do chassi em graus" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "vib / vibg"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "MPU6050" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "vibração em m/s² · em g" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "impacto"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "MPU6050" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "pico de aceleração em g" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "tamb, umid"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "DHT22" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "°C e %" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "rpm, carga"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "CAN" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "rpm e % de carga do motor" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "comb, hmotor, horas"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "CAN" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "% de combustível, horímetro e horas contínuas" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "dtc"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "CAN" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "código de falha da ECU — gera alerta próprio" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "vbat, rssi, fw"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "ESP32" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "tensão de alimentação, sinal Wi-Fi, versão" })
									] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "numero",
											children: "score_disp, classe"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "ESP32" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "não" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: "score calculado a bordo — só conferência" })
									] })
								] })]
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-2 text-xs text-muted-foreground",
							children: [
								"* Sem ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "lat/lon"
								}),
								" o pacote é aceito, posicionado na sede da fazenda do dispositivo e marcado como ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: "posicao_fallback"
								}),
								" ",
								"com a avaliação degradada — nunca uma coordenada inventada em silêncio."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-2 text-xs text-muted-foreground",
							children: [
								"Resposta:",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: `{ ok, score, faixa, scoreAmbiental, scoreMecanico, driverDominante, recomendacao, narrativaCondutor, alertaAberto, degradado }`
								}),
								". O score sai calculado no servidor com clima real (Open-Meteo), distância de água real (geofences de /fazendas) e os sensores embarcados — sensor ausente usa valor neutro documentado, nunca zero."
							]
						})
					]
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
				titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BookOpen, {
						className: "size-4 text-primary",
						"aria-hidden": true
					}), " Guia de teste físico — do ESP32 ao alerta na tela"]
				}),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
					className: "space-y-2.5 text-sm",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "1. Configure as integrações." }), " Em /configuracoes, cadastre (opcionalmente) a chave de IA e confirme com \"Testar agora\" que Open-Meteo, Overpass, Nominatim, OSRM e os tiles OSM respondem."] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "2. Cadastre a geofence real da fazenda." }), " Em /fazendas, use \"Buscar corpos d'água reais (Overpass)\" e salve os polígonos relevantes — sem isso, a ingestão real não penaliza proximidade de água."] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "3. Provisione o dispositivo." }), " Em /provisionamento, gere o deviceId e o token do rastreador; copie a URL de exemplo."] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "4. Grave o firmware." }),
							" Configure o ESP32 para enviar um",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "POST"
							}),
							" a cada ciclo de deep sleep para a URL do endpoint, com o deviceId e token gerados."
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "5. Ligue o rastreador no trator." }), " Alimentação pela bateria de 12 V; aguarde o primeiro fix GNSS."] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "6. Confirme a chegada do pacote." }), " Em /dispositivos, a seção \"Telemetria física recebida\" mostra o primeiro evento em tempo quase real, já com score."] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "7. Verifique o alerta." }), " Se o score cruzar o limiar configurado em /configuracoes → Políticas de risco, o alerta aparece em /alertas com origem \"real\"."] })
					]
				})
			})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-4 text-[11px] text-muted-foreground",
			children: "Protótipo com integrações reais ativas. O modelo de score foi calibrado com dados sintéticos e não constitui estimativa atuarial nem laudo técnico."
		})
	] });
}
//#endregion
export { Documentacao as component };
