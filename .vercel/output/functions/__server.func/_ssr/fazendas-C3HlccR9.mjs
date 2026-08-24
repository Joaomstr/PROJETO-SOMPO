import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { A as RefreshCw, L as Pencil, P as Plus, St as Building2, W as MapPin, f as Trash2, n as X, ot as Droplets, p as Tractor } from "../_libs/lucide-react.mjs";
import { a as Painel, o as Vazio, t as Botao } from "./comuns-B02plO_7.mjs";
import { _ as useEstado, a as distanciaMetros, h as useCatalogo, l as obterCorposDeAgua, m as salvarGeofence, p as removerGeofence, s as listarGeofences, u as obterRegiao, v as useMotor } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { a as salvarCliente, i as excluirFazenda, n as excluirCliente, o as salvarEquipamento, r as excluirEquipamento, s as salvarFazenda } from "./catalogo.functions-DWm_lJXM.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/fazendas-C3HlccR9.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function pontoComoPoligono(lat, lon, meiosM = 70) {
	const dLat = meiosM / 111320;
	const dLon = meiosM / (111320 * Math.cos(lat * Math.PI / 180));
	return [
		[lat - dLat, lon - dLon],
		[lat - dLat, lon + dLon],
		[lat + dLat, lon + dLon],
		[lat + dLat, lon - dLon]
	];
}
var campo = "h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs";
var rotulo = "block text-[11px] text-muted-foreground";
function FormCliente({ inicial, aoFechar }) {
	const motor = useMotor();
	const [nome, setNome] = (0, import_react.useState)(inicial?.nome ?? "");
	const [apolice, setApolice] = (0, import_react.useState)(inicial?.apolice ?? "");
	const [segmento, setSegmento] = (0, import_react.useState)(inicial?.segmento ?? "");
	const [salvando, setSalvando] = (0, import_react.useState)(false);
	const [erro, setErro] = (0, import_react.useState)(null);
	const salvar = async () => {
		setSalvando(true);
		setErro(null);
		try {
			await salvarCliente({ data: {
				...inicial ? { id: inicial.id } : {},
				nome,
				apolice,
				segmento
			} });
			await motor?.carregarTudo();
			aoFechar();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar cliente.");
		} finally {
			setSalvando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-2 rounded-md border border-linha bg-superficie p-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 gap-2 md:grid-cols-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Nome do cliente", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: nome,
							onChange: (e) => setNome(e.target.value),
							className: campo,
							autoFocus: true
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Apólice", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: apolice,
							onChange: (e) => setApolice(e.target.value),
							className: `numero ${campo}`,
							placeholder: "SOM-2026-000000"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Segmento", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: segmento,
							onChange: (e) => setSegmento(e.target.value),
							className: campo,
							placeholder: "Cana-de-açúcar"
						})]
					})
				]
			}),
			erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-[11px] text-risco-critico",
				children: erro
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "primario",
					onClick: () => void salvar(),
					disabled: salvando || !nome.trim(),
					children: salvando ? "Salvando…" : "Salvar cliente"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "fantasma",
					onClick: aoFechar,
					children: "Cancelar"
				})]
			})
		]
	});
}
function FormFazenda({ clienteId, inicial, aoFechar }) {
	const motor = useMotor();
	const [nome, setNome] = (0, import_react.useState)(inicial?.nome ?? "");
	const [municipio, setMunicipio] = (0, import_react.useState)(inicial?.municipio ?? "");
	const [uf, setUf] = (0, import_react.useState)(inicial?.uf ?? "");
	const [lat, setLat] = (0, import_react.useState)(String(inicial?.lat ?? ""));
	const [lon, setLon] = (0, import_react.useState)(String(inicial?.lon ?? ""));
	const [areaHa, setAreaHa] = (0, import_react.useState)(String(inicial?.areaHa ?? ""));
	const [salvando, setSalvando] = (0, import_react.useState)(false);
	const [erro, setErro] = (0, import_react.useState)(null);
	const salvar = async () => {
		setSalvando(true);
		setErro(null);
		try {
			await salvarFazenda({ data: {
				...inicial ? { id: inicial.id } : {},
				clienteId,
				nome,
				municipio,
				uf,
				lat: Number(lat),
				lon: Number(lon),
				areaHa: Number(areaHa) || 0
			} });
			await motor?.carregarTudo();
			aoFechar();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar fazenda.");
		} finally {
			setSalvando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-2 rounded-md border border-linha bg-superficie p-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2 md:grid-cols-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: `${rotulo} col-span-2 md:col-span-1`,
						children: ["Nome da unidade", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: nome,
							onChange: (e) => setNome(e.target.value),
							className: campo,
							autoFocus: true
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Município", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: municipio,
							onChange: (e) => setMunicipio(e.target.value),
							className: campo
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["UF", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: uf,
							onChange: (e) => setUf(e.target.value.toUpperCase().slice(0, 2)),
							className: campo,
							maxLength: 2
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Latitude da sede", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: lat,
							onChange: (e) => setLat(e.target.value),
							className: `numero ${campo}`,
							placeholder: "-21.1767"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Longitude da sede", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: lon,
							onChange: (e) => setLon(e.target.value),
							className: `numero ${campo}`,
							placeholder: "-47.8208"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Área (ha)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: areaHa,
							onChange: (e) => setAreaHa(e.target.value),
							className: `numero ${campo}`
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-[10px] text-muted-foreground",
				children: "A coordenada da sede posiciona o pacote quando o rastreador não tem GPS, e é o centro da busca por corpos d'água."
			}),
			erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-[11px] text-risco-critico",
				children: erro
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "primario",
					onClick: () => void salvar(),
					disabled: salvando || !nome.trim() || !lat || !lon,
					children: salvando ? "Salvando…" : "Salvar unidade"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "fantasma",
					onClick: aoFechar,
					children: "Cancelar"
				})]
			})
		]
	});
}
function FormEquipamento({ fazendaId, inicial, aoFechar }) {
	const motor = useMotor();
	const [nome, setNome] = (0, import_react.useState)(inicial?.nome ?? "");
	const [tipo, setTipo] = (0, import_react.useState)(inicial?.tipo ?? "trator");
	const [modelo, setModelo] = (0, import_react.useState)(inicial?.modelo ?? "");
	const [ano, setAno] = (0, import_react.useState)(String(inicial?.ano || ""));
	const [condutor, setCondutor] = (0, import_react.useState)(inicial?.condutor ?? "");
	const [valor, setValor] = (0, import_react.useState)(String(inicial?.valorSeguradoBRL || ""));
	const [salvando, setSalvando] = (0, import_react.useState)(false);
	const [erro, setErro] = (0, import_react.useState)(null);
	const salvar = async () => {
		setSalvando(true);
		setErro(null);
		try {
			await salvarEquipamento({ data: {
				...inicial ? { id: inicial.id } : {},
				fazendaId,
				nome,
				tipo,
				modelo,
				ano: Number(ano) || null,
				condutor,
				valorSeguradoBRL: Number(valor) || 0
			} });
			await motor?.carregarTudo();
			aoFechar();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar equipamento.");
		} finally {
			setSalvando(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-2 rounded-md border border-linha bg-superficie p-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2 md:grid-cols-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Identificação", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: nome,
							onChange: (e) => setNome(e.target.value),
							className: campo,
							placeholder: "Trator 0001",
							autoFocus: true
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Tipo", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: tipo,
							onChange: (e) => setTipo(e.target.value),
							className: campo,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "trator",
									children: "Trator"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "colheitadeira",
									children: "Colheitadeira"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "pulverizador",
									children: "Pulverizador"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "carreta",
									children: "Carreta"
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Modelo", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: modelo,
							onChange: (e) => setModelo(e.target.value),
							className: campo,
							placeholder: "Massey Ferguson 275"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Ano", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: ano,
							onChange: (e) => setAno(e.target.value),
							className: `numero ${campo}`,
							placeholder: "2004"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Condutor", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: condutor,
							onChange: (e) => setCondutor(e.target.value),
							className: campo
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: rotulo,
						children: ["Valor segurado (R$)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: valor,
							onChange: (e) => setValor(e.target.value),
							className: `numero ${campo}`,
							placeholder: "180000"
						})]
					})
				]
			}),
			erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-[11px] text-risco-critico",
				children: erro
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "primario",
					onClick: () => void salvar(),
					disabled: salvando || !nome.trim(),
					children: salvando ? "Salvando…" : "Salvar equipamento"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Botao, {
					tamanho: "sm",
					variante: "fantasma",
					onClick: aoFechar,
					children: "Cancelar"
				})]
			})
		]
	});
}
function CartaoFazenda({ fazenda, podeEditar }) {
	const catalogo = useCatalogo();
	const motor = useMotor();
	const [regiao, setRegiao] = (0, import_react.useState)(null);
	const [reais, setReais] = (0, import_react.useState)([]);
	const [candidatos, setCandidatos] = (0, import_react.useState)(null);
	const [buscando, setBuscando] = (0, import_react.useState)(false);
	const [salvandoIdx, setSalvandoIdx] = (0, import_react.useState)(null);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [editando, setEditando] = (0, import_react.useState)(false);
	const [novoEquip, setNovoEquip] = (0, import_react.useState)(false);
	const [editEquip, setEditEquip] = (0, import_react.useState)(null);
	const frota = catalogo.EQUIPAMENTOS.filter((e) => e.fazendaId === fazenda.id);
	const carregarReais = async () => {
		try {
			setReais(await listarGeofences({ data: { fazendaId: fazenda.id } }));
		} catch {}
	};
	(0, import_react.useEffect)(() => {
		carregarReais();
		obterRegiao({ data: {
			lat: fazenda.lat,
			lon: fazenda.lon
		} }).then((r) => setRegiao(r.regiao)).catch(() => setRegiao(null));
	}, [
		fazenda.id,
		fazenda.lat,
		fazenda.lon
	]);
	const buscarNoOverpass = async () => {
		setBuscando(true);
		setErro(null);
		try {
			const r = await obterCorposDeAgua({ data: {
				lat: fazenda.lat,
				lon: fazenda.lon,
				raioM: 5e3
			} });
			setCandidatos(r.corpos);
			if (r.degradado) setErro(`Overpass respondeu com degradação: ${r.fonte}`);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao consultar a Overpass API.");
		} finally {
			setBuscando(false);
		}
	};
	const salvarCandidato = async (c, i) => {
		setSalvandoIdx(i);
		try {
			const pontos = c.geometria && c.geometria.length >= 3 ? c.geometria : pontoComoPoligono(c.lat, c.lon);
			await salvarGeofence({ data: {
				fazendaId: fazenda.id,
				nome: c.nome,
				tipo: c.tipo === "water" ? "corpo_agua" : c.tipo,
				pontos,
				fonte: "overpass"
			} });
			await carregarReais();
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao salvar geofence.");
		} finally {
			setSalvandoIdx(null);
		}
	};
	const remover = async (id) => {
		try {
			await removerGeofence({ data: { id } });
			await carregarReais();
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao remover geofence.");
		}
	};
	const excluirUnidade = async () => {
		if (!confirm(`Excluir a unidade "${fazenda.nome}" e toda a frota vinculada?`)) return;
		try {
			await excluirFazenda({ data: { id: fazenda.id } });
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao excluir unidade.");
		}
	};
	const excluirMaquina = async (id, nome) => {
		if (!confirm(`Excluir o equipamento "${nome}"?`)) return;
		try {
			await excluirEquipamento({ data: { id } });
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao excluir equipamento.");
		}
	};
	if (editando) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormFazenda, {
		clienteId: fazenda.clienteId,
		inicial: fazenda,
		aoFechar: () => setEditando(false)
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
		titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "flex items-center gap-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Building2, {
					className: "size-4 text-muted-foreground",
					"aria-hidden": true
				}),
				" ",
				fazenda.nome,
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "selo selo-neutro",
					children: [
						fazenda.municipio,
						"/",
						fazenda.uf
					]
				})
			]
		}),
		acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "numero text-xs text-muted-foreground",
				children: [fazenda.areaHa, " ha"]
			}), podeEditar && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				onClick: () => setEditando(true),
				className: "text-muted-foreground hover:text-primary",
				title: "Editar unidade",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, {
					className: "size-3.5",
					"aria-hidden": true
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				onClick: () => void excluirUnidade(),
				className: "text-muted-foreground hover:text-risco-critico",
				title: "Excluir unidade",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, {
					className: "size-3.5",
					"aria-hidden": true
				})
			})] })]
		}),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "flex items-start gap-1.5 text-xs text-muted-foreground",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, {
					className: "mt-0.5 size-3 shrink-0",
					"aria-hidden": true
				}), regiao ?? `${fazenda.lat.toFixed(4)}, ${fazenda.lon.toFixed(4)}`]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 border-t border-linha pt-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-1.5 flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tractor, {
									className: "size-3",
									"aria-hidden": true
								}),
								" Frota (",
								frota.length,
								")"
							]
						}), podeEditar && !novoEquip && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
							tamanho: "sm",
							onClick: () => setNovoEquip(true),
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
								className: "size-3",
								"aria-hidden": true
							}), " Equipamento"]
						})]
					}),
					novoEquip && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mb-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormEquipamento, {
							fazendaId: fazenda.id,
							aoFechar: () => setNovoEquip(false)
						})
					}),
					editEquip && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mb-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormEquipamento, {
							fazendaId: fazenda.id,
							inicial: editEquip,
							aoFechar: () => setEditEquip(null)
						})
					}),
					frota.length === 0 && !novoEquip ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted-foreground",
						children: "Nenhum equipamento cadastrado nesta unidade."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "space-y-1",
						children: frota.map((e) => {
							const disp = catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === e.id);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-center justify-between gap-2 rounded border border-linha bg-superficie px-2 py-1 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "min-w-0 truncate",
									children: [
										e.nome,
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-muted-foreground",
											children: [
												" ",
												"· ",
												e.modelo || e.tipo,
												e.ano ? ` · ${e.ano}` : ""
											]
										}),
										disp ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "ml-1.5 selo selo-baixo numero",
											children: disp.deviceId
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "ml-1.5 selo selo-moderado",
											children: "sem rastreador"
										})
									]
								}), podeEditar && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex shrink-0 gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => setEditEquip(e),
										className: "text-muted-foreground hover:text-primary",
										title: "Editar",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, {
											className: "size-3",
											"aria-hidden": true
										})
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => void excluirMaquina(e.id, e.nome),
										className: "text-muted-foreground hover:text-risco-critico",
										title: "Excluir",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, {
											className: "size-3",
											"aria-hidden": true
										})
									})]
								})]
							}, e.id);
						})
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 border-t border-linha pt-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Droplets, {
								className: "size-3",
								"aria-hidden": true
							}),
							" Corpos d'água mapeados (",
							reais.length,
							")"
						]
					}),
					reais.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted-foreground",
						children: "Nenhum ainda. Sem geofence, a distância de água não entra no score e toda avaliação desta unidade sai marcada como degradada."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "space-y-1",
						children: reais.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: "flex items-center justify-between gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex min-w-0 items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-baixo",
									children: g.fonte
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: g.nome
								})]
							}), podeEditar && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => void remover(g.id),
								className: "shrink-0 text-muted-foreground hover:text-risco-critico",
								title: "Desativar geofence",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, {
									className: "size-3.5",
									"aria-hidden": true
								})
							})]
						}, g.id))
					}),
					erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico",
						children: erro
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
							tamanho: "sm",
							onClick: () => void buscarNoOverpass(),
							disabled: buscando,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Droplets, {
									className: "size-3.5",
									"aria-hidden": true
								}),
								" ",
								buscando ? "Consultando Overpass…" : "Buscar corpos d'água reais (Overpass)",
								!buscando && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, {
									className: "size-3",
									"aria-hidden": true
								})
							]
						}), candidatos && (candidatos.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-xs text-muted-foreground",
							children: "Nenhum corpo d'água encontrado num raio de 5 km desta fazenda."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "mt-2 max-h-48 space-y-1.5 overflow-auto",
							children: candidatos.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-center justify-between gap-2 rounded border border-linha bg-superficie px-2 py-1.5 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "min-w-0 truncate",
									children: [
										c.nome,
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-muted-foreground",
											children: [
												"· ",
												c.tipo,
												" ·",
												" ",
												Math.round(distanciaMetros([fazenda.lat, fazenda.lon], [c.lat, c.lon])),
												" m do centro"
											]
										}),
										c.geometria && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "ml-1 selo selo-baixo",
											children: "polígono real"
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
									tamanho: "sm",
									onClick: () => void salvarCandidato(c, i),
									disabled: salvandoIdx === i,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
											className: "size-3",
											"aria-hidden": true
										}),
										" ",
										salvandoIdx === i ? "Salvando…" : "Salvar"
									]
								})]
							}, i))
						}))]
					})
				]
			})
		]
	});
}
function Fazendas() {
	const estado = useEstado();
	const catalogo = useCatalogo();
	const motor = useMotor();
	const [novoCliente, setNovoCliente] = (0, import_react.useState)(false);
	const [editCliente, setEditCliente] = (0, import_react.useState)(null);
	const [novaFazendaDe, setNovaFazendaDe] = (0, import_react.useState)(null);
	const [erro, setErro] = (0, import_react.useState)(null);
	const podeEditar = (estado.sessao?.real ?? false) && estado.sessao?.perfil === "admin";
	const removerCliente = async (c) => {
		if (!confirm(`Excluir o cliente "${c.nome}", suas unidades e a frota vinculada?`)) return;
		try {
			await excluirCliente({ data: { id: c.id } });
			await motor?.carregarTudo();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Falha ao excluir cliente.");
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
			titulo: "Clientes, fazendas e frota",
			descricao: "O catálogo real da operação. Tudo cadastrado aqui alimenta o painel, o mapa, o provisionamento e a ingestão de telemetria — não há frota de demonstração no sistema.",
			acoes: podeEditar && !novoCliente ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				variante: "primario",
				onClick: () => setNovoCliente(true),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
					className: "size-3.5",
					"aria-hidden": true
				}), " Novo cliente"]
			}) : void 0
		}),
		!podeEditar && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mb-3 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-xs text-risco-moderado",
			children: "Cadastro em modo leitura: é necessário entrar com o superadmin real (Supabase) para criar ou alterar clientes, unidades e equipamentos."
		}),
		erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico",
			children: erro
		}),
		novoCliente && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mb-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormCliente, { aoFechar: () => setNovoCliente(false) })
		}),
		catalogo.CLIENTES.length === 0 && !novoCliente ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Vazio, {
			titulo: "Nenhum cliente cadastrado",
			descricao: "Comece cadastrando o cliente segurado; depois a unidade (com a coordenada da sede) e por fim a frota. Esse é o caminho para o portal sair do zero.",
			acao: podeEditar ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				variante: "primario",
				onClick: () => setNovoCliente(true),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
					className: "size-3.5",
					"aria-hidden": true
				}), " Cadastrar primeiro cliente"]
			}) : void 0
		}) : catalogo.CLIENTES.map((c) => {
			const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-2 flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
							className: "flex items-center gap-2 text-sm font-semibold",
							children: [
								c.nome,
								c.segmento && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-neutro",
									children: c.segmento
								}),
								c.apolice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-neutro numero",
									children: c.apolice
								})
							]
						}), podeEditar && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => setEditCliente(editCliente?.id === c.id ? null : c),
									className: "text-muted-foreground hover:text-primary",
									title: "Editar cliente",
									children: editCliente?.id === c.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {
										className: "size-3.5",
										"aria-hidden": true
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, {
										className: "size-3.5",
										"aria-hidden": true
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => void removerCliente(c),
									className: "text-muted-foreground hover:text-risco-critico",
									title: "Excluir cliente",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, {
										className: "size-3.5",
										"aria-hidden": true
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
									tamanho: "sm",
									onClick: () => setNovaFazendaDe(novaFazendaDe === c.id ? null : c.id),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, {
										className: "size-3",
										"aria-hidden": true
									}), " Unidade"]
								})
							]
						})]
					}),
					editCliente?.id === c.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mb-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormCliente, {
							inicial: c,
							aoFechar: () => setEditCliente(null)
						})
					}),
					novaFazendaDe === c.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mb-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FormFazenda, {
							clienteId: c.id,
							aoFechar: () => setNovaFazendaDe(null)
						})
					}),
					fazendas.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted-foreground",
						children: "Nenhuma unidade cadastrada para este cliente."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 gap-3 xl:grid-cols-2",
						children: fazendas.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CartaoFazenda, {
							fazenda: f,
							podeEditar
						}, f.id))
					})
				]
			}, c.id);
		})
	] });
}
//#endregion
export { Fazendas as component };
