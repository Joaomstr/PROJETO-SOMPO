import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { $ as KeyRound, F as Play, R as Pause, T as Send, a as WifiOff, ct as Database, ft as CloudRain, g as SunDim, h as Sun, i as Wifi, k as RotateCcw, l as TriangleAlert, lt as Cpu, m as Thermometer, nt as Gauge, o as Volume2, ot as Droplets, p as Tractor, z as Move3d } from "../_libs/lucide-react.mjs";
import { a as Painel, n as Campo, t as Botao } from "./comuns-B02plO_7.mjs";
import { g as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { h as useCatalogo } from "./estado-DEL90OQy.mjs";
import { n as Shell, t as Cabecalho } from "./layout-DOiMW8Wt.mjs";
import { A as velocidadeKmh, D as nomeMarcha, M as zonaEm, a as ESTRADA, b as distanciaAguaM, d as ROTULO_ZONA, f as SEDE, g as cargaMotor, j as vibracaoG, o as LAGO, r as CORREGO, t as CATALOGO_MAQUINAS, u as PEDREGULHO, w as inclinacaoGraus, y as criarEstadoVeiculo } from "./maquinas-B9d5G7eX.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/campo-3d-Dd5ciORP.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/**
* Física dos sensores da SAM-001 dentro do campo 3D.
*
* Traduz o estado dinâmico do veículo nas MESMAS grandezas que o hardware mede
* em campo, e devolve exatamente o payload que o firmware REV J monta. Assim o
* simulador não é maquete: ele exercita o caminho real de ponta a ponta —
* endpoint, tradutor, modelo de risco, banco e telas.
*
* A diferença para a versão anterior é a origem dos números. Inclinação e
* vibração não são mais lidas do terreno sob o trator: vêm da atitude e da
* aceleração que a física do corpo rígido produziu. Ou seja, o MPU6050 mede o
* que a MÁQUINA fez, não o que o chão é — e é por isso que uma curva rápida em
* declive agora acusa risco de tombamento mesmo com o terreno pouco inclinado.
*
* Tudo aqui é puro: recebe estado, devolve estado novo. Nenhum acesso a rede,
* nenhum acesso a `window`.
*/
var SENSORES_INICIAIS = {
	temperaturaMotorC: 28,
	pressaoBar: 0,
	pressaoEntradaV: .5,
	inclinacaoGraus: 0,
	vibracaoG: 0,
	temperaturaArC: 29,
	umidadePct: 58,
	carga: 0,
	horimetroH: 1284.5,
	rpm: 850,
	combustivelPct: 82
};
/** Sensor de referência do projeto: 0–10 bar com saída de 0,5 a 4,5 V. */
var SENSOR_PRESSAO = {
	vMin: .5,
	vMax: 4.5,
	barMin: 0,
	barMax: 10
};
function barParaTensao(bar) {
	const f = (bar - SENSOR_PRESSAO.barMin) / (SENSOR_PRESSAO.barMax - SENSOR_PRESSAO.barMin);
	return SENSOR_PRESSAO.vMin + f * (SENSOR_PRESSAO.vMax - SENSOR_PRESSAO.vMin);
}
/**
* Avança a física térmica e hidráulica um passo.
*
* Modelos de primeira ordem, calibrados para a faixa real de um diesel
* agrícola: ~78 °C em marcha lenta, ~90 °C em trabalho, passando de 105 °C só
* com carga sustentada. As constantes de tempo são encurtadas de propósito
* (segundos em vez de minutos) para caber numa demonstração — o resto é
* consequência do que a máquina está fazendo, nunca um valor arbitrário.
*/
function avancarSensores(anterior, veiculo, clima, falha, dt) {
	const passo = Math.max(.001, Math.min(.5, dt));
	const carga = cargaMotor(veiculo);
	const equilibrio = 70 + carga * 48 + (clima.temperaturaAmbienteC - 30) * .5;
	const alvoMotor = falha === "superaquecimento" ? Math.max(equilibrio, 126) : equilibrio;
	const taxa = alvoMotor > anterior.temperaturaMotorC ? .09 : .05;
	const temperaturaMotorC = anterior.temperaturaMotorC + (alvoMotor - anterior.temperaturaMotorC) * taxa * passo * 4;
	const fracaoRpm = Math.max(0, Math.min(1, (veiculo.rpm - 700) / 1500));
	const pressaoAlvo = falha === "vazamento_hidraulico" ? .7 : 1.2 + fracaoRpm * 5.4;
	const pressaoBar = Math.max(0, anterior.pressaoBar + (pressaoAlvo - anterior.pressaoBar) * Math.min(1, passo * 1.6));
	const temperaturaArC = clima.temperaturaAmbienteC - clima.chuva * 4.5;
	const umidadePct = Math.min(99, 52 + clima.chuva * 44);
	const litrosPorHora = 1.8 + carga * 11;
	const combustivelPct = Math.max(0, anterior.combustivelPct - litrosPorHora * (passo / 3600) * 100 / 90);
	return {
		temperaturaMotorC: Number(temperaturaMotorC.toFixed(1)),
		pressaoBar: Number(pressaoBar.toFixed(2)),
		pressaoEntradaV: Number(barParaTensao(pressaoBar).toFixed(3)),
		inclinacaoGraus: Number(inclinacaoGraus(veiculo).toFixed(1)),
		vibracaoG: Number(vibracaoG(veiculo).toFixed(3)),
		temperaturaArC: Number(temperaturaArC.toFixed(1)),
		umidadePct: Number(umidadePct.toFixed(1)),
		carga: Number(carga.toFixed(3)),
		horimetroH: Number((anterior.horimetroH + passo / 3600).toFixed(4)),
		rpm: Math.round(veiculo.rpm),
		combustivelPct: Number(combustivelPct.toFixed(2))
	};
}
/**
* Limiares locais do firmware REV J (config.h): 60 °C, 95 % UR, 30° e 0,80 g.
* Reproduzidos aqui para o painel mostrar o mesmo julgamento que a placa faz a
* bordo — o score final continua sendo o do servidor, que vê clima e geofence.
*/
var LIMIARES_FIRMWARE = {
	temperaturaC: 60,
	umidadePct: 95,
	inclinacaoGraus: 30,
	vibracaoG: .8,
	pressaoVMin: .25,
	pressaoVMax: 4.75
};
function diagnosticar(s, veiculo, falha) {
	const ocorrencias = [];
	const zona = zonaEm(veiculo.x, veiculo.z);
	const dAgua = distanciaAguaM(veiculo.x, veiculo.z);
	if (falha !== "sensor_mpu6050") {
		if (veiculo.tombado) ocorrencias.push({
			sensor: "mpu6050",
			severidade: "critico",
			titulo: "Máquina tombada",
			detalhe: "O chassi passou do ponto de retorno. É o sinistro de maior severidade do modelo: perda total provável e risco de vida do operador."
		});
		else if (s.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus) ocorrencias.push({
			sensor: "mpu6050",
			severidade: "critico",
			titulo: `Inclinação de ${s.inclinacaoGraus.toFixed(0)}°`,
			detalhe: "Acima do limiar de tombamento do firmware. Reduzir sem esterçar e descer para o plano."
		});
		else if (s.inclinacaoGraus >= 18) ocorrencias.push({
			sensor: "mpu6050",
			severidade: "alto",
			titulo: `Encosta a ${s.inclinacaoGraus.toFixed(0)}°`,
			detalhe: "Faixa de atenção para trator de pneus: evitar curva com implemento elevado."
		});
		const noAr = veiculo.rodas.filter((r) => !r.noChao).length;
		if (noAr >= 1 && !veiculo.tombado) ocorrencias.push({
			sensor: "mpu6050",
			severidade: noAr >= 2 ? "critico" : "alto",
			titulo: `${noAr} roda(s) sem contato com o solo`,
			detalhe: "Transferência de carga além do limite: a máquina está no início de um tombamento. Aliviar a curva e reduzir imediatamente."
		});
		if (s.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG) ocorrencias.push({
			sensor: "mpu6050",
			severidade: "alto",
			titulo: `Vibração de ${s.vibracaoG.toFixed(2)} g`,
			detalhe: "Piso agressivo ou folga mecânica sob esforço. Reduzir a velocidade."
		});
	} else ocorrencias.push({
		sensor: "mpu6050",
		severidade: "atencao",
		titulo: "MPU6050 sem resposta",
		detalhe: "Inclinação e vibração indisponíveis: a avaliação sai degradada, não otimista."
	});
	if (falha !== "sensor_ds18b20") {
		if (s.temperaturaMotorC >= 110) ocorrencias.push({
			sensor: "ds18b20",
			severidade: "critico",
			titulo: `Motor a ${s.temperaturaMotorC.toFixed(0)} °C`,
			detalhe: "Risco de dano ao cabeçote. Parar em local seguro e deixar esfriar."
		});
		else if (s.temperaturaMotorC >= 95) ocorrencias.push({
			sensor: "ds18b20",
			severidade: "alto",
			titulo: `Motor a ${s.temperaturaMotorC.toFixed(0)} °C`,
			detalhe: "Acima da faixa de trabalho. Aliviar a carga e monitorar."
		});
	} else ocorrencias.push({
		sensor: "ds18b20",
		severidade: "atencao",
		titulo: "DS18B20 sem resposta",
		detalhe: "Temperatura do motor indisponível — não é o mesmo que motor frio."
	});
	if (s.pressaoEntradaV <= LIMIARES_FIRMWARE.pressaoVMin) ocorrencias.push({
		sensor: "pressao",
		severidade: "critico",
		titulo: "Pressão fora da faixa elétrica",
		detalhe: `${s.pressaoEntradaV.toFixed(2)} V na entrada: fio partido ou sensor em curto, não pressão baixa.`
	});
	else if (s.pressaoBar < 2.5 && veiculo.rpm > 1100) ocorrencias.push({
		sensor: "pressao",
		severidade: "critico",
		titulo: `Pressão hidráulica em ${s.pressaoBar.toFixed(1)} bar`,
		detalhe: "Abaixo da faixa segura com o motor acelerado: lubrificação comprometida."
	});
	if (falha === "sensor_dht22") ocorrencias.push({
		sensor: "dht22",
		severidade: "atencao",
		titulo: "DHT22 sem resposta",
		detalhe: "Condição ambiente indisponível neste ciclo."
	});
	else if (s.umidadePct >= LIMIARES_FIRMWARE.umidadePct) ocorrencias.push({
		sensor: "dht22",
		severidade: "atencao",
		titulo: `Umidade em ${s.umidadePct.toFixed(0)} %`,
		detalhe: "Ar saturado: dissipação de calor prejudicada e chuva iminente."
	});
	if (falha === "perda_wifi") ocorrencias.push({
		sensor: "wifi",
		severidade: "atencao",
		titulo: "Sem Wi-Fi",
		detalhe: "A placa continua medindo e alertando localmente, mas nada chega ao servidor."
	});
	if (veiculo.patinagem > .55 && Math.abs(veiculo.velocidadeFrenteMs) < 1.2) ocorrencias.push({
		sensor: "mpu6050",
		severidade: "alto",
		titulo: `Rodas patinando (${(veiculo.patinagem * 100).toFixed(0)} %)`,
		detalhe: "Tração pedida acima do que o solo devolve, com a máquina praticamente parada. É assim que se atola: insistir agora afunda mais."
	});
	if (zona === "agua" || veiculo.submersoM > .05) ocorrencias.push({
		sensor: "mpu6050",
		severidade: "critico",
		titulo: "Máquina dentro da água",
		detalhe: "Perda total provável. É o sinistro que o projeto existe para evitar."
	});
	else if (dAgua < 25) ocorrencias.push({
		sensor: "mpu6050",
		severidade: "alto",
		titulo: `A ${dAgua.toFixed(0)} m da água`,
		detalhe: "Margem encharcada: afastar-se antes que o solo ceda."
	});
	return {
		ocorrencias,
		zona,
		distanciaAguaM: dAgua,
		alertaDispositivo: falha !== "sensor_ds18b20" && s.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC || falha !== "sensor_dht22" && s.umidadePct >= LIMIARES_FIRMWARE.umidadePct || falha !== "sensor_mpu6050" && (s.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus || s.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG)
	};
}
/**
* Perfil declarado nos pacotes do simulador.
*
* NÃO é "physical": o servidor trata tudo que não for physical como simulado, e
* é assim que dado de demonstração nunca se disfarça de telemetria de campo.
*/
var PERFIL_SIMULADOR = "simulador-3d";
var G = 9.80665;
function montarPacoteRevJ(deviceId, s, veiculo, falha, uptimeMs, rssiDbm) {
	const dsOk = falha !== "sensor_ds18b20";
	const dhtOk = falha !== "sensor_dht22";
	const imuOk = falha !== "sensor_mpu6050";
	const { alertaDispositivo } = diagnosticar(s, veiculo, falha);
	const axG = imuOk ? Number((veiculo.acelLocalX / G).toFixed(3)) : void 0;
	const ayG = imuOk ? Number((veiculo.acelLocalZ / G).toFixed(3)) : void 0;
	const azG = imuOk ? Number((veiculo.acelLocalY / G).toFixed(3)) : void 0;
	return {
		device: deviceId,
		uptime_ms: Math.round(uptimeMs),
		profile: PERFIL_SIMULADOR,
		wifi_rssi_dbm: falha === "perda_wifi" ? 0 : rssiDbm,
		alert: alertaDispositivo,
		sensors: {
			ds18b20_ok: dsOk,
			dht22_ok: dhtOk,
			mpu6050_ok: imuOk
		},
		temperature: {
			...dsOk ? { ds18b20_c: s.temperaturaMotorC } : {},
			...dhtOk ? { dht22_c: s.temperaturaArC } : {}
		},
		...dhtOk ? { humidity_percent: s.umidadePct } : {},
		...imuOk ? { imu: {
			ax_g: axG,
			ay_g: ayG,
			az_g: azG,
			tilt_deg: s.inclinacaoGraus,
			vibration_g: s.vibracaoG
		} } : {},
		pressure: {
			adc: Math.round(s.pressaoEntradaV / 2 / 3.3 * 4095),
			gpio34_v: Number((s.pressaoEntradaV / 2).toFixed(3)),
			sensor_input_v_est: s.pressaoEntradaV,
			engineering_unit: "REQUIRES_SENSOR_CALIBRATION"
		}
	};
}
/**
* Campos extras do contrato plano, enviados junto na querystring.
*
* O REV J físico não tem GPS nem lê a ECU, mas o simulador conhece a posição e
* a rotação reais — e desperdiçá-las empobreceria a demonstração. Vão pelo
* contrato plano, que o endpoint já aceita, e não pelo JSON aninhado: assim o
* pacote REV J continua idêntico ao que a placa manda.
*/
function extrasContratoPlano(s, veiculo, lat, lon) {
	return {
		lat: lat.toFixed(6),
		lon: lon.toFixed(6),
		vel: Math.abs(velocidadeKmh(veiculo)).toFixed(1),
		bearing: ((veiculo.guinada * 180 / Math.PI + 360) % 360).toFixed(0),
		rpm: String(s.rpm),
		carga: (s.carga * 100).toFixed(0),
		comb: s.combustivelPct.toFixed(1),
		hmotor: s.horimetroH.toFixed(2),
		fix: "1"
	};
}
/**
* Converte a posição local (metros no campo) para latitude/longitude reais,
* ancoradas na sede da fazenda cadastrada. Sem isso a telemetria do simulador
* cairia sempre no mesmo ponto e o mapa não mostraria movimento.
*/
function localParaLatLon(x, z, latSede, lonSede) {
	const METROS_POR_GRAU_LAT = 111320;
	const metrosPorGrauLon = 111320 * Math.cos(latSede * Math.PI / 180);
	return {
		lat: latSede + z / METROS_POR_GRAU_LAT,
		lon: lonSede + x / (metrosPorGrauLon || 1)
	};
}
/**
* A SAM-001 desenhada como ela é.
*
* POR QUE UM DESENHO DA PLACA, E NÃO UMA LISTA DE NÚMEROS
* Quem vê a demonstração precisa entender, sem explicação, que existe uma
* placa física com sensores ligados em pinos específicos e que os números da
* tela vêm de lá. Uma tabela não faz isso; um DevKit desenhado com a pinagem
* real, os fios saindo de cada GPIO e o LED piscando quando o dado sobe, faz.
*
* A pinagem é a do ESP32 DevKit V1 de verdade (30 pinos), e os pinos marcados
* são exatamente os do `config.h` REV J. Os limiares mostrados são os DA PLACA,
* não os do servidor: são julgamentos diferentes e ambos importam. A placa
* avisa o condutor pelo buzzer com regras conservadoras e locais; o servidor
* decide o score vendo clima e geofence.
*/
var PINOS_ESQUERDA = [
	"3V3",
	"GND",
	"D15",
	"D2",
	"D4",
	"RX2",
	"TX2",
	"D5",
	"D18",
	"D19",
	"D21",
	"RX0",
	"TX0",
	"D22",
	"D23"
];
var PINOS_DIREITA = [
	"VIN",
	"GND",
	"D13",
	"D12",
	"D14",
	"D27",
	"D26",
	"D25",
	"D33",
	"D32",
	"D35",
	"D34",
	"VN",
	"VP",
	"EN"
];
var SENSORES = [
	{
		id: "ds18b20",
		rotulo: "DS18B20 · bloco do motor",
		curto: "DS18B20",
		gpio: "GPIO4 · conector J1",
		pinos: ["D4"],
		icone: Thermometer,
		cor: "#f97316",
		lado: "esq",
		y: 74
	},
	{
		id: "dht22",
		rotulo: "DHT22 · ar da cabine",
		curto: "DHT22",
		gpio: "GPIO23 · conector J3",
		pinos: ["D23"],
		icone: Droplets,
		cor: "#38bdf8",
		lado: "esq",
		y: 158
	},
	{
		id: "mpu6050",
		rotulo: "MPU6050 · chassi",
		curto: "MPU6050",
		gpio: "GPIO21/22 (I²C) · J2",
		pinos: ["D21", "D22"],
		icone: Move3d,
		cor: "#a78bfa",
		lado: "esq",
		y: 242
	},
	{
		id: "pressao",
		rotulo: "Transdutor 0–10 bar",
		curto: "PRESSÃO",
		gpio: "GPIO34 (ADC1) · J5",
		pinos: ["D34"],
		icone: Gauge,
		cor: "#fbbf24",
		lado: "dir",
		y: 158
	},
	{
		id: "wifi",
		rotulo: "Rádio Wi-Fi 2,4 GHz",
		curto: "Wi-Fi",
		gpio: "interno ao módulo",
		pinos: [],
		icone: Wifi,
		cor: "#22d3ee",
		lado: "dir",
		y: 74
	}
];
var LARGURA = 460;
var ALTURA = 320;
/** Retângulo da placa dentro do viewBox. */
var PLACA = {
	x: 186,
	y: 30,
	l: 88,
	a: 262
};
var PASSO_PINO = (PLACA.a - 62) / (PINOS_ESQUERDA.length - 1);
var Y_PRIMEIRO_PINO = PLACA.y + 46;
function yDoPino(indice) {
	return Y_PRIMEIRO_PINO + indice * PASSO_PINO;
}
function localDoPino(nome) {
	const iEsq = PINOS_ESQUERDA.indexOf(nome);
	if (iEsq >= 0) return {
		x: PLACA.x + 7,
		y: yDoPino(iEsq),
		lado: "esq"
	};
	const iDir = PINOS_DIREITA.indexOf(nome);
	if (iDir >= 0) return {
		x: PLACA.x + PLACA.l - 7,
		y: yDoPino(iDir),
		lado: "dir"
	};
	return null;
}
function Placa({ sensoresAtivos, semWifi, alerta, transmitindo }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: `0 0 ${LARGURA} ${ALTURA}`,
		className: "w-full",
		role: "img",
		"aria-label": "Placa SAM-001 (ESP32 DevKit V1) com os sensores ligados aos pinos",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("defs", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
				id: "pcb",
				x1: "0",
				y1: "0",
				x2: "1",
				y2: "1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
					offset: "0%",
					stopColor: "#0f3b2c"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
					offset: "100%",
					stopColor: "#0a2a20"
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
				id: "blindagem",
				x1: "0",
				y1: "0",
				x2: "0",
				y2: "1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "0%",
						stopColor: "#cfd6da"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "55%",
						stopColor: "#9aa4aa"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "100%",
						stopColor: "#c3cbd0"
					})
				]
			})] }),
			SENSORES.flatMap((s) => s.pinos.map((nomePino, i) => {
				const pino = localDoPino(nomePino);
				if (!pino) return null;
				const xModulo = s.lado === "esq" ? 128 : LARGURA - 128;
				const yModulo = s.y + 14 + i * 11;
				const controle = s.lado === "esq" ? -46 : 46;
				const ativo = sensoresAtivos.has(s.id);
				return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: `M ${xModulo} ${yModulo} C ${xModulo + controle} ${yModulo}, ${pino.x - controle} ${pino.y}, ${pino.x} ${pino.y}`,
					fill: "none",
					stroke: s.cor,
					strokeWidth: 2.1,
					strokeLinecap: "round",
					opacity: ativo ? 1 : .55,
					strokeDasharray: transmitindo ? "7 5" : void 0,
					children: transmitindo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("animate", {
						attributeName: "stroke-dashoffset",
						from: "24",
						to: "0",
						dur: "0.8s",
						repeatCount: "indefinite"
					})
				}, `${s.id}-${nomePino}`);
			})),
			SENSORES.map((s) => {
				const ativo = sensoresAtivos.has(s.id);
				const x = s.lado === "esq" ? 26 : LARGURA - 128;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x,
						y: s.y,
						width: 102,
						height: 44,
						rx: 5,
						fill: "#132030",
						stroke: ativo ? s.cor : "#2c3a4a",
						strokeWidth: ativo ? 2 : 1.2
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x: x + 6,
						y: s.y + 7,
						width: 18,
						height: 18,
						rx: 3,
						fill: s.cor,
						opacity: .25
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: x + 15,
						cy: s.y + 16,
						r: 4.4,
						fill: s.cor,
						opacity: ativo ? 1 : .6
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: x + 30,
						y: s.y + 19,
						fontSize: 10.5,
						fill: "#dbe6f0",
						fontWeight: "600",
						children: s.curto
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: x + 8,
						y: s.y + 37,
						fontSize: 8.4,
						fill: "#7f93a8",
						children: s.gpio
					})
				] }, s.id);
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: PLACA.x,
				y: PLACA.y,
				width: PLACA.l,
				height: PLACA.a,
				rx: 5,
				fill: "url(#pcb)",
				stroke: "#07231a",
				strokeWidth: 1.4
			}),
			[
				[PLACA.x + 7, PLACA.y + 7],
				[PLACA.x + PLACA.l - 7, PLACA.y + 7],
				[PLACA.x + 7, PLACA.y + PLACA.a - 7],
				[PLACA.x + PLACA.l - 7, PLACA.y + PLACA.a - 7]
			].map(([cx, cy], i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx,
				cy,
				r: 2.6,
				fill: "#061a14"
			}, i)),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: PLACA.x + 13,
				y: PLACA.y + 16,
				width: PLACA.l - 26,
				height: 70,
				rx: 2.5,
				fill: "url(#blindagem)",
				stroke: "#7c868c"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
				x: PLACA.x + PLACA.l / 2,
				y: PLACA.y + 48,
				textAnchor: "middle",
				fontSize: 7.6,
				fill: "#39434a",
				fontWeight: "700",
				children: "ESP-WROOM-32"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
				x: PLACA.x + PLACA.l / 2,
				y: PLACA.y + 60,
				textAnchor: "middle",
				fontSize: 5.8,
				fill: "#5b666d",
				children: "FCC ID: 2AC7Z-ESPWROOM32"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: `M ${PLACA.x + 22} ${PLACA.y + 10} h 8 v -5 h 8 v 5 h 8 v -5 h 8 v 5 h 8`,
				fill: "none",
				stroke: semWifi ? "#3f4b57" : "#d8b34a",
				strokeWidth: 2
			}),
			[{
				x: PLACA.x + 16,
				rot: "EN"
			}, {
				x: PLACA.x + PLACA.l - 32,
				rot: "BOOT"
			}].map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: b.x,
					y: PLACA.y + 236,
					width: 16,
					height: 12,
					rx: 2,
					fill: "#2b3238"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: b.x + 4,
					y: PLACA.y + 239,
					width: 8,
					height: 6,
					rx: 1,
					fill: "#d8dde0"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
					x: b.x + 8,
					y: PLACA.y + 256,
					textAnchor: "middle",
					fontSize: 5.6,
					fill: "#8fb8a4",
					children: b.rot
				})
			] }, b.rot)),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: PLACA.x + PLACA.l / 2 - 13,
				y: PLACA.y + PLACA.a - 8,
				width: 26,
				height: 14,
				rx: 2,
				fill: "#aeb6bb",
				stroke: "#7d868c"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: PLACA.x + PLACA.l / 2 - 9,
				y: PLACA.y + PLACA.a - 5,
				width: 18,
				height: 7,
				rx: 1.5,
				fill: "#3a4247"
			}),
			[PINOS_ESQUERDA, PINOS_DIREITA].map((coluna, ic) => coluna.map((nome, i) => {
				const esq = ic === 0;
				const x = esq ? PLACA.x + 7 : PLACA.x + PLACA.l - 7;
				const y = yDoPino(i);
				const usado = SENSORES.some((s) => s.pinos.includes(nome));
				const sensor = SENSORES.find((s) => s.pinos.includes(nome));
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x: x - 4,
						y: y - 4,
						width: 8,
						height: 8,
						rx: 1,
						fill: "#1a1d1f"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: x,
						cy: y,
						r: 2.6,
						fill: usado ? sensor?.cor ?? "#d8b34a" : "#c9a227",
						opacity: usado ? 1 : .75
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: esq ? x + 8 : x - 8,
						y: y + 2.6,
						textAnchor: esq ? "start" : "end",
						fontSize: 6.2,
						fill: usado ? "#e9f2ea" : "#79957f",
						fontWeight: usado ? "700" : "400",
						children: nome
					})
				] }, `${ic}-${nome}`);
			})),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
					cx: PLACA.x + 22,
					cy: PLACA.y + 96,
					r: 3.4,
					fill: "#e5484d",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("animate", {
						attributeName: "opacity",
						values: "1;0.75;1",
						dur: "2.4s",
						repeatCount: "indefinite"
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
					x: PLACA.x + 28,
					y: PLACA.y + 99,
					fontSize: 5.6,
					fill: "#8fb8a4",
					children: "PWR"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
					cx: PLACA.x + PLACA.l - 22,
					cy: PLACA.y + 96,
					r: 3.4,
					fill: transmitindo ? "#3b82f6" : "#1c3350",
					children: transmitindo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("animate", {
						attributeName: "r",
						values: "3.4;4.6;3.4",
						dur: "0.5s",
						repeatCount: "indefinite"
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
					x: PLACA.x + PLACA.l - 28,
					y: PLACA.y + 99,
					textAnchor: "end",
					fontSize: 5.6,
					fill: "#8fb8a4",
					children: "LED"
				})
			] }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
				transform: `translate(${LARGURA - 128} 244)`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x: 0,
						y: 0,
						width: 102,
						height: 44,
						rx: 5,
						fill: "#132030",
						stroke: alerta ? "#e5484d" : "#2c3a4a",
						strokeWidth: alerta ? 2 : 1.2
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: 20,
						cy: 22,
						r: 11,
						fill: "#1b1f24",
						stroke: "#39424b"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: 20,
						cy: 22,
						r: 3,
						fill: "#0b0e11"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: 38,
						y: 20,
						fontSize: 10.5,
						fill: "#dbe6f0",
						fontWeight: "600",
						children: "BUZZER"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: 38,
						y: 33,
						fontSize: 8.4,
						fill: "#7f93a8",
						children: "GPIO13 · J4"
					}),
					alerta && [
						1,
						2,
						3
					].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("circle", {
						cx: 20,
						cy: 22,
						r: 11 + i * 5,
						fill: "none",
						stroke: "#e5484d",
						strokeWidth: 1.4,
						opacity: 0,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("animate", {
							attributeName: "opacity",
							values: "0.85;0",
							dur: "1s",
							begin: `${i * .22}s`,
							repeatCount: "indefinite"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("animate", {
							attributeName: "r",
							values: `${11 + i * 2};${20 + i * 6}`,
							dur: "1s",
							begin: `${i * .22}s`,
							repeatCount: "indefinite"
						})]
					}, i))
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				transform: `translate(${LARGURA - 128} 74)`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: `M 96 26 C 130 26, 130 -6, ${PLACA.x + PLACA.l - (LARGURA - 128)} 6`,
					fill: "none",
					stroke: semWifi ? "#3f4b57" : "#22d3ee",
					strokeWidth: 2,
					strokeDasharray: "4 4",
					opacity: .7
				})
			})
		]
	});
}
/**
* O que sairia pela USB.
*
* O firmware REV J escreve no serial a cada leitura. Mostrar as mesmas linhas
* aqui é o que convence quem já abriu um monitor serial de que o pacote é o
* pacote — e é onde o operador vê o instante exato em que um limiar disparou.
*/
function MonitorSerial({ linhas }) {
	const fim = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		fim.current?.scrollIntoView({ block: "end" });
	}, [linhas]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "max-h-40 overflow-y-auto rounded-md border border-linha bg-[#080c11] p-2",
		children: [linhas.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "numero text-[10px] text-muted-foreground",
			children: "Aguardando a primeira leitura da placa…"
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
			className: "numero whitespace-pre-wrap break-all text-[10px] leading-relaxed text-[#8fd8a8]",
			children: linhas.join("\n")
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: fim })]
	});
}
function PainelESP32({ sensores, ocorrencias, semWifi, alertaDispositivo, transmitindo, pacotesEnviados, linhasSerial }) {
	const acionados = new Set(ocorrencias.map((o) => o.sensor));
	const limiarBaixoDemais = sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC && sensores.temperaturaMotorC < 95;
	const valorDe = (id) => {
		switch (id) {
			case "ds18b20": return {
				texto: `${sensores.temperaturaMotorC.toFixed(1)} °C`,
				alerta: sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC
			};
			case "dht22": return {
				texto: `${sensores.temperaturaArC.toFixed(1)} °C · ${sensores.umidadePct.toFixed(0)} %`,
				alerta: sensores.umidadePct >= LIMIARES_FIRMWARE.umidadePct
			};
			case "mpu6050": return {
				texto: `${sensores.inclinacaoGraus.toFixed(1)}° · ${sensores.vibracaoG.toFixed(2)} g`,
				alerta: sensores.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus || sensores.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG
			};
			case "pressao": return {
				texto: `${sensores.pressaoEntradaV.toFixed(2)} V → ${sensores.pressaoBar.toFixed(1)} bar`,
				alerta: sensores.pressaoBar < 2.5
			};
			case "wifi": return {
				texto: semWifi ? "desconectado" : "conectado",
				alerta: semWifi
			};
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-lg border border-linha bg-painel",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between border-b border-linha px-3 py-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5 text-xs font-semibold",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, {
						className: "size-3.5 text-primary",
						"aria-hidden": true
					}), " SAM-001 REV J"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `selo ${transmitindo ? "selo-ia" : "selo-neutro"}`,
					children: transmitindo ? "transmitindo" : "em repouso"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "border-b border-linha bg-[#0b1118] px-2 py-2",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Placa, {
					sensoresAtivos: acionados,
					semWifi,
					alerta: alertaDispositivo,
					transmitindo
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "divide-y divide-linha/60",
				children: SENSORES.map((s) => {
					const v = valorDe(s.id);
					const ativo = acionados.has(s.id);
					const Icone = s.id === "wifi" && semWifi ? WifiOff : s.icone;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `flex items-center gap-2.5 px-3 py-2 transition-colors ${ativo ? "bg-risco-alto-fraco/40" : ""}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "flex size-7 shrink-0 items-center justify-center rounded-md transition-all",
								style: {
									background: ativo ? `${s.cor}22` : "var(--superficie-alta)",
									boxShadow: ativo ? `0 0 0 1px ${s.cor}` : "none"
								},
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icone, {
									className: "size-3.5",
									style: { color: ativo ? s.cor : "var(--muted-foreground)" },
									"aria-hidden": true
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 flex-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "truncate text-[11px] font-medium",
									children: s.rotulo
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "numero text-[10px] text-muted-foreground",
									children: s.gpio
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `numero text-xs ${v.alerta ? "text-risco-critico" : "text-foreground"}`,
								children: v.texto
							})
						]
					}, s.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "border-t border-linha p-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-1.5 flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[10px] font-semibold uppercase tracking-wide text-muted-foreground",
							children: "Monitor serial · 115200 baud"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "numero text-[10px] text-muted-foreground",
							children: [pacotesEnviados, " pacote(s)"]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MonitorSerial, { linhas: linhasSerial }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1.5 text-[10px] text-muted-foreground",
						children: [
							"Limiares do ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "config.h"
							}),
							": ",
							LIMIARES_FIRMWARE.temperaturaC,
							" °C · ",
							LIMIARES_FIRMWARE.umidadePct,
							" % · ",
							LIMIARES_FIRMWARE.inclinacaoGraus,
							"° ·",
							" ",
							LIMIARES_FIRMWARE.vibracaoG,
							" g"
						]
					}),
					limiarBaixoDemais && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1.5 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[10px] text-risco-moderado",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Achado do simulador:" }),
							" o motor está a",
							" ",
							sensores.temperaturaMotorC.toFixed(0),
							" °C, que é faixa normal de trabalho para um diesel agrícola — mas acima de",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", {
								className: "numero",
								children: ["ALERT_TEMPERATURE_C = ", LIMIARES_FIRMWARE.temperaturaC]
							}),
							" ",
							"do ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "numero",
								children: "config.h"
							}),
							". Com o DS18B20 no bloco do motor, esse limiar deixa o buzzer tocando o turno inteiro e o condutor aprende a ignorá-lo. Provável ajuste: 95–105 °C."
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "border-t border-linha p-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, {
						className: `size-3 ${alertaDispositivo ? "animate-pulse text-risco-critico" : ""}`,
						"aria-hidden": true
					}), "Detectado a bordo"]
				}), ocorrencias.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-[11px] text-muted-foreground",
					children: "Nenhuma condição de risco. A placa segue medindo e enviando normalmente."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "space-y-1.5",
					children: ocorrencias.map((o, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex items-start gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `mt-0.5 selo ${o.severidade === "critico" ? "selo-critico" : o.severidade === "alto" ? "selo-alto" : "selo-moderado"}`,
							children: o.severidade
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "min-w-0 flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "block text-[11px] font-medium leading-tight",
								children: o.titulo
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "block text-[10px] leading-tight text-muted-foreground",
								children: o.detalhe
							})]
						})]
					}, i))
				})]
			})
		]
	});
}
/**
* Minimapa do campo — orientação espacial do operador.
*
* Desenha as feições que mudam a decisão de quem está dirigindo: água, várzea
* encharcada, pedregulho, encosta, estrada e sede. É o mesmo mapa mental que o
* modelo de risco usa, na tela.
*/
function Minimapa({ x, z, rumo, tamanho = 132 }) {
	const px = (mx) => (mx + 400) / 800 * 100;
	const py = (mz) => 100 - (mz + 400) / 800 * 100;
	const escala = 100 / 800;
	const anguloCorrego = (0, import_react.useMemo)(() => Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1) * 180 / Math.PI, []);
	const compCorrego = (0, import_react.useMemo)(() => Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1) * escala, [escala]);
	const anguloEstrada = (0, import_react.useMemo)(() => Math.atan2(ESTRADA.z2 - ESTRADA.z1, ESTRADA.x2 - ESTRADA.x1) * 180 / Math.PI, []);
	const compEstrada = (0, import_react.useMemo)(() => Math.hypot(ESTRADA.x2 - ESTRADA.x1, ESTRADA.z2 - ESTRADA.z1) * escala, [escala]);
	const jx = px(x);
	const jy = py(z);
	const grausSeta = rumo * 180 / Math.PI;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 100 100",
		style: {
			width: tamanho,
			height: tamanho
		},
		role: "img",
		"aria-label": "Minimapa do campo com a posição do trator",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: 100,
				height: 100,
				fill: "#3f4d2c",
				rx: 3
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: px(LAGO.x),
				cy: py(LAGO.z),
				r: (LAGO.raio + 55) * escala,
				fill: "#4a5a3a",
				opacity: .75
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				transform: `translate(${px((CORREGO.x1 + CORREGO.x2) / 2)} ${py((CORREGO.z1 + CORREGO.z2) / 2)}) rotate(${-anguloCorrego})`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: -compCorrego / 2,
					y: -((CORREGO.largura + 110) * escala) / 2,
					width: compCorrego,
					height: (CORREGO.largura + 110) * escala,
					fill: "#4a5a3a",
					opacity: .75
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: px(PEDREGULHO.x),
				cy: py(PEDREGULHO.z),
				r: PEDREGULHO.raio * escala,
				fill: "#6d675a",
				opacity: .6
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				transform: `translate(${px((ESTRADA.x1 + ESTRADA.x2) / 2)} ${py((ESTRADA.z1 + ESTRADA.z2) / 2)}) rotate(${-anguloEstrada})`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: -compEstrada / 2,
					y: -(ESTRADA.largura * escala) / 2,
					width: compEstrada,
					height: ESTRADA.largura * escala,
					fill: "#8a7a5e",
					opacity: .9
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: px(LAGO.x),
				cy: py(LAGO.z),
				r: LAGO.raio * escala,
				fill: "#1b4a6b"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				transform: `translate(${px((CORREGO.x1 + CORREGO.x2) / 2)} ${py((CORREGO.z1 + CORREGO.z2) / 2)}) rotate(${-anguloCorrego})`,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: -compCorrego / 2,
					y: -(CORREGO.largura * escala) / 2,
					width: compCorrego,
					height: CORREGO.largura * escala,
					fill: "#1b4a6b"
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: px(SEDE.x) - 2.2,
				y: py(SEDE.z) - 2.2,
				width: 4.4,
				height: 4.4,
				fill: "#b9b3a4",
				rx: .8
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
				transform: `translate(${jx} ${jy}) rotate(${grausSeta})`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
					r: 5,
					fill: "var(--primary)",
					opacity: .22
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: "M 0 -4.2 L 2.8 3.4 L 0 1.9 L -2.8 3.4 Z",
					fill: "var(--primary)"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: 100,
				height: 100,
				fill: "none",
				stroke: "var(--linha)",
				strokeWidth: 1,
				rx: 3
			})
		]
	});
}
/**
* Painel de instrumentos sobre a cena.
*
* Mostra o que o operador de uma máquina agrícola olha: rotação, marcha,
* velocidade e as condições que mudam a decisão dele (distância da água,
* patinagem, inclinação). Cada número aqui é o mesmo que a SAM-001 está
* medindo e enviando — o HUD não tem fonte própria de verdade.
*
* Ele fica por cima do canvas em HTML, não dentro da cena 3D. Assim continua
* nítido em qualquer resolução, é lido por leitor de tela e não custa um único
* triângulo ao motor.
*/
/** Conta-giros em arco, com faixa vermelha a partir da rotação de potência. */
function Tacometro({ rpm, rpmCorte, rpmPotencia }) {
	const min = 0;
	const max = rpmCorte;
	const fracao = Math.max(0, Math.min(1, (rpm - min) / (max - min)));
	const ANG_INICIO = 150;
	const ANG_TOTAL = 240;
	const raio = 42;
	const centro = 50;
	const ponto = (frac, r) => {
		const a = (ANG_INICIO + frac * ANG_TOTAL) * Math.PI / 180;
		return [centro + Math.cos(a) * r, centro + Math.sin(a) * r];
	};
	const arco = (de, ate, r) => {
		const [x1, y1] = ponto(de, r);
		const [x2, y2] = ponto(ate, r);
		return `M ${x1} ${y1} A ${r} ${r} 0 ${(ate - de) * ANG_TOTAL > 180 ? 1 : 0} 1 ${x2} ${y2}`;
	};
	const inicioVermelho = (rpmPotencia - min) / (max - min);
	const [px, py] = ponto(fracao, raio - 4);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 100 100",
		className: "size-24",
		role: "img",
		"aria-label": `${rpm.toFixed(0)} rpm`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: arco(0, 1, raio),
				fill: "none",
				stroke: "var(--linha)",
				strokeWidth: 7
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: arco(inicioVermelho, 1, raio),
				fill: "none",
				stroke: "var(--risco-critico)",
				strokeWidth: 7,
				opacity: .5
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: arco(0, Math.max(.001, fracao), raio),
				fill: "none",
				stroke: fracao > inicioVermelho ? "var(--risco-critico)" : "var(--primary)",
				strokeWidth: 7,
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
				x1: centro,
				y1: centro,
				x2: px,
				y2: py,
				stroke: "var(--foreground)",
				strokeWidth: 2.2,
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: centro,
				cy: centro,
				r: 3.4,
				fill: "var(--foreground)"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
				x: centro,
				y: 76,
				textAnchor: "middle",
				fontSize: 13,
				fill: "var(--foreground)",
				fontFamily: "var(--font-mono)",
				fontWeight: "600",
				children: rpm.toFixed(0)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
				x: centro,
				y: 85,
				textAnchor: "middle",
				fontSize: 7,
				fill: "var(--muted-foreground)",
				children: "rpm"
			})
		]
	});
}
/**
* Horizonte artificial.
*
* O número da inclinação diz quanto; este desenho diz para QUE LADO. Numa
* encosta é a diferença entre saber que está inclinado e saber que a roda que
* vai levantar é a de cima.
*/
function Inclinometro({ rolagem, arfagem }) {
	const grausRolagem = rolagem * 180 / Math.PI;
	const deslocamento = Math.max(-26, Math.min(26, arfagem * 180 / Math.PI * 1.1));
	const critico = Math.abs(grausRolagem) > 25;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 64 64",
		className: "size-14",
		role: "img",
		"aria-label": "Inclinação da máquina",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("clipPath", {
				id: "hud-recorte",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
					cx: 32,
					cy: 32,
					r: 26
				})
			}) }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: 32,
				cy: 32,
				r: 26,
				fill: "#1b2b3a"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				clipPath: "url(#hud-recorte)",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
					transform: `rotate(${-grausRolagem} 32 32) translate(0 ${deslocamento})`,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
							x: -30,
							y: 32,
							width: 124,
							height: 70,
							fill: "#6b5533"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
							x: -30,
							y: -38,
							width: 124,
							height: 70,
							fill: "#2c5f86"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
							x1: -30,
							y1: 32,
							x2: 94,
							y2: 32,
							stroke: "#e8edf2",
							strokeWidth: 1.4
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M 18 32 L 27 32 M 46 32 L 37 32 M 32 27 L 32 32",
				stroke: critico ? "var(--risco-critico)" : "var(--primary)",
				strokeWidth: 2.2,
				strokeLinecap: "round",
				fill: "none"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: 32,
				cy: 32,
				r: 26,
				fill: "none",
				stroke: critico ? "var(--risco-critico)" : "var(--linha)",
				strokeWidth: 2
			})
		]
	});
}
/** Barra horizontal com faixa de alerta — usada para carga, patinagem e água. */
function Barra({ rotulo, valor, maximo, unidade, limiar, invertido }) {
	const frac = Math.max(0, Math.min(1, valor / maximo));
	const alerta = limiar === void 0 ? false : invertido ? valor <= limiar : valor >= limiar;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex items-baseline justify-between gap-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-[9px] uppercase tracking-wide text-muted-foreground",
			children: rotulo
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: `numero text-[11px] ${alerta ? "text-risco-critico" : "text-foreground"}`,
			children: [valor.toFixed(valor < 10 ? 1 : 0), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "ml-0.5 text-[9px] text-muted-foreground",
				children: unidade
			})]
		})]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mt-0.5 h-1.5 overflow-hidden rounded-full bg-superficie-alta",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "h-full rounded-full transition-[width] duration-150",
			style: {
				width: `${frac * 100}%`,
				background: alerta ? "var(--risco-critico)" : "var(--primary)"
			}
		})
	})] });
}
function HUD({ veiculo, zona, distanciaAguaM, inclinacaoGraus, temperaturaMotorC, combustivelPct, nomeMaquina, rpmCorte, rpmPotencia, implemento }) {
	const kmh = Math.abs(velocidadeKmh(veiculo));
	const rodasNoAr = veiculo.rodas.filter((r) => !r.noChao).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-end gap-2 rounded-lg border border-linha bg-painel/85 p-2 backdrop-blur",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tacometro, {
					rpm: veiculo.rpm,
					rpmCorte,
					rpmPotencia
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "pb-1",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "numero text-4xl font-semibold leading-none tabular-nums",
							children: kmh.toFixed(0)
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[10px] text-muted-foreground",
							children: "km/h"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-1.5 flex items-center gap-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-neutro numero text-sm font-semibold",
									children: nomeMarcha(veiculo.marcha)
								}),
								veiculo.travado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-alto",
									children: "freio"
								}),
								veiculo.implemento && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "selo selo-ia",
									children: "TDF"
								})
							]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "pb-1 pl-1",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Inclinometro, {
						rolagem: veiculo.rolagem,
						arfagem: veiculo.arfagem
					})
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-52 space-y-1.5 rounded-lg border border-linha bg-painel/85 p-2.5 backdrop-blur",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "truncate text-[11px] font-semibold",
					children: nomeMaquina
				}), implemento && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "truncate text-[9px] text-muted-foreground",
					children: [
						implemento,
						" · ",
						veiculo.implemento ? "engatado" : "desengatado"
					]
				})] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[10px] font-medium",
							children: ROTULO_ZONA[zona]
						}),
						veiculo.tombado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "selo selo-critico",
							children: "TOMBOU"
						}),
						!veiculo.tombado && rodasNoAr > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "selo selo-alto",
							children: [rodasNoAr, " roda(s) no ar"]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Barra, {
					rotulo: "Distância da água",
					valor: Math.min(999, distanciaAguaM),
					maximo: 200,
					unidade: "m",
					limiar: 25,
					invertido: true
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Barra, {
					rotulo: "Inclinação",
					valor: inclinacaoGraus,
					maximo: 45,
					unidade: "°",
					limiar: 30
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Barra, {
					rotulo: "Patinagem",
					valor: veiculo.patinagem * 100,
					maximo: 100,
					unidade: "%",
					limiar: 55
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Barra, {
					rotulo: "Motor",
					valor: temperaturaMotorC,
					maximo: 130,
					unidade: "°C",
					limiar: 95
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Barra, {
					rotulo: "Combustível",
					valor: combustivelPct,
					maximo: 100,
					unidade: "%"
				})
			]
		})]
	});
}
var TelaSimulador = (0, import_react.lazy)(() => import("./tela-918R0IMa.mjs").then((m) => ({ default: m.TelaSimulador })));
var CHAVE_CREDENCIAL = "sompo.campo3d.dispositivo.v1";
var FALHAS = [
	{
		id: "nenhuma",
		rotulo: "Sem falha",
		descricao: "Todos os sensores respondendo."
	},
	{
		id: "superaquecimento",
		rotulo: "Superaquecimento",
		descricao: "Arrefecimento comprometido: o motor passa de 120 °C."
	},
	{
		id: "vazamento_hidraulico",
		rotulo: "Vazamento hidráulico",
		descricao: "Pressão despenca para menos de 1 bar."
	},
	{
		id: "sensor_ds18b20",
		rotulo: "DS18B20 mudo",
		descricao: "Sem temperatura do motor — avaliação degradada."
	},
	{
		id: "sensor_dht22",
		rotulo: "DHT22 mudo",
		descricao: "Sem condição ambiente."
	},
	{
		id: "sensor_mpu6050",
		rotulo: "MPU6050 mudo",
		descricao: "Sem inclinação nem vibração."
	},
	{
		id: "perda_wifi",
		rotulo: "Perda de Wi-Fi",
		descricao: "A placa mede e alerta, mas nada chega ao servidor."
	}
];
var CAMERAS = [
	{
		id: "perseguicao",
		rotulo: "Perseguição"
	},
	{
		id: "cabine",
		rotulo: "Cabine"
	},
	{
		id: "orbital",
		rotulo: "Orbital"
	},
	{
		id: "cinematica",
		rotulo: "Cinemática"
	}
];
var ROTEIRO = [
	{
		titulo: "Encosta a leste",
		texto: "Suba o morro à direita: a inclinação passa de 30° e, se curvar rápido, uma roda perde o contato — o começo real de um tombamento."
	},
	{
		titulo: "Margem do lago",
		texto: "Aproxime-se da água a noroeste. Na várzea o atrito cai a menos de 20%: acelerar faz patinar e afundar, não andar."
	},
	{
		titulo: "Trecho pedregoso",
		texto: "Atravesse a mancha cinza a sudoeste em velocidade: a vibração passa de 0,80 g."
	},
	{
		titulo: "Máquina alta",
		texto: "Troque para o pulverizador e refaça a encosta: com o centro de gravidade a 1,95 m ele tomba antes do trator."
	},
	{
		titulo: "Falhas injetadas",
		texto: "Derrube um sensor e veja a avaliação sair degradada em vez de otimista."
	}
];
/** Uma linha do monitor serial, no formato que o firmware REV J imprime. */
function linhaSerial(s, enviado) {
	return `[${(/* @__PURE__ */ new Date()).toLocaleTimeString("pt-BR", { hour12: false })}] T=${s.temperaturaMotorC.toFixed(1)}C AR=${s.temperaturaArC.toFixed(1)}C/${s.umidadePct.toFixed(0)}% TILT=${s.inclinacaoGraus.toFixed(1)}deg VIB=${s.vibracaoG.toFixed(2)}g P=${s.pressaoEntradaV.toFixed(2)}V RPM=${s.rpm.toFixed(0)} ` + (enviado ? "-> POST /api/public/telemetria" : "-> buffer");
}
function Campo3D() {
	const catalogo = useCatalogo();
	const [maquina, setMaquina] = (0, import_react.useState)("trator");
	const [modoCamera, setModoCamera] = (0, import_react.useState)("perseguicao");
	const [falha, setFalha] = (0, import_react.useState)("nenhuma");
	const [chuva, setChuva] = (0, import_react.useState)(0);
	const [horaDoDia, setHoraDoDia] = (0, import_react.useState)(14);
	const [brilho, setBrilho] = (0, import_react.useState)(1);
	const [implemento, setImplemento] = (0, import_react.useState)(false);
	const [pausado, setPausado] = (0, import_react.useState)(false);
	const [reiniciarEm, setReiniciarEm] = (0, import_react.useState)(0);
	const [veiculo, setVeiculo] = (0, import_react.useState)(() => criarEstadoVeiculo());
	const [sensores, setSensores] = (0, import_react.useState)(SENSORES_INICIAIS);
	const [diagnostico, setDiagnostico] = (0, import_react.useState)(null);
	const [deviceId, setDeviceId] = (0, import_react.useState)("");
	const [token, setToken] = (0, import_react.useState)("");
	const [enviando, setEnviando] = (0, import_react.useState)(false);
	const [intervaloS, setIntervaloS] = (0, import_react.useState)(10);
	const [ultimaResposta, setUltimaResposta] = (0, import_react.useState)(null);
	const [erroEnvio, setErroEnvio] = (0, import_react.useState)(null);
	const [pacotes, setPacotes] = (0, import_react.useState)(0);
	const [transmitindo, setTransmitindo] = (0, import_react.useState)(false);
	const [linhasSerial, setLinhasSerial] = (0, import_react.useState)([]);
	const amostraRef = (0, import_react.useRef)(null);
	const sensoresRef = (0, import_react.useRef)(SENSORES_INICIAIS);
	const climaRef = (0, import_react.useRef)({
		chuva: 0,
		temperaturaAmbienteC: 31
	});
	const falhaRef = (0, import_react.useRef)("nenhuma");
	const ultimoQuadro = (0, import_react.useRef)(0);
	const inicio = (0, import_react.useRef)(Date.now());
	climaRef.current = (0, import_react.useMemo)(() => ({
		chuva,
		temperaturaAmbienteC: 31 - chuva * 3 - (horaDoDia < 7 || horaDoDia > 19 ? 6 : 0)
	}), [chuva, horaDoDia]);
	falhaRef.current = falha;
	const especificacao = (0, import_react.useMemo)(() => CATALOGO_MAQUINAS.find((m) => m.id === maquina) ?? CATALOGO_MAQUINAS[0], [maquina]);
	/** Sede do dispositivo selecionado — ancora a posição local em lat/lon reais. */
	const sede = (0, import_react.useMemo)(() => {
		const disp = catalogo.DISPOSITIVOS.find((d) => d.deviceId === deviceId.trim());
		const faz = catalogo.FAZENDAS.find((f) => f.id === disp?.fazendaId) ?? catalogo.FAZENDAS[0] ?? null;
		return faz ? {
			lat: faz.lat,
			lon: faz.lon,
			nome: faz.nome
		} : null;
	}, [
		catalogo.DISPOSITIVOS,
		catalogo.FAZENDAS,
		deviceId
	]);
	(0, import_react.useEffect)(() => {
		try {
			const bruto = localStorage.getItem(CHAVE_CREDENCIAL);
			if (bruto) {
				const j = JSON.parse(bruto);
				setDeviceId(j.deviceId ?? "");
				setToken(j.token ?? "");
			}
		} catch {}
	}, []);
	/**
	* Cada amostra do motor avança a física dos sensores.
	*
	* O estado que chega é o objeto VIVO do simulador: ele é lido e copiado aqui,
	* nunca guardado por referência — senão o React estaria renderizando um
	* objeto que muda debaixo dele.
	*/
	const aoAmostrar = (0, import_react.useCallback)((estado) => {
		const agora = performance.now();
		const dt = ultimoQuadro.current === 0 ? 1 / 12 : (agora - ultimoQuadro.current) / 1e3;
		ultimoQuadro.current = agora;
		const novos = avancarSensores(sensoresRef.current, estado, climaRef.current, falhaRef.current, Math.min(.5, dt));
		sensoresRef.current = novos;
		const copia = {
			...estado,
			rodas: estado.rodas.map((r) => ({ ...r }))
		};
		amostraRef.current = {
			veiculo: copia,
			sensores: novos
		};
		setVeiculo(copia);
		setSensores(novos);
		setDiagnostico(diagnosticar(novos, copia, falhaRef.current));
	}, []);
	(0, import_react.useEffect)(() => {
		if (!enviando || !deviceId.trim() || !token.trim()) return;
		let vivo = true;
		const enviar = async () => {
			const a = amostraRef.current;
			if (!a || !vivo) return;
			if (falha === "perda_wifi") {
				setErroEnvio("Wi-Fi derrubado pela falha injetada — nenhum pacote sai da placa, como em campo.");
				setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, false)]);
				return;
			}
			setTransmitindo(true);
			try {
				const pacote = montarPacoteRevJ(deviceId.trim(), a.sensores, a.veiculo, falha, Date.now() - inicio.current, -58);
				const local = sede ? localParaLatLon(a.veiculo.x, a.veiculo.z, sede.lat, sede.lon) : null;
				const extras = local ? extrasContratoPlano(a.sensores, a.veiculo, local.lat, local.lon) : {};
				const qs = new URLSearchParams({
					id: deviceId.trim(),
					token: token.trim(),
					...extras
				});
				const r = await fetch(`/api/public/telemetria?${qs.toString()}`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(pacote)
				});
				const corpo = await r.json();
				if (!vivo) return;
				setUltimaResposta(corpo);
				setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, true)]);
				if (r.ok && corpo["ok"]) {
					setPacotes((n) => n + 1);
					setErroEnvio(null);
				} else setErroEnvio(String(corpo["erro"] ?? `HTTP ${r.status}`));
			} catch (e) {
				if (vivo) setErroEnvio(e instanceof Error ? e.message : "Falha de rede ao enviar.");
			} finally {
				if (vivo) setTimeout(() => setTransmitindo(false), 900);
			}
		};
		enviar();
		const t = setInterval(() => void enviar(), Math.max(3, intervaloS) * 1e3);
		return () => {
			vivo = false;
			clearInterval(t);
		};
	}, [
		enviando,
		deviceId,
		token,
		intervaloS,
		falha,
		sede
	]);
	const salvarCredencial = () => {
		localStorage.setItem(CHAVE_CREDENCIAL, JSON.stringify({
			deviceId: deviceId.trim(),
			token: token.trim()
		}));
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cabecalho, {
		titulo: "Campo 3D",
		descricao: "Motor de jogo de verdade (Sketchbook, three.js + cannon-es) rodando uma fazenda: veículo de raycast com suspensão por roda, atrito lido do solo a cada passo e transmissão diesel. Tombar e atolar acontecem de fato — e o pacote gerado é idêntico ao do firmware REV J, percorrendo o pipeline real até o banco.",
		acoes: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "selo selo-simulado",
				children: ["perfil ", PERFIL_SIMULADOR]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => setPausado((p) => !p),
				children: [pausado ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, {
					className: "size-3.5",
					"aria-hidden": true
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, {
					className: "size-3.5",
					"aria-hidden": true
				}), pausado ? "Retomar" : "Pausar"]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
				tamanho: "sm",
				onClick: () => setReiniciarEm(Date.now()),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, {
					className: "size-3.5",
					"aria-hidden": true
				}), " Voltar à sede"]
			})
		] })
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "space-y-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative h-[70vh] min-h-[480px] overflow-hidden rounded-lg border border-linha",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
					fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex h-full items-center justify-center text-sm text-muted-foreground",
						children: "Carregando o motor 3D…"
					}),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(TelaSimulador, {
						maquina,
						camera: modoCamera,
						hora: horaDoDia,
						chuva,
						brilho,
						pausado,
						implemento,
						reiniciarEm,
						aoAmostrar,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(HUD, {
								veiculo,
								zona: diagnostico?.zona ?? "sede",
								distanciaAguaM: diagnostico?.distanciaAguaM ?? 999,
								inclinacaoGraus: sensores.inclinacaoGraus,
								temperaturaMotorC: sensores.temperaturaMotorC,
								combustivelPct: sensores.combustivelPct,
								nomeMaquina: especificacao.nome,
								rpmCorte: 2600,
								rpmPotencia: 2200
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "pointer-events-none absolute right-3 top-3 rounded-md border border-linha bg-painel/85 p-1.5 backdrop-blur",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimapa, {
									x: veiculo.x,
									z: veiculo.z,
									rumo: veiculo.guinada
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "absolute left-3 top-3 flex flex-col gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur",
									children: CATALOGO_MAQUINAS.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => setMaquina(m.id),
										className: `selo ${maquina === m.id ? "selo-ia" : "selo-neutro"}`,
										children: m.nome
									}, m.id))
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur",
									children: CAMERAS.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => setModoCamera(c.id),
										className: `selo ${modoCamera === c.id ? "selo-ia" : "selo-neutro"}`,
										title: "Alternar câmera de cabine com a tecla V",
										children: c.rotulo
									}, c.id))
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground md:block",
								children: "clique na cena para capturar o mouse · W/S acelera e freia · A/D esterça · espaço trava · V cabine · F engata o implemento · Shift+R reinicia"
							})
						]
					})
				}), pausado && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white",
					children: "Simulação pausada."
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 gap-3 md:grid-cols-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tractor, {
								className: "size-3.5",
								"aria-hidden": true
							}), " Máquina"]
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: maquina,
								onChange: (e) => setMaquina(e.target.value),
								className: "h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm",
								children: CATALOGO_MAQUINAS.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: m.id,
									children: m.nome
								}, m.id))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "mt-2 flex items-center gap-2 text-[11px] text-muted-foreground",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: implemento,
									onChange: (e) => setImplemento(e.target.checked)
								}), "Implemento engatado (tecla F na cena faz o mesmo)"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: "O implemento cobra torque do motor: a temperatura sobe e a patinagem começa antes."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
								className: "size-3.5",
								"aria-hidden": true
							}), " Falha injetada"]
						}),
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
							value: falha,
							onChange: (e) => setFalha(e.target.value),
							className: "h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm",
							children: FALHAS.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: f.id,
								children: f.rotulo
							}, f.id))
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1.5 text-[11px] text-muted-foreground",
							children: FALHAS.find((f) => f.id === falha)?.descricao
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CloudRain, {
								className: "size-3.5",
								"aria-hidden": true
							}), " Chuva"]
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "range",
								min: 0,
								max: 1,
								step: .05,
								value: chuva,
								onChange: (e) => setChuva(Number(e.target.value)),
								className: "w-full",
								"aria-label": "Intensidade de chuva"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 flex justify-between text-[11px] text-muted-foreground",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "seco" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "numero",
										children: [(chuva * 100).toFixed(0), " %"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "forte" })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: "A chuva reduz o atrito disponível, encharca o solo e satura o DHT22."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SunDim, {
								className: "size-3.5",
								"aria-hidden": true
							}), " Brilho"]
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "range",
								min: .4,
								max: 2,
								step: .05,
								value: brilho,
								onChange: (e) => setBrilho(Number(e.target.value)),
								className: "w-full",
								"aria-label": "Brilho da cena"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 flex justify-between text-[11px] text-muted-foreground",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "escuro" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "numero",
										children: [brilho.toFixed(2), "×"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "claro" })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: "Exposição da câmera. Em 1,00× a cena fica com a iluminação do motor original."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
						titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sun, {
								className: "size-3.5",
								"aria-hidden": true
							}), " Hora do dia"]
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "range",
								min: 0,
								max: 24,
								step: .25,
								value: horaDoDia,
								onChange: (e) => setHoraDoDia(Number(e.target.value)),
								className: "w-full",
								"aria-label": "Hora do dia"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 flex justify-between text-[11px] text-muted-foreground",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "00h" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "numero",
										children: [
											String(Math.floor(horaDoDia)).padStart(2, "0"),
											":",
											String(Math.round(horaDoDia % 1 * 60)).padStart(2, "0")
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "24h" })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-[11px] text-muted-foreground",
								children: "À noite os faróis acendem sozinhos e a temperatura ambiente cai."
							})
						]
					})
				]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "space-y-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PainelESP32, {
					sensores,
					ocorrencias: diagnostico?.ocorrencias ?? [],
					semWifi: falha === "perda_wifi",
					alertaDispositivo: diagnostico?.alertaDispositivo ?? false,
					transmitindo,
					pacotesEnviados: pacotes,
					linhasSerial
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Painel, {
					titulo: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1.5 text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, {
							className: "size-3.5",
							"aria-hidden": true
						}), " Enviar ao banco"]
					}),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mb-2 text-[11px] text-muted-foreground",
							children: [
								"Use o ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "deviceId e o token" }),
								" de",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/provisionamento",
									className: "text-primary underline-offset-4 hover:underline",
									children: "/provisionamento"
								}),
								". Os pacotes vão pelo endpoint público, iguais aos do hardware — mas com perfil",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "numero",
									children: PERFIL_SIMULADOR
								}),
								", então entram marcados como simulados e nunca se confundem com telemetria de campo."
							]
						}),
						sede ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mb-2 text-[11px] text-muted-foreground",
							children: [
								"Posição ancorada na sede de ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: sede.nome }),
								" — a máquina aparece no mapa operacional andando de verdade."
							]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mb-2 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[11px] text-risco-moderado",
							children: [
								"Nenhuma fazenda cadastrada: os pacotes vão sem posição e a avaliação sai degradada. Cadastre em",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/fazendas",
									className: "underline",
									children: "/fazendas"
								}),
								"."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "block text-[11px] text-muted-foreground",
									children: ["Device ID", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: deviceId,
										onChange: (e) => setDeviceId(e.target.value),
										placeholder: "SAM-001",
										className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "block text-[11px] text-muted-foreground",
									children: ["Token", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: token,
										onChange: (e) => setToken(e.target.value),
										type: "password",
										placeholder: "agr_…",
										className: "numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-end gap-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "block text-[11px] text-muted-foreground",
											children: ["Intervalo (s)", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "number",
												min: 3,
												value: intervaloS,
												onChange: (e) => setIntervaloS(Number(e.target.value) || 10),
												className: "numero mt-1 h-8 w-20 rounded-md border border-input bg-superficie px-2 text-xs"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
											tamanho: "sm",
											onClick: salvarCredencial,
											titulo: "Guardar neste navegador",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, {
												className: "size-3.5",
												"aria-hidden": true
											}), " Salvar"]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Botao, {
											tamanho: "sm",
											variante: enviando ? "perigo" : "primario",
											onClick: () => setEnviando((v) => !v),
											disabled: !deviceId.trim() || !token.trim(),
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, {
													className: "size-3.5",
													"aria-hidden": true
												}),
												" ",
												enviando ? "Parar" : "Enviar"
											]
										})
									]
								})
							]
						}),
						erroEnvio && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico",
							children: erroEnvio
						}),
						ultimaResposta?.["ok"] === true && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-2 rounded-md border border-linha bg-superficie p-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground",
									children: "Veredito do servidor"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-2 gap-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
											rotulo: "Score",
											valor: String(ultimaResposta["score"] ?? "—"),
											mono: true
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
											rotulo: "Faixa",
											valor: String(ultimaResposta["faixa"] ?? "—")
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
											rotulo: "Ambiental",
											valor: String(ultimaResposta["scoreAmbiental"] ?? "—"),
											mono: true
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Campo, {
											rotulo: "Mecânico",
											valor: String(ultimaResposta["scoreMecanico"] ?? "—"),
											mono: true
										})
									]
								}),
								typeof ultimaResposta["driverDominante"] === "string" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1.5 text-[11px]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-muted-foreground",
											children: "Driver dominante:"
										}),
										" ",
										ultimaResposta["driverDominante"]
									]
								}),
								typeof ultimaResposta["recomendacao"] === "string" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-[11px] text-muted-foreground",
									children: ultimaResposta["recomendacao"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-2 flex gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
										to: "/dispositivos",
										className: "selo selo-neutro",
										children: "Ver telemetria"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
										to: "/alertas",
										className: "selo selo-neutro",
										children: "Ver alertas"
									})]
								})
							]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Painel, {
					titulo: "Roteiro de demonstração",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
						className: "space-y-2",
						children: ROTEIRO.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: "text-[11px]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-medium text-foreground",
									children: [
										i + 1,
										". ",
										r.titulo,
										"."
									]
								}),
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-muted-foreground",
									children: r.texto
								})
							]
						}, i))
					})
				})
			]
		})]
	})] });
}
//#endregion
export { Campo3D as component };
