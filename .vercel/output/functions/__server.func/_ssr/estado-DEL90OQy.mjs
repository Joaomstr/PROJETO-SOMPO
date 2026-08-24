import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { t as supabase } from "./client-BH36c4Ch.mjs";
import { v as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { c as createServerFn } from "./createServerFn-CIHAFgYl.mjs";
import { t as requireSupabaseAuth } from "./auth-middleware-R-ECZzQl.mjs";
import { r as createSsrRpc, s as lerPoliticas } from "./admin.functions-DRygc-UJ.mjs";
import { n as toast } from "../_libs/sonner.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/estado-DEL90OQy.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/**
* Integração com APIs abertas (sem chave) + cache por célula geográfica e janela temporal.
*
* Regras do projeto:
*  - nunca consultar API pesada por posição bruta recebida: agregamos por célula;
*  - indisponibilidade externa gera degradação explícita, nunca valor "favorável" silencioso;
*  - sempre registrar fonte, horário da coleta, idade do dado e status do cache.
*/
var CELULA_GRAU = .05;
var TTL_CLIMA_MS = 900 * 1e3;
function celulaDe(lat, lon) {
	const a = Math.round(lat / CELULA_GRAU) * CELULA_GRAU;
	const b = Math.round(lon / CELULA_GRAU) * CELULA_GRAU;
	return `${a.toFixed(3)},${b.toFixed(3)}`;
}
var cache = /* @__PURE__ */ new Map();
function ler(chave, ttl) {
	const e = cache.get(chave);
	if (!e) return null;
	const idadeMs = Date.now() - e.em;
	return {
		valor: e.valor,
		idadeMs,
		status: idadeMs > ttl ? "expirado" : "hit"
	};
}
/**
* Núcleo puro da consulta de clima — exportado para reuso direto de
* servidor-para-servidor (sem overhead de RPC de createServerFn), usado pela
* ingestão real de telemetria em src/routes/api/public/telemetria.ts.
*/
async function buscarClima(lat, lon) {
	const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation,soil_moisture_0_to_1cm,wind_speed_10m,temperature_2m&past_days=1&forecast_days=1&timezone=UTC`;
	const ctrl = new AbortController();
	const t = setTimeout(() => ctrl.abort(), 7e3);
	try {
		const r = await fetch(url, { signal: ctrl.signal });
		if (!r.ok) throw new Error(`Open-Meteo respondeu ${r.status}`);
		const j = await r.json();
		const agora = Date.now();
		let idx = j.hourly.time.findIndex((t2) => (/* @__PURE__ */ new Date(t2 + "Z")).getTime() > agora);
		idx = idx <= 0 ? j.hourly.time.length - 1 : idx - 1;
		const soma24 = j.hourly.precipitation.slice(Math.max(0, idx - 23), idx + 1).reduce((a, b) => a + (b ?? 0), 0);
		return {
			precipitacao1hMm: Number(j.hourly.precipitation[idx] ?? 0),
			precipitacao24hMm: Number(soma24.toFixed(1)),
			umidadeSoloPct: Number(((j.hourly.soil_moisture_0_to_1cm[idx] ?? .25) * 100).toFixed(1)),
			ventoKmh: Number(j.hourly.wind_speed_10m[idx] ?? 0),
			temperaturaC: Number(j.hourly.temperature_2m[idx] ?? 0),
			fonte: "Open-Meteo (aberta, sem chave)",
			coletadoEm: (/* @__PURE__ */ new Date()).toISOString()
		};
	} finally {
		clearTimeout(t);
	}
}
/** Mesma lógica de cache/degradação usada pelo serverFn público, reutilizável no servidor. */
async function climaComCache(lat, lon) {
	const celula = celulaDe(lat, lon);
	const chave = `clima:${celula}`;
	const cached = ler(chave, TTL_CLIMA_MS);
	if (cached && cached.status === "hit") return {
		...cached.valor,
		cache: "hit",
		idadeSegundos: Math.round(cached.idadeMs / 1e3),
		celula,
		degradado: false
	};
	try {
		const valor = await buscarClima(lat, lon);
		cache.set(chave, {
			valor,
			em: Date.now()
		});
		return {
			...valor,
			cache: "miss",
			idadeSegundos: 0,
			celula,
			degradado: false
		};
	} catch (e) {
		if (cached) return {
			...cached.valor,
			cache: "expirado",
			idadeSegundos: Math.round(cached.idadeMs / 1e3),
			celula,
			degradado: true
		};
		throw new Error(`Serviço de clima indisponível para a célula ${celula}: ${e instanceof Error ? e.message : "erro desconhecido"}`);
	}
}
var obterClima = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(createSsrRpc("f2997941d02567df8c78d705fd435ea18bfbdec0b5b5b0618a1bb2cd05514b73"));
var obterCorposDeAgua = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(createSsrRpc("ed4efe30e7775293be192aaf76139abd53b287c666ae12697c59a12d80c37edb"));
var obterRegiao = createServerFn({ method: "GET" }).inputValidator((d) => d).handler(createSsrRpc("3aad2a382772d0a7ab268c08b61d3671930334db420905633680b39b0c3462e0"));
/** Versões carimbadas em cada avaliação/ação — rastreabilidade de modelo. */
var VERSAO_MODELO = "risco-agro-mvp-0.5.0-ambiental-mecanico-real";
var VERSAO_LOGICA_IA = "ia-operacional-0.3.0";
/** Políticas de fábrica — valem até o superadmin salvar as dele em /configuracoes. */
var POLITICAS_PADRAO = {
	limiarModerado: 35,
	limiarAlto: 60,
	limiarCritico: 80,
	distanciaAguaCriticaM: 60,
	precipitacaoAlertaMm: 12,
	impactoAlertaG: 3.5,
	minutosOffline: 15,
	agruparAlertas: true,
	silenciarDegradado: false
};
var DEFINICOES = {
	distanciaAguaM: {
		rotulo: "Distância ao corpo d'água",
		unidade: "m",
		peso: 30,
		norm: (v) => clamp(1 - v / 300, 0, 1) ** 1.4,
		explicaAlto: "Equipamento operando muito próximo de corpo d'água ou área alagável.",
		explicaBaixo: "Distância segura de corpos d'água mapeados."
	},
	precipitacao24hMm: {
		rotulo: "Chuva acumulada 24 h",
		unidade: "mm",
		peso: 16,
		norm: (v) => clamp(v / 60, 0, 1),
		explicaAlto: "Chuva acumulada elevada aumenta encharcamento e risco de atolamento.",
		explicaBaixo: "Acumulado de chuva sem impacto relevante no solo."
	},
	precipitacao1hMm: {
		rotulo: "Chuva na última hora",
		unidade: "mm",
		peso: 10,
		norm: (v) => clamp(v / 15, 0, 1),
		explicaAlto: "Chuva intensa em curso reduz aderência e visibilidade.",
		explicaBaixo: "Sem chuva significativa na última hora."
	},
	umidadeSoloPct: {
		rotulo: "Umidade do solo",
		unidade: "%",
		peso: 14,
		norm: (v) => clamp((v - 25) / 45, 0, 1),
		explicaAlto: "Solo saturado eleva chance de atolamento e tombamento lateral.",
		explicaBaixo: "Solo com capacidade de suporte adequada."
	},
	declividadePct: {
		rotulo: "Declividade do talhão",
		unidade: "%",
		peso: 12,
		norm: (v) => clamp(v / 25, 0, 1),
		explicaAlto: "Terreno inclinado combinado a solo úmido eleva risco de capotamento.",
		explicaBaixo: "Terreno praticamente plano."
	},
	picoImpactoG: {
		rotulo: "Pico de impacto (IMU)",
		unidade: "g",
		peso: 12,
		norm: (v) => clamp((v - 1.2) / 5, 0, 1),
		explicaAlto: "Aceleração anômala registrada pelo acelerômetro no ciclo.",
		explicaBaixo: "Sem impacto anômalo registrado."
	},
	velocidadeKmh: {
		rotulo: "Velocidade",
		unidade: "km/h",
		peso: 8,
		norm: (v) => clamp((v - 8) / 25, 0, 1),
		explicaAlto: "Velocidade acima da faixa segura para as condições atuais.",
		explicaBaixo: "Velocidade compatível com a operação."
	},
	ventoKmh: {
		rotulo: "Vento",
		unidade: "km/h",
		peso: 5,
		norm: (v) => clamp((v - 20) / 40, 0, 1),
		explicaAlto: "Rajadas elevadas afetam estabilidade e pulverização.",
		explicaBaixo: "Vento dentro do normal."
	},
	horasOperacaoContinua: {
		rotulo: "Horas contínuas de operação",
		unidade: "h",
		peso: 7,
		norm: (v) => clamp((v - 5) / 7, 0, 1),
		explicaAlto: "Jornada longa aumenta probabilidade de erro humano.",
		explicaBaixo: "Jornada dentro do previsto."
	}
};
var NOMES_FEATURES = Object.keys(DEFINICOES);
/**
* Faixas de referência de trator agrícola de médio porte. Temperatura de
* trabalho normal fica entre 80 °C e 95 °C; acima de 105 °C há risco real de
* empenamento do cabeçote. Pressão de óleo em marcha de trabalho fica entre
* ~2,5 e ~7 bar — o perigo mora nas duas pontas (queda = falta de lubrificação,
* pico = entupimento/válvula travada).
*
* ATENÇÃO À ESCALA: aqui `peso` NÃO é "quantos pontos essa feature soma".
* É a severidade de 0 a 100 que a condição justifica **sozinha**, no pior caso —
* porque o eixo embarcado agrega por noisy-or (ver `calcularScoreMecanico`), não
* por média. Um motor a 120 °C é crítico mesmo com todo o resto perfeito.
*/
var DEFINICOES_MECANICAS = {
	inclinacaoGraus: {
		rotulo: "Inclinação do chassi",
		unidade: "°",
		peso: 95,
		norm: (v) => clamp((Math.abs(v) - 8) / 17, 0, 1) ** .85,
		explicaAlto: "Chassi inclinado além da faixa estável para trator de pneus — risco de tombamento lateral.",
		explicaBaixo: "Chassi dentro da faixa de inclinação estável."
	},
	temperaturaMotorC: {
		rotulo: "Temperatura do motor",
		unidade: "°C",
		peso: 90,
		norm: (v) => clamp((v - 88) / 32, 0, 1) ** .9,
		explicaAlto: "Motor acima da faixa de trabalho: risco de superaquecimento e dano ao cabeçote.",
		explicaBaixo: "Temperatura do motor dentro da faixa de trabalho."
	},
	pressaoOleoBar: {
		rotulo: "Pressão do óleo",
		unidade: "bar",
		peso: 90,
		norm: (v) => clamp(Math.max((2.5 - v) / 2.5, (v - 7.5) / 2.5), 0, 1),
		explicaAlto: "Pressão do óleo fora da faixa segura — lubrificação comprometida ou circuito restrito.",
		explicaBaixo: "Circuito de óleo dentro da faixa de operação."
	},
	vibracaoG: {
		rotulo: "Vibração do chassi",
		unidade: "g",
		peso: 55,
		norm: (v) => clamp((v - .35) / 1.45, 0, 1),
		explicaAlto: "Vibração horizontal anômala: terreno agressivo, desbalanceamento ou folga mecânica.",
		explicaBaixo: "Vibração dentro do esperado para operação de campo."
	},
	rpmMotor: {
		rotulo: "Rotação do motor (CAN)",
		unidade: "rpm",
		peso: 35,
		norm: (v) => clamp((v - 2100) / 700, 0, 1),
		explicaAlto: "Rotação sustentada acima da faixa econômica: desgaste acelerado e consumo elevado.",
		explicaBaixo: "Rotação dentro da faixa de trabalho."
	},
	cargaMotorPct: {
		rotulo: "Carga do motor (CAN)",
		unidade: "%",
		peso: 30,
		norm: (v) => clamp((v - 80) / 20, 0, 1),
		explicaAlto: "Motor próximo do limite de carga por período prolongado.",
		explicaBaixo: "Carga do motor dentro do regime normal."
	},
	temperaturaAmbienteC: {
		rotulo: "Temperatura ambiente",
		unidade: "°C",
		peso: 25,
		norm: (v) => clamp((v - 33) / 15, 0, 1),
		explicaAlto: "Calor ambiente elevado reduz a troca térmica do motor e a resistência do condutor.",
		explicaBaixo: "Temperatura ambiente sem impacto relevante."
	},
	umidadeArPct: {
		rotulo: "Umidade do ar",
		unidade: "%",
		peso: 20,
		norm: (v) => clamp((v - 78) / 22, 0, 1),
		explicaAlto: "Ar saturado dificulta a dissipação de calor e indica condição de chuva iminente.",
		explicaBaixo: "Umidade do ar dentro do normal."
	}
};
var NOMES_FEATURES_MECANICAS = Object.keys(DEFINICOES_MECANICAS);
/**
* Valores neutros (normalização 0) para sensores que o dispositivo não reporta.
* Nunca usar zero: 0 bar de pressão é uma emergência real, não "sem dado".
*/
var MECANICAS_NEUTRAS = {
	temperaturaMotorC: 80,
	pressaoOleoBar: 4.5,
	inclinacaoGraus: 0,
	vibracaoG: .2,
	rpmMotor: 1600,
	cargaMotorPct: 50,
	temperaturaAmbienteC: 26,
	umidadeArPct: 55
};
function clamp(v, a, b) {
	return Math.min(b, Math.max(a, v));
}
/** Interação: água próxima + solo saturado é pior que a soma das partes. */
function interacao(f) {
	const agua = DEFINICOES.distanciaAguaM.norm(f.distanciaAguaM);
	const solo = DEFINICOES.umidadeSoloPct.norm(f.umidadeSoloPct);
	const decl = DEFINICOES.declividadePct.norm(f.declividadePct);
	return 18 * agua * solo + 10 * decl * solo;
}
function faixaDe(score, p) {
	if (score >= p.limiarCritico) return "critico";
	if (score >= p.limiarAlto) return "alto";
	if (score >= p.limiarModerado) return "moderado";
	return "baixo";
}
function calcularDrivers(f) {
	return NOMES_FEATURES.map((nome) => {
		const d = DEFINICOES[nome];
		const n = d.norm(f[nome]);
		const contribuicao = Number((n * d.peso).toFixed(2));
		return {
			feature: nome,
			rotulo: d.rotulo,
			valor: f[nome],
			unidade: d.unidade,
			contribuicao,
			direcao: n > .15 ? "agrava" : "protege",
			explicacao: n > .15 ? d.explicaAlto : d.explicaBaixo
		};
	}).sort((a, b) => b.contribuicao - a.contribuicao);
}
function calcularDriversMecanicos(m) {
	return NOMES_FEATURES_MECANICAS.map((nome) => {
		const d = DEFINICOES_MECANICAS[nome];
		const n = d.norm(m[nome]);
		return {
			feature: nome,
			rotulo: d.rotulo,
			valor: m[nome],
			unidade: d.unidade,
			contribuicao: Number((n * d.peso).toFixed(2)),
			direcao: n > .15 ? "agrava" : "protege",
			explicacao: n > .15 ? d.explicaAlto : d.explicaBaixo
		};
	}).sort((a, b) => b.contribuicao - a.contribuicao);
}
function calcularScore(f) {
	const total = NOMES_FEATURES.reduce((acc, n) => acc + DEFINICOES[n].norm(f[n]) * DEFINICOES[n].peso, 0) + interacao(f);
	const max = NOMES_FEATURES.reduce((a, n) => a + DEFINICOES[n].peso, 0) + 28;
	return Number(clamp(total / max * 128, 0, 100).toFixed(1));
}
/**
* Interações do bloco embarcado — combinações que valem mais que as partes:
*  - motor quente COM óleo baixo é fusão iminente, não dois avisos separados;
*  - inclinação COM vibração é o roteiro clássico do tombamento em terreno ruim;
*  - vibração alta em motor quente indica folga mecânica sob esforço térmico.
*
* Cada item devolve uma severidade isolada de 0 a 100, na mesma escala das
* features — é assim que entram no mesmo produto de `calcularScoreMecanico`.
*/
function interacoesMecanicas(m) {
	const quente = DEFINICOES_MECANICAS.temperaturaMotorC.norm(m.temperaturaMotorC);
	const oleo = clamp((2.5 - m.pressaoOleoBar) / 2.5, 0, 1);
	const vibra = DEFINICOES_MECANICAS.vibracaoG.norm(m.vibracaoG);
	const incl = DEFINICOES_MECANICAS.inclinacaoGraus.norm(m.inclinacaoGraus);
	return [
		95 * quente * oleo,
		60 * incl * vibra,
		40 * quente * vibra
	];
}
/**
* Agregação do eixo embarcado por "noisy-or", NÃO por média ponderada.
*
* A diferença importa e é o ponto central da calibração: numa média, um motor a
* 120 °C fica diluído por sete sensores saudáveis e o score sai "baixo" — o que
* seria uma falha grave de produto. Aqui cada condição carrega a severidade que
* justifica sozinha (o `peso` de DEFINICOES_MECANICAS, de 0 a 100), e o conjunto
* se combina como probabilidades independentes de perda: nenhum sensor saudável
* "compensa" um sensor em estado crítico, e vários sinais médios escalam juntos.
*/
function calcularScoreMecanico(m) {
	const sobrevivencia = [...NOMES_FEATURES_MECANICAS.map((n) => DEFINICOES_MECANICAS[n].norm(m[n]) * DEFINICOES_MECANICAS[n].peso), ...interacoesMecanicas(m)].reduce((acc, s) => acc * (1 - clamp(s, 0, 100) / 100), 1);
	return Number((100 * (1 - sobrevivencia)).toFixed(1));
}
/**
* Combina os dois eixos como probabilidades independentes de perda (noisy-or):
* o resultado nunca é menor que o maior dos dois, e dois riscos médios somam
* para um risco alto. Com `mecanico = 0`, devolve exatamente o score ambiental —
* é o que mantém a frota simulada com o mesmo comportamento de antes.
*/
function combinarScores(ambiental, mecanico) {
	const a = clamp(ambiental, 0, 100) / 100;
	const m = clamp(mecanico, 0, 100) / 100;
	return Number((100 * (1 - (1 - a) * (1 - m))).toFixed(1));
}
function ehMecanica(nome) {
	return nome in DEFINICOES_MECANICAS;
}
/**
* Recomendação quando o driver dominante é mecânico. Ação de campo é diferente
* da ambiental: aqui não adianta "recuar da margem" — o que salva o equipamento
* é desligar o motor antes da fusão.
*/
function recomendacaoMecanica(m, faixa, principal, nomeEquip) {
	const oleoBaixo = m.pressaoOleoBar < 2.5;
	const superaquecendo = m.temperaturaMotorC > 100;
	if (principal.feature === "inclinacaoGraus" && (faixa === "critico" || faixa === "alto")) return {
		acao: faixa === "critico" ? "Parar sem manobrar e descer para terreno plano" : "Reduzir velocidade e sair da linha de maior declive",
		detalheOperacional: `Inclinação de ${Math.abs(m.inclinacaoGraus).toFixed(0)}° com vibração de ${m.vibracaoG.toFixed(2)} g. Reduzir a velocidade progressivamente, sem esterçar bruscamente e sem frear na descida; sair pelo sentido de menor declive e evitar trabalhar em curva de nível com implemento elevado.`,
		narrativaCondutor: faixa === "critico" ? "ATENÇÃO: a máquina está muito inclinada. Reduza devagar, NÃO vire o volante de uma vez e desça para o plano." : "Terreno inclinado. Diminua a velocidade, mantenha o implemento baixo e evite curvas fechadas.",
		narrativaExecutiva: `${nomeEquip} em risco de tombamento por inclinação de ${Math.abs(m.inclinacaoGraus).toFixed(0)}°. Evento de maior severidade da carteira agrícola: perda total do equipamento e risco à vida do condutor.`,
		prazo: "imediato"
	};
	if (faixa === "critico") return {
		acao: oleoBaixo ? "Desligar o motor imediatamente" : "Parar e deixar o motor esfriar",
		detalheOperacional: oleoBaixo ? `Pressão de óleo em ${m.pressaoOleoBar.toFixed(1)} bar com motor a ${m.temperaturaMotorC.toFixed(0)} °C. Desligar agora e não dar partida antes de verificar nível de óleo, bomba e filtro. Rodar assim funde o motor.` : `Motor a ${m.temperaturaMotorC.toFixed(0)} °C. Parar em local seguro, manter em marcha lenta por 1 min e desligar. Checar radiador, correia e nível de arrefecimento antes de retomar.`,
		narrativaCondutor: oleoBaixo ? "PARE E DESLIGUE O MOTOR AGORA. A pressão do óleo caiu. Não tente seguir até a sede." : "PARE. O motor está superaquecendo. Deixe esfriar antes de continuar.",
		narrativaExecutiva: `${nomeEquip} em risco crítico de falha mecânica por ${principal.rotulo.toLowerCase()} (${principal.valor} ${principal.unidade}). Parada imediata evita perda de motor — sinistro de alto valor e alta previsibilidade.`,
		prazo: "imediato"
	};
	if (faixa === "alto") return {
		acao: superaquecendo ? "Reduzir carga e monitorar temperatura" : "Reduzir ritmo e agendar inspeção",
		detalheOperacional: `Driver dominante: ${principal.rotulo} (${principal.valor} ${principal.unidade}). Aliviar a carga de trabalho, evitar rotação alta sustentada e agendar inspeção mecânica ainda neste turno.`,
		narrativaCondutor: "Pegue mais leve com a máquina e fique de olho no painel. Avise a manutenção ao terminar a faixa.",
		narrativaExecutiva: `${nomeEquip} com risco mecânico alto sustentado por ${principal.rotulo.toLowerCase()}. Manutenção preventiva agora custa uma fração do reparo corretivo.`,
		prazo: "1h"
	};
	if (faixa === "moderado") return {
		acao: "Monitorar indicadores do motor",
		detalheOperacional: `Operação pode continuar. Reavaliar se a temperatura do motor passar de 100 °C ou a pressão de óleo sair da faixa de 2,5 a 7,5 bar.`,
		narrativaCondutor: "Pode continuar, com atenção. Se o motor esquentar mais, pare e avise.",
		narrativaExecutiva: `${nomeEquip} em atenção por indicadores mecânicos. Sem ação imediata; monitoramento ativo mantido.`,
		prazo: "turno"
	};
	return {
		acao: "Manter operação normal",
		detalheOperacional: "Indicadores mecânicos dentro da faixa de trabalho. Monitoramento automático mantido a cada pacote recebido.",
		narrativaCondutor: "Tudo certo com a máquina. Pode seguir normalmente.",
		narrativaExecutiva: `${nomeEquip} sem exposição mecânica relevante no período.`,
		prazo: "planejado"
	};
}
function gerarRecomendacao(f, faixa, drivers, nomeEquip, mecanicas) {
	const principal = drivers[0];
	if (mecanicas && ehMecanica(principal.feature)) return recomendacaoMecanica(mecanicas, faixa, principal, nomeEquip);
	const perto = f.distanciaAguaM < 80;
	const encharcado = f.umidadeSoloPct > 55 || f.precipitacao24hMm > 25;
	if (faixa === "critico") return {
		acao: perto ? "Afastar-se imediatamente da margem" : "Interromper a operação em segurança",
		detalheOperacional: perto ? `Recuar no mínimo 100 m do corpo d'água mais próximo (${Math.round(f.distanciaAguaM)} m atualmente) e retomar apenas em piso firme.` : `Parar a operação, acionar o gestor e aguardar reavaliação. Driver dominante: ${principal.rotulo}.`,
		narrativaCondutor: perto ? "PARE. Você está muito perto da água com solo encharcado. Recue para o terreno firme agora." : "PARE em local seguro e avise o gestor. Condição de risco crítico.",
		narrativaExecutiva: `${nomeEquip} em risco crítico por ${principal.rotulo.toLowerCase()}. Exposição imediata de perda parcial ou total; ação de contenção recomendada no ato.`,
		prazo: "imediato"
	};
	if (faixa === "alto") return {
		acao: encharcado ? "Reduzir velocidade e evitar áreas de várzea" : "Reduzir velocidade e reavaliar rota",
		detalheOperacional: `Manter velocidade abaixo de 8 km/h, evitar manobras em curva junto à margem e replanejar o talhão. Driver dominante: ${principal.rotulo} (${principal.valor} ${principal.unidade}).`,
		narrativaCondutor: "Reduza a velocidade e não se aproxime da área alagada. Prefira o carreador mais alto.",
		narrativaExecutiva: `${nomeEquip} com risco alto sustentado por ${principal.rotulo.toLowerCase()}. Recomenda-se replanejamento do talhão no turno.`,
		prazo: "1h"
	};
	if (faixa === "moderado") return {
		acao: "Monitorar e evitar aproximação de margens",
		detalheOperacional: `Operação pode continuar com atenção. Reavaliar caso a chuva acumulada ultrapasse 25 mm ou a distância de água caia abaixo de 80 m.`,
		narrativaCondutor: "Pode continuar, com atenção. Mantenha distância das margens e do terreno mole.",
		narrativaExecutiva: `${nomeEquip} em atenção. Sem ação imediata; monitoramento ativo mantido.`,
		prazo: "turno"
	};
	return {
		acao: "Manter operação normal",
		detalheOperacional: "Nenhum driver relevante acima do limiar. Continuar monitoramento automático a cada ciclo.",
		narrativaCondutor: "Tudo certo. Pode seguir a operação normalmente.",
		narrativaExecutiva: `${nomeEquip} sem exposição relevante no período.`,
		prazo: "planejado"
	};
}
function avaliar(args) {
	const { features, featuresMecanicas: mec, politicas } = args;
	const scoreAmbiental = calcularScore(features);
	const scoreMecanico = mec ? calcularScoreMecanico(mec) : 0;
	const score = mec ? combinarScores(scoreAmbiental, scoreMecanico) : scoreAmbiental;
	const faixa = faixaDe(score, politicas);
	const drivers = mec ? [...calcularDrivers(features), ...calcularDriversMecanicos(mec)].sort((a, b) => b.contribuicao - a.contribuicao) : calcularDrivers(features);
	const penalidadeFonte = args.fontes.reduce((a, f) => a + (f.cache === "expirado" ? .12 : f.cache === "indisponivel" ? .25 : 0), 0);
	const confianca = Number(clamp(.92 - penalidadeFonte - (args.degradado ? .15 : 0), .25, .95).toFixed(2));
	return {
		id: `av-${args.equipamentoId}-${(args.timestamp ?? (/* @__PURE__ */ new Date()).toISOString()).replace(/\D/g, "").slice(0, 17)}`,
		equipamentoId: args.equipamentoId,
		timestamp: args.timestamp ?? (/* @__PURE__ */ new Date()).toISOString(),
		score,
		faixa,
		confianca,
		drivers,
		features,
		fontes: args.fontes,
		...mec ? {
			featuresMecanicas: mec,
			scoreAmbiental,
			scoreMecanico
		} : {},
		...args.scoreDispositivo !== void 0 ? { scoreDispositivo: args.scoreDispositivo } : {},
		versaoModelo: VERSAO_MODELO,
		dadosSinteticos: true,
		origem: args.origem,
		degradado: args.degradado,
		...args.motivoDegradacao ? { motivoDegradacao: args.motivoDegradacao } : {},
		recomendacao: gerarRecomendacao(features, faixa, drivers, args.nomeEquipamento, mec)
	};
}
function distanciaMetros(a, b) {
	const R = 6371e3;
	const dLat = (b[0] - a[0]) * Math.PI / 180;
	const dLon = (b[1] - a[1]) * Math.PI / 180;
	const la1 = a[0] * Math.PI / 180;
	const la2 = b[0] * Math.PI / 180;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(h));
}
function distanciaSegmento(p, a, b) {
	const kx = 111320 * Math.cos(p[0] * Math.PI / 180);
	const ky = 110540;
	const px = p[1] * kx, py = p[0] * ky;
	const ax = a[1] * kx, ay = a[0] * ky;
	const bx = b[1] * kx, by = b[0] * ky;
	const dx = bx - ax, dy = by - ay;
	const l2 = dx * dx + dy * dy;
	const t = l2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
	return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
/** Distância (m) do ponto ao polígono; 0 se dentro. */
function distanciaPoligono(p, poly) {
	let dentro = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [yi, xi] = poly[i];
		const [yj, xj] = poly[j];
		if (yi > p[0] !== yj > p[0] && p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi) dentro = !dentro;
	}
	if (dentro) return 0;
	let d = Infinity;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, distanciaSegmento(p, poly[j], poly[i]));
	return d;
}
/**
* Motor de IA operacional (AI-FIRST).
*
* Camada determinística e auditável: prioriza equipamentos, detecta deterioração
* antes do limiar crítico, agrupa incidentes correlatos, sinaliza prováveis falsos
* positivos e produz narrativas em três níveis (executiva, operacional, condutor).
*
* Toda decisão registra timestamp, insumos, versão da lógica, confiança,
* justificativa e o estado de aceitação pelo usuário.
*/
var seq = 0;
var id = (p) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;
function tendenciaDe(hist) {
	if (hist.length < 4) return "estavel";
	const ult = hist.slice(-4).map((h) => h.score);
	const delta = ult[ult.length - 1] - ult[0];
	if (delta > 6) return "piorando";
	if (delta < -6) return "melhorando";
	return "estavel";
}
/** Priorização dinâmica: score + tendência + severidade de alerta + valor segurado. */
function priorizar(estados, equipamentos, alertas) {
	return estados.map((e) => {
		const eq = equipamentos.find((x) => x.id === e.equipamentoId);
		const abertos = alertas.filter((a) => a.equipamentoId === e.equipamentoId && a.estado === "novo");
		const bonusAlerta = abertos.reduce((a, x) => a + (x.severidade === "critico" ? 12 : x.severidade === "alto" ? 7 : 2), 0);
		const bonusTendencia = e.tendencia === "piorando" ? 10 : e.tendencia === "melhorando" ? -5 : 0;
		const bonusValor = Math.min(6, eq.valorSeguradoBRL / 1e5);
		const penalidadeOffline = e.online ? 0 : 4;
		const prioridade = Number((e.avaliacao.score + bonusAlerta + bonusTendencia + bonusValor + penalidadeOffline).toFixed(1));
		const motivos = [`score ${e.avaliacao.score}`];
		if (e.tendencia === "piorando") motivos.push("tendência de piora nos últimos ciclos");
		if (abertos.length) motivos.push(`${abertos.length} alerta(s) não reconhecido(s)`);
		if (!e.online) motivos.push("dispositivo sem contato");
		if (e.avaliacao.degradado) motivos.push("avaliação com dado degradado");
		return {
			equipamentoId: e.equipamentoId,
			prioridade,
			motivo: motivos.join(" · "),
			tendencia: e.tendencia,
			confianca: e.avaliacao.confianca,
			degradado: e.avaliacao.degradado
		};
	}).sort((a, b) => b.prioridade - a.prioridade);
}
/** Detecta deterioração antes do limiar crítico (US-I2). */
function detectarDeterioracao(estados, equipamentos, p) {
	const saida = [];
	for (const e of estados) {
		if (e.tendencia !== "piorando" || e.avaliacao.score >= p.limiarCritico) continue;
		const eq = equipamentos.find((x) => x.id === e.equipamentoId);
		const hist = e.historicoScore.slice(-4);
		const delta = Number((hist[hist.length - 1].score - hist[0].score).toFixed(1));
		saida.push({
			id: id("ia"),
			criadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			equipamentoId: e.equipamentoId,
			tipo: "deterioracao",
			titulo: `${eq.nome} piorando (+${delta} pontos em ${hist.length} ciclos)`,
			justificativa: `A trajetória de score subiu de ${hist[0].score} para ${hist[hist.length - 1].score} sem cruzar o limiar crítico (${p.limiarCritico}). Driver dominante atual: ${e.avaliacao.drivers[0].rotulo} (${e.avaliacao.drivers[0].valor} ${e.avaliacao.drivers[0].unidade}).`,
			insumos: [
				`histórico de score: ${hist.map((h) => h.score).join(" → ")}`,
				`features: ${e.avaliacao.drivers.slice(0, 3).map((d) => `${d.rotulo}=${d.valor}${d.unidade}`).join("; ")}`,
				`origem dos dados: ${e.avaliacao.origem}`
			],
			confianca: Number((e.avaliacao.confianca * .9).toFixed(2)),
			versaoLogica: VERSAO_LOGICA_IA,
			acaoSugerida: `Antecipar contato com o condutor ${eq.condutor} e redirecionar a frente de trabalho antes do limiar crítico.`,
			estado: "pendente",
			degradado: e.avaliacao.degradado
		});
	}
	return saida;
}
/** Agrupa alertas correlatos por fazenda + driver dominante (US-C4). */
function agruparAlertas(alertas, estados) {
	const abertos = alertas.filter((a) => a.estado === "novo");
	const grupos = /* @__PURE__ */ new Map();
	for (const a of abertos) {
		const driver = estados.find((e) => e.equipamentoId === a.equipamentoId)?.avaliacao.drivers[0]?.rotulo ?? "indeterminado";
		const chave = `${a.fazendaId}::${driver}`;
		grupos.set(chave, [...grupos.get(chave) ?? [], a]);
	}
	const saida = [];
	for (const [chave, lista] of grupos) {
		if (lista.length < 3) continue;
		const [, driver] = chave.split("::");
		saida.push({
			id: id("ia"),
			criadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			tipo: "agrupamento",
			titulo: `${lista.length} alertas correlatos: ${driver}`,
			justificativa: `Os alertas compartilham a mesma fazenda e o mesmo driver dominante, indicando causa ambiental comum e não falhas isoladas.`,
			insumos: lista.map((a) => `${a.id} · ${a.titulo}`),
			confianca: .78,
			versaoLogica: VERSAO_LOGICA_IA,
			acaoSugerida: "Tratar como um único incidente de fazenda e emitir uma orientação coletiva, reduzindo fadiga de notificação.",
			estado: "pendente",
			degradado: lista.some((a) => a.degradado)
		});
	}
	return saida;
}
/** Sinaliza prováveis falsos positivos e baixa confiabilidade (US-I5). */
function sinalizarBaixaConfianca(estados, equipamentos) {
	return estados.filter((e) => e.avaliacao.degradado || e.avaliacao.confianca < .6 || e.telemetria.posicaoFallback).filter((e) => e.avaliacao.score >= 55).map((e) => {
		const eq = equipamentos.find((x) => x.id === e.equipamentoId);
		const motivos = [
			e.telemetria.posicaoFallback ? "posição em fallback (última válida reutilizada)" : null,
			e.avaliacao.degradado ? `dado ambiental degradado: ${e.avaliacao.motivoDegradacao ?? "fonte indisponível"}` : null,
			e.avaliacao.confianca < .6 ? `confiança do modelo em ${(e.avaliacao.confianca * 100).toFixed(0)}%` : null
		].filter(Boolean);
		return {
			id: id("ia"),
			criadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			equipamentoId: e.equipamentoId,
			tipo: "falso_positivo",
			titulo: `Confiabilidade reduzida em ${eq.nome}`,
			justificativa: `O score ${e.avaliacao.score} pode estar superestimado. Motivos: ${motivos.join("; ")}. A IA não afirma ausência de risco — apenas sinaliza que a evidência é insuficiente para conclusão firme.`,
			insumos: motivos,
			confianca: .55,
			versaoLogica: VERSAO_LOGICA_IA,
			acaoSugerida: "Confirmar a posição com o condutor antes de escalar o alerta; considerar diagnóstico do dispositivo.",
			estado: "pendente",
			degradado: true
		};
	});
}
/** Sumarização automática do que merece atenção agora (US-I1 / US-I3). */
function resumirOperacao(estados, equipamentos, alertas, p) {
	const criticos = estados.filter((e) => e.avaliacao.faixa === "critico");
	const altos = estados.filter((e) => e.avaliacao.faixa === "alto");
	const offline = estados.filter((e) => !e.online);
	const piorando = estados.filter((e) => e.tendencia === "piorando");
	const degradados = estados.filter((e) => e.avaliacao.degradado);
	const naoReconhecidos = alertas.filter((a) => a.estado === "novo");
	const nome = (eid) => equipamentos.find((x) => x.id === eid)?.nome ?? eid;
	const media = estados.length ? Number((estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1)) : 0;
	return {
		em: (/* @__PURE__ */ new Date()).toISOString(),
		titulo: criticos.length > 0 ? `${criticos.length} equipamento(s) exigem ação imediata` : altos.length > 0 ? `${altos.length} equipamento(s) em risco alto` : "Operação sem exposição crítica no momento",
		executivo: `Score médio da frota em ${media}. ` + (criticos.length ? `Exposição imediata concentrada em ${criticos.slice(0, 3).map((e) => nome(e.equipamentoId)).join(", ")}, majoritariamente por proximidade de corpos d'água com solo saturado. ` : "Nenhuma exposição crítica ativa. ") + `${naoReconhecidos.length} alerta(s) aguardando reconhecimento e ${offline.length} dispositivo(s) sem contato. Avaliação produzida por modelo treinado com dados sintéticos — não constitui estimativa atuarial.`,
		operacional: (criticos.length ? `Priorize ${nome(criticos[0].equipamentoId)}: ${criticos[0].avaliacao.recomendacao.acao.toLowerCase()}. ` : "") + (piorando.length ? `${piorando.length} equipamento(s) em deterioração antes do limiar crítico (${p.limiarCritico}): ${piorando.slice(0, 3).map((e) => nome(e.equipamentoId)).join(", ")}. ` : "Nenhuma tendência de piora relevante. ") + (offline.length ? `Verificar conectividade de ${offline.slice(0, 3).map((e) => nome(e.equipamentoId)).join(", ")}.` : ""),
		tecnico: `Limiar moderado/alto/crítico = ${p.limiarModerado}/${p.limiarAlto}/${p.limiarCritico}. ${degradados.length} avaliação(ões) com fonte ambiental degradada ou cache expirado. Drivers dominantes agregados: ${contarDrivers(estados).slice(0, 3).map(([d, n]) => `${d} (${n})`).join(", ") || "n/d"}.`,
		destaques: [
			...criticos.slice(0, 4).map((e) => `CRÍTICO · ${nome(e.equipamentoId)} · ${e.avaliacao.drivers[0].rotulo}`),
			...piorando.slice(0, 3).map((e) => `PIORANDO · ${nome(e.equipamentoId)}`),
			...offline.slice(0, 2).map((e) => `SEM CONTATO · ${nome(e.equipamentoId)}`)
		],
		confianca: estados.length ? Number((estados.reduce((a, e) => a + e.avaliacao.confianca, 0) / estados.length).toFixed(2)) : 0,
		degradado: degradados.length > 0,
		versaoLogica: VERSAO_LOGICA_IA
	};
}
function contarDrivers(estados) {
	const m = /* @__PURE__ */ new Map();
	for (const e of estados) {
		const d = e.avaliacao.drivers[0];
		if (d && d.direcao === "agrava") m.set(d.rotulo, (m.get(d.rotulo) ?? 0) + 1);
	}
	return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
/** Recomendações proativas prontas para virar ação aceita/rejeitada pelo gestor. */
function gerarAcoesProativas(estados, equipamentos, alertas, p) {
	const acoes = [];
	for (const e of estados.filter((x) => x.avaliacao.faixa === "critico" || x.avaliacao.faixa === "alto")) {
		const eq = equipamentos.find((x) => x.id === e.equipamentoId);
		acoes.push({
			id: id("ia"),
			criadoEm: (/* @__PURE__ */ new Date()).toISOString(),
			equipamentoId: e.equipamentoId,
			tipo: "recomendacao",
			titulo: `${eq.nome}: ${e.avaliacao.recomendacao.acao}`,
			justificativa: e.avaliacao.recomendacao.detalheOperacional,
			insumos: e.avaliacao.drivers.slice(0, 3).map((d) => `${d.rotulo} = ${d.valor} ${d.unidade} (contribuição ${d.contribuicao})`),
			confianca: e.avaliacao.confianca,
			versaoLogica: VERSAO_LOGICA_IA,
			acaoSugerida: `Notificar ${eq.condutor} e registrar check-in de execução.`,
			estado: "pendente",
			degradado: e.avaliacao.degradado
		});
	}
	return [
		...acoes,
		...detectarDeterioracao(estados, equipamentos, p),
		...agruparAlertas(alertas, estados),
		...sinalizarBaixaConfianca(estados, equipamentos)
	];
}
/**
* Motor de estado da aplicação — agora 100% dados reais.
*
* Não existe mais frota simulada em memória: o catálogo (clientes, fazendas,
* equipamentos), os dispositivos, a telemetria, os alertas e a auditoria vêm
* do Supabase, carregados com a sessão autenticada e atualizados por Realtime.
* A única telemetria simulada do sistema nasce no simulador 3D (/campo-3d),
* que envia pacotes REV J pelo endpoint público real — e chega aqui como
* qualquer outra, marcada como simulada pelo servidor.
*
* O que o motor faz:
*  telemetria real → features → avaliação explicável (mesmo modelo do
*  servidor) → estados por equipamento → resumo e ações da IA → interface.
*/
var CATALOGO_VAZIO = {
	clientes: [],
	fazendas: [],
	equipamentos: [],
	dispositivos: [],
	geofences: []
};
var CHAVE_PERSIST = "sompo.risco.sessao.v2";
var contadorId = 0;
var novoId = (p) => `${p}-${Date.now().toString(36)}${(contadorId++).toString(36)}`;
/** Quantos pacotes por dispositivo entram no histórico de score. */
var HISTORICO_POR_DISPOSITIVO = 48;
/** Total de linhas de telemetria buscadas na carga (todas as máquinas somadas). */
var LIMITE_TELEMETRIA = 600;
function paraTelemetria(l) {
	const origem = l.perfil && l.perfil !== "physical" ? "simulado" : "real";
	return {
		id: l.id,
		deviceId: l.device_id,
		timestamp: l.medido_em ?? l.recebido_em,
		lat: l.lat ?? 0,
		lon: l.lon ?? 0,
		velocidadeKmh: Number(l.velocidade_kmh ?? 0),
		rumo: Number(l.rumo ?? 0),
		altitudeM: Number(l.altitude_m ?? 0),
		satelites: l.satelites ?? 0,
		hdop: Number(l.hdop ?? 0),
		fixValido: l.fix_valido,
		posicaoFallback: l.posicao_fallback,
		ciclosFallback: 0,
		picoImpactoG: Number(l.pico_impacto_g ?? 0),
		imuAccelG: [
			Number(l.accel_x_g ?? 0),
			Number(l.accel_y_g ?? 0),
			Number(l.accel_z_g ?? 1)
		],
		imuGyroDps: [
			0,
			0,
			0
		],
		rssiWifi: l.rssi_wifi ?? 0,
		tensaoAlimentacaoV: Number(l.bateria_v ?? 0),
		firmware: l.firmware ?? "",
		origem,
		simulado: origem === "simulado"
	};
}
function paraAlerta(l) {
	const sev = l.severidade === "critico" || l.severidade === "alto" || l.severidade === "info" ? l.severidade : "atencao";
	const alerta = {
		id: l.id,
		equipamentoId: l.equipamento_id,
		fazendaId: l.fazenda_id,
		criadoEm: l.criado_em,
		atualizadoEm: l.atualizado_em,
		severidade: sev,
		titulo: l.titulo,
		contexto: l.contexto,
		recomendacao: l.recomendacao,
		avaliacaoId: "",
		estado: l.estado ?? "novo",
		origem: l.origem === "simulado" ? "simulado" : l.origem === "degradado" ? "degradado" : "real",
		degradado: l.degradado,
		linhaTempo: [{
			em: l.criado_em,
			texto: "Alerta aberto pela ingestão de telemetria",
			ator: "sistema"
		}]
	};
	if (l.classificacao) alerta.classificacao = l.classificacao;
	return alerta;
}
var Motor = class {
	estado;
	ouvintes = /* @__PURE__ */ new Set();
	linhasTelemetria = [];
	canais = [];
	timerClima = null;
	recalcAgendado = null;
	constructor() {
		this.estado = {
			pronto: false,
			carregando: false,
			erroCarga: null,
			sessao: null,
			politicas: { ...POLITICAS_PADRAO },
			ambientes: {},
			catalogo: CATALOGO_VAZIO,
			estados: [],
			alertas: [],
			acoesIA: [],
			auditoria: [],
			telemetriaRecente: [],
			resumoIA: null,
			checkins: [],
			integracoes: [],
			configMapa: {
				tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
				atribuicao: "© OpenStreetMap contributors",
				osrmUrl: "https://router.project-osrm.org"
			}
		};
	}
	subscribe = (fn) => {
		this.ouvintes.add(fn);
		return () => this.ouvintes.delete(fn);
	};
	getSnapshot = () => this.estado;
	emitir() {
		this.estado = { ...this.estado };
		this.ouvintes.forEach((f) => f());
	}
	entrar(usuario, opts) {
		const fid = opts?.fazendaId ?? usuario.fazendasPermitidas[0] ?? "";
		const origem = opts?.origem ?? (opts?.real ? "supabase" : "local");
		this.estado.sessao = {
			usuario,
			perfil: usuario.perfil,
			fazendaId: fid,
			em: (/* @__PURE__ */ new Date()).toISOString(),
			real: opts?.real ?? false,
			origem,
			...opts?.authUserId ? { authUserId: opts.authUserId } : {}
		};
		this.persistir();
		this.emitir();
		if (this.estado.sessao.real) this.carregarTudo();
	}
	definirPerfilVisualizacao(perfil) {
		if (!this.estado.sessao) return;
		this.estado.sessao = {
			...this.estado.sessao,
			usuario: {
				...this.estado.sessao.usuario,
				perfil
			},
			perfil
		};
		this.persistir();
		this.emitir();
	}
	sair() {
		this.estado.sessao = null;
		this.estado.pronto = false;
		this.estado.estados = [];
		this.estado.alertas = [];
		this.estado.acoesIA = [];
		this.estado.auditoria = [];
		this.estado.telemetriaRecente = [];
		this.estado.resumoIA = null;
		this.estado.catalogo = CATALOGO_VAZIO;
		this.linhasTelemetria = [];
		this.desassinarRealtime();
		if (this.timerClima) clearInterval(this.timerClima);
		this.timerClima = null;
		this.persistir();
		this.emitir();
	}
	trocarFazenda(fazendaId) {
		if (!this.estado.sessao) return;
		const cliente = this.estado.catalogo.fazendas.find((f) => f.id === fazendaId)?.clienteId;
		this.estado.sessao = {
			...this.estado.sessao,
			fazendaId,
			...cliente ? { clienteId: cliente } : {}
		};
		this.persistir();
		this.emitir();
	}
	/**
	* Carrega tudo que a interface precisa numa tacada: catálogo, telemetria,
	* alertas, auditoria, check-ins e status das integrações. Reexecutável a
	* qualquer momento (botão "Atualizar" e eventos Realtime chamam de novo).
	*/
	async carregarTudo() {
		if (typeof window === "undefined") return;
		this.estado.carregando = true;
		this.estado.erroCarga = null;
		this.emitir();
		try {
			const [clientes, fazendas, equipamentos, dispositivos, geofences, telemetria, alertas, auditoria, checkins, config] = await Promise.all([
				supabase.from("clientes").select("*").eq("ativo", true).order("nome"),
				supabase.from("fazendas").select("*").eq("ativo", true).order("nome"),
				supabase.from("equipamentos").select("*").eq("ativo", true).order("nome"),
				supabase.from("dispositivos_campo").select("*").order("provisionado_em", { ascending: false }),
				supabase.from("geofences").select("*").eq("ativo", true),
				supabase.from("eventos_telemetria").select("*").order("recebido_em", { ascending: false }).limit(LIMITE_TELEMETRIA),
				supabase.from("alertas_campo").select("*").order("criado_em", { ascending: false }).limit(200),
				supabase.from("auditoria").select("*").order("em", { ascending: false }).limit(250),
				supabase.from("checkins_condutor").select("*").order("em", { ascending: false }).limit(60),
				supabase.from("configuracao_integracoes").select("*")
			]);
			const primeiroErro = [
				clientes,
				fazendas,
				equipamentos,
				dispositivos,
				geofences,
				telemetria,
				alertas,
				auditoria,
				config
			].map((r) => r.error?.message).find(Boolean);
			if (primeiroErro) throw new Error(primeiroErro);
			this.estado.catalogo = {
				clientes: (clientes.data ?? []).map((c) => ({
					id: c.id,
					nome: c.nome,
					apolice: c.apolice,
					segmento: c.segmento
				})),
				fazendas: (fazendas.data ?? []).map((f) => ({
					id: f.id,
					clienteId: f.cliente_id,
					nome: f.nome,
					municipio: f.municipio,
					uf: f.uf,
					lat: f.lat,
					lon: f.lon,
					areaHa: Number(f.area_ha)
				})),
				equipamentos: (equipamentos.data ?? []).map((e) => ({
					id: e.id,
					nome: e.nome,
					tipo: [
						"trator",
						"colheitadeira",
						"pulverizador",
						"carreta"
					].includes(e.tipo) ? e.tipo : "trator",
					modelo: e.modelo,
					ano: e.ano ?? 0,
					fazendaId: e.fazenda_id,
					condutor: e.condutor,
					valorSeguradoBRL: Number(e.valor_segurado_brl)
				})),
				dispositivos: (dispositivos.data ?? []).map((d) => ({
					id: d.id,
					deviceId: d.device_id,
					apelido: d.apelido,
					firmware: d.firmware,
					modeloHardware: d.modelo_hardware,
					provisionadoEm: d.provisionado_em,
					intervaloReporteS: d.intervalo_reporte_s,
					equipamentoId: d.equipamento_id,
					fazendaId: d.fazenda_id,
					ativo: d.ativo,
					ultimoContato: d.ultimo_contato,
					temGps: d.tem_gps,
					temCan: d.tem_can,
					tokenPrefixo: d.token_prefixo
				})),
				geofences: (geofences.data ?? []).map((g) => ({
					id: g.id,
					fazendaId: g.fazenda_id,
					nome: g.nome,
					tipo: g.tipo ?? "corpo_agua",
					pontos: g.pontos ?? []
				}))
			};
			this.linhasTelemetria = telemetria.data ?? [];
			this.estado.alertas = (alertas.data ?? []).map(paraAlerta);
			this.estado.auditoria = (auditoria.data ?? []).map((l) => ({
				id: l.id,
				em: l.em,
				ator: l.ator,
				perfil: l.perfil,
				tipo: l.tipo,
				entidade: l.entidade,
				entidadeId: l.entidade_id,
				resumo: l.resumo,
				...l.insumos ? { insumos: l.insumos } : {},
				...l.saidas ? { saidas: l.saidas } : {},
				origem: l.origem === "simulado" ? "simulado" : l.origem === "degradado" ? "degradado" : "real",
				dadosSinteticos: l.dados_sinteticos,
				chave: l.chave
			}));
			this.estado.checkins = (checkins.data ?? []).map((c) => ({
				id: c.id,
				em: c.em,
				equipamentoId: c.equipamento_id,
				condutor: c.condutor,
				acao: c.acao,
				observacao: c.observacao
			}));
			this.estado.integracoes = (config.data ?? []).map((c) => ({
				nome: c.rotulo || c.chave,
				status: c.ultimo_teste_status === "ok" ? "ok" : c.ultimo_teste_status === "falha" ? "indisponivel" : "degradado",
				detalhe: c.ultimo_teste_detalhe ?? "Nunca testada — use o botão Testar em /configuracoes.",
				em: c.ultimo_teste_em ?? c.updated_at
			}));
			this.recalcular();
			this.estado.pronto = true;
			this.estado.carregando = false;
			this.emitir();
			this.assinarRealtime();
			this.carregarAmbientes();
			if (!this.timerClima) this.timerClima = setInterval(() => void this.carregarAmbientes(), 900 * 1e3);
		} catch (e) {
			this.estado.carregando = false;
			this.estado.erroCarga = e instanceof Error ? e.message : "Falha ao carregar dados do banco.";
			this.emitir();
		}
	}
	/** Clima real (Open-Meteo, via servidor com cache) por fazenda cadastrada. */
	async carregarAmbientes() {
		for (const f of this.estado.catalogo.fazendas) try {
			const c = await obterClima({ data: {
				lat: f.lat,
				lon: f.lon
			} });
			this.estado.ambientes[f.id] = {
				fazendaId: f.id,
				precipitacao1hMm: c.precipitacao1hMm,
				precipitacao24hMm: c.precipitacao24hMm,
				umidadeSoloPct: c.umidadeSoloPct,
				ventoKmh: c.ventoKmh,
				temperaturaC: c.temperaturaC,
				fonte: {
					fonte: c.fonte,
					coletadoEm: c.coletadoEm,
					idadeSegundos: c.idadeSegundos,
					cache: c.cache,
					celula: c.celula
				},
				degradado: c.degradado
			};
		} catch {}
		this.recalcular();
		this.emitir();
	}
	assinarRealtime() {
		if (this.canais.length) return;
		const telemetria = supabase.channel("motor-telemetria").on("postgres_changes", {
			event: "INSERT",
			schema: "public",
			table: "eventos_telemetria"
		}, (payload) => {
			this.linhasTelemetria = [payload.new, ...this.linhasTelemetria].slice(0, LIMITE_TELEMETRIA);
			this.agendarRecalculo();
		}).subscribe();
		const alertas = supabase.channel("motor-alertas").on("postgres_changes", {
			event: "*",
			schema: "public",
			table: "alertas_campo"
		}, (payload) => {
			const linha = payload.new;
			if (!linha?.id) return;
			const mapeado = paraAlerta(linha);
			const idx = this.estado.alertas.findIndex((a) => a.id === mapeado.id);
			if (idx >= 0) this.estado.alertas[idx] = mapeado;
			else this.estado.alertas = [mapeado, ...this.estado.alertas].slice(0, 200);
			this.agendarRecalculo();
		}).subscribe();
		this.canais = [telemetria, alertas];
	}
	desassinarRealtime() {
		for (const c of this.canais) supabase.removeChannel(c);
		this.canais = [];
	}
	/** Vários pacotes podem chegar juntos — recalcular uma vez, não N. */
	agendarRecalculo() {
		if (this.recalcAgendado) return;
		this.recalcAgendado = setTimeout(() => {
			this.recalcAgendado = null;
			this.recalcular();
			this.emitir();
		}, 800);
	}
	/**
	* Reconstrói o estado por equipamento a partir das linhas reais. A avaliação
	* roda aqui com o MESMO modelo do servidor (src/dominio/risco.ts) — o que a
	* tela explica é o que o servidor pontuou, recalculado com o clima corrente.
	*/
	recalcular() {
		const { catalogo, politicas } = this.estado;
		const porDevice = /* @__PURE__ */ new Map();
		for (const linha of this.linhasTelemetria) {
			const lista = porDevice.get(linha.device_id);
			if (lista) lista.push(linha);
			else porDevice.set(linha.device_id, [linha]);
		}
		const equipamentos = [...catalogo.equipamentos];
		const equipamentoDe = (disp, deviceId) => {
			const cadastrado = disp && equipamentos.find((e) => e.id === disp.equipamentoId);
			if (cadastrado) return cadastrado;
			const sintetico = {
				id: `sem-cadastro:${deviceId}`,
				nome: `${disp?.apelido || deviceId} (sem cadastro)`,
				tipo: "trator",
				modelo: disp?.modeloHardware ?? "",
				ano: 0,
				fazendaId: disp?.fazendaId ?? catalogo.fazendas[0]?.id ?? "",
				condutor: "",
				valorSeguradoBRL: 0
			};
			equipamentos.push(sintetico);
			return sintetico;
		};
		const agora = Date.now();
		const estados = [];
		for (const [deviceId, linhas] of porDevice) {
			const disp = catalogo.dispositivos.find((d) => d.deviceId === deviceId);
			const eq = equipamentoDe(disp, deviceId);
			const ultima = linhas[0];
			const tel = paraTelemetria(ultima);
			const geos = catalogo.geofences.filter((g) => g.fazendaId === eq.fazendaId && g.tipo !== "declive");
			const distanciaAguaM = ultima.lat !== null && ultima.lon !== null && geos.length ? Math.min(...geos.map((g) => distanciaPoligono([tel.lat, tel.lon], g.pontos))) : 999;
			const amb = this.estado.ambientes[eq.fazendaId];
			const features = {
				distanciaAguaM: Number(distanciaAguaM.toFixed(0)),
				precipitacao1hMm: amb?.precipitacao1hMm ?? 0,
				precipitacao24hMm: amb?.precipitacao24hMm ?? 0,
				umidadeSoloPct: amb?.umidadeSoloPct ?? 30,
				declividadePct: 2,
				ventoKmh: amb?.ventoKmh ?? 0,
				picoImpactoG: tel.picoImpactoG,
				velocidadeKmh: tel.velocidadeKmh,
				horasOperacaoContinua: 0
			};
			const mecanicas = ultima.temperatura_motor_c !== null || ultima.pressao_bar !== null || ultima.inclinacao_graus !== null || ultima.vibracao_g !== null || ultima.rpm_motor !== null ? {
				temperaturaMotorC: Number(ultima.temperatura_motor_c ?? MECANICAS_NEUTRAS.temperaturaMotorC),
				pressaoOleoBar: Number(ultima.pressao_bar ?? MECANICAS_NEUTRAS.pressaoOleoBar),
				inclinacaoGraus: Number(ultima.inclinacao_graus ?? MECANICAS_NEUTRAS.inclinacaoGraus),
				vibracaoG: Number(ultima.vibracao_g ?? MECANICAS_NEUTRAS.vibracaoG),
				rpmMotor: Number(ultima.rpm_motor ?? MECANICAS_NEUTRAS.rpmMotor),
				cargaMotorPct: Number(ultima.carga_motor_pct ?? MECANICAS_NEUTRAS.cargaMotorPct),
				temperaturaAmbienteC: Number(ultima.temperatura_ambiente_c ?? MECANICAS_NEUTRAS.temperaturaAmbienteC),
				umidadeArPct: Number(ultima.umidade_ar_pct ?? MECANICAS_NEUTRAS.umidadeArPct)
			} : void 0;
			const intervaloS = disp?.intervaloReporteS ?? 30;
			const toleranciaMs = Math.max(politicas.minutosOffline * 6e4, intervaloS * 4 * 1e3);
			const online = agora - new Date(ultima.recebido_em).getTime() < toleranciaMs;
			const degradado = !online || !tel.fixValido || tel.posicaoFallback || geos.length === 0 || !!amb?.degradado;
			const motivo = !online ? "dispositivo sem contato dentro da janela esperada — última telemetria conhecida" : !tel.fixValido ? "fix GNSS inválido no último pacote" : tel.posicaoFallback ? "posição em fallback (sem GPS no rastreador ou sem fix)" : geos.length === 0 ? "sem geofence real cadastrada para a fazenda — distância de água não avaliada" : amb?.degradado ? amb.fonte.fonte : void 0;
			const fontes = [amb?.fonte ?? {
				fonte: "Clima ainda não carregado",
				coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
				idadeSegundos: 0,
				cache: "indisponivel",
				celula: eq.fazendaId
			}, {
				fonte: geos.length ? "Geofences reais (Overpass/manual, /fazendas)" : "Sem geofence cadastrada",
				coletadoEm: (/* @__PURE__ */ new Date()).toISOString(),
				idadeSegundos: 0,
				cache: geos.length ? "hit" : "indisponivel",
				celula: eq.fazendaId
			}];
			const avaliacao = avaliar({
				equipamentoId: eq.id,
				nomeEquipamento: eq.nome,
				features,
				...mecanicas ? { featuresMecanicas: mecanicas } : {},
				...ultima.score_dispositivo !== null ? { scoreDispositivo: Number(ultima.score_dispositivo) } : {},
				fontes,
				politicas,
				origem: tel.origem,
				degradado,
				...motivo ? { motivoDegradacao: motivo } : {},
				timestamp: tel.timestamp
			});
			const historico = linhas.slice(0, HISTORICO_POR_DISPOSITIVO).reverse().map((l) => ({
				em: l.medido_em ?? l.recebido_em,
				score: Number(l.score ?? 0)
			}));
			estados.push({
				equipamentoId: eq.id,
				deviceId,
				online,
				ultimoContato: ultima.recebido_em,
				telemetria: tel,
				avaliacao,
				historicoScore: historico,
				tendencia: tendenciaDe(historico)
			});
		}
		estados.sort((a, b) => b.avaliacao.score - a.avaliacao.score);
		this.estado.estados = estados;
		this.estado.catalogo = {
			...catalogo,
			equipamentos
		};
		this.estado.telemetriaRecente = this.linhasTelemetria.slice(0, 120).map(paraTelemetria);
		this.estado.resumoIA = estados.length ? resumirOperacao(estados, equipamentos, this.estado.alertas, politicas) : null;
		const decididas = this.estado.acoesIA.filter((a) => a.estado !== "pendente").slice(0, 200);
		const novas = estados.length ? gerarAcoesProativas(estados, equipamentos, this.estado.alertas, politicas) : [];
		this.estado.acoesIA = [...novas, ...decididas];
	}
	definirPoliticas(p) {
		this.estado.politicas = {
			...this.estado.politicas,
			...p
		};
		this.recalcular();
		this.emitir();
	}
	async atualizarAlerta(id, patch, texto) {
		const a = this.estado.alertas.find((x) => x.id === id);
		if (!a) return;
		Object.assign(a, patch, { atualizadoEm: (/* @__PURE__ */ new Date()).toISOString() });
		a.linhaTempo = [...a.linhaTempo, {
			em: (/* @__PURE__ */ new Date()).toISOString(),
			texto,
			ator: this.estado.sessao?.usuario.nome ?? "operador"
		}];
		this.emitir();
		try {
			const { atualizarAlertaReal } = await import("./alertas.functions-CXGYmdE2.mjs");
			await atualizarAlertaReal({ data: {
				id,
				estado: patch.estado ?? a.estado,
				...patch.classificacao !== void 0 ? { classificacao: patch.classificacao } : {}
			} });
		} catch (e) {
			console.error("[alerta] falha ao persistir atualização:", e);
		}
	}
	decidirAcaoIA(id, estado) {
		const a = this.estado.acoesIA.find((x) => x.id === id);
		if (!a) return;
		a.estado = estado;
		this.emitir();
	}
	async registrarCheckin(equipamentoId, acao, observacao) {
		const reg = {
			id: novoId("chk"),
			em: (/* @__PURE__ */ new Date()).toISOString(),
			equipamentoId,
			condutor: this.estado.sessao?.usuario.nome ?? "condutor",
			acao,
			observacao
		};
		this.estado.checkins = [reg, ...this.estado.checkins].slice(0, 100);
		this.emitir();
		try {
			await supabase.from("checkins_condutor").insert({
				equipamento_id: equipamentoId,
				condutor: reg.condutor,
				acao,
				observacao,
				user_id: this.estado.sessao?.authUserId ?? null
			});
		} catch (e) {
			console.error("[checkin] falha ao persistir:", e);
		}
	}
	definirAmbiente(fazendaId, amb) {
		this.estado.ambientes[fazendaId] = amb;
		this.recalcular();
		this.emitir();
	}
	definirConfigMapa(cfg) {
		this.estado.configMapa = cfg;
		this.emitir();
	}
	persistir() {
		if (typeof localStorage === "undefined") return;
		try {
			localStorage.setItem(CHAVE_PERSIST, JSON.stringify({
				sessao: this.estado.sessao,
				politicas: this.estado.politicas
			}));
		} catch {}
	}
	restaurar() {
		if (typeof localStorage === "undefined") return;
		try {
			const raw = localStorage.getItem(CHAVE_PERSIST);
			if (!raw) return;
			const j = JSON.parse(raw);
			if (j.sessao) this.estado.sessao = j.sessao;
			if (j.politicas) this.estado.politicas = j.politicas;
			this.emitir();
			if (j.sessao?.real) this.carregarTudo();
		} catch {}
	}
};
/**
* Funções de servidor para o mapa real: configuração de tiles OSM (definida
* pelo superadmin em /configuracoes), rotas alternativas via OSRM e CRUD de
* geofences reais (populadas via Overpass em /fazendas).
*
* Mesma regra do resto do projeto: indisponibilidade externa nunca vira
* "sucesso" silencioso — sempre volta com `degradado: true` e um motivo.
*/
/** Config pública (sem segredo) usada para desenhar o mapa — qualquer usuário autenticado pode ler. */
var obterConfigMapa = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(createSsrRpc("f33277a0cc3396ef4c1bfeddc99063f42a26109d7f1ab5494f0bd284a91349c6"));
var obterRota = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("c9ff2b9c238996240e9d2e4a04145024a7fe5449be7b72be83f0889a352a10fd"));
var listarGeofences = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((d) => d ?? {}).handler(createSsrRpc("c450e1ba9998b47d154534d5d475863c3f33f7e40f437556bc35fef6e0839567"));
var salvarGeofence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("3e032e969be9e1304d97d612e1cf6ae3d4376327db931b9ddfc5cee0c88c3f54"));
var removerGeofence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => d).handler(createSsrRpc("b386ef429af37de022cd86ef0b97e9b00657911f7b6609cdc26145d3e8f9376f"));
var Ctx = (0, import_react.createContext)(null);
var instancia = null;
function obterMotor() {
	if (!instancia) instancia = new Motor();
	return instancia;
}
var ESTADO_SSR = {
	pronto: false,
	carregando: false,
	erroCarga: null,
	sessao: null,
	politicas: {
		limiarModerado: 35,
		limiarAlto: 60,
		limiarCritico: 80,
		distanciaAguaCriticaM: 60,
		precipitacaoAlertaMm: 12,
		impactoAlertaG: 3.5,
		minutosOffline: 15,
		agruparAlertas: true,
		silenciarDegradado: false
	},
	ambientes: {},
	catalogo: {
		clientes: [],
		fazendas: [],
		equipamentos: [],
		dispositivos: [],
		geofences: []
	},
	estados: [],
	alertas: [],
	acoesIA: [],
	auditoria: [],
	telemetriaRecente: [],
	resumoIA: null,
	checkins: [],
	integracoes: [],
	configMapa: {
		tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
		atribuicao: "© OpenStreetMap contributors",
		osrmUrl: "https://router.project-osrm.org"
	}
};
function ProvedorEstado({ children }) {
	const motorRef = (0, import_react.useRef)(null);
	if (typeof window !== "undefined" && !motorRef.current) motorRef.current = obterMotor();
	const motor = motorRef.current;
	const navigate = useNavigate();
	const sessaoReal = (0, import_react.useSyncExternalStore)(motor ? motor.subscribe : () => () => {}, motor ? () => motor.getSnapshot().sessao?.real ?? false : () => false, () => false);
	(0, import_react.useEffect)(() => {
		if (!motor) return;
		motor.restaurar();
	}, [motor]);
	(0, import_react.useEffect)(() => {
		if (!motor) return;
		let vivo = true;
		try {
			supabase.auth.getSession().then(({ data }) => {
				if (!vivo) return;
				if (!data.session && motor.estado.sessao?.real) motor.sair();
			});
			const { data: assinatura } = supabase.auth.onAuthStateChange((evento) => {
				if (evento === "SIGNED_OUT" && motor.estado.sessao?.real) motor.sair();
			});
			return () => {
				vivo = false;
				assinatura.subscription.unsubscribe();
			};
		} catch {
			return () => {
				vivo = false;
			};
		}
	}, [motor]);
	(0, import_react.useEffect)(() => {
		if (!motor || !sessaoReal) return;
		const canal = supabase.channel("alertas-campo-toast").on("postgres_changes", {
			event: "INSERT",
			schema: "public",
			table: "alertas_campo"
		}, (payload) => {
			const linha = payload.new;
			const permitidas = motor.estado.sessao?.usuario.fazendasPermitidas ?? [];
			if (permitidas.length && !permitidas.includes(linha.fazenda_id)) return;
			(linha.severidade === "critico" ? toast.error : linha.severidade === "alto" ? toast.warning : toast)(linha.titulo, {
				description: linha.contexto,
				action: {
					label: "Ver alertas",
					onClick: () => void navigate({ to: "/alertas" })
				}
			});
		}).subscribe();
		return () => {
			supabase.removeChannel(canal);
		};
	}, [
		motor,
		sessaoReal,
		navigate
	]);
	(0, import_react.useEffect)(() => {
		if (!motor || !sessaoReal) return;
		let vivo = true;
		const carregar = async () => {
			try {
				const pol = await lerPoliticas();
				if (vivo && pol && Object.keys(pol).length) motor.definirPoliticas(pol);
			} catch {}
			try {
				const cfg = await obterConfigMapa();
				if (vivo) motor.definirConfigMapa(cfg);
			} catch {}
		};
		carregar();
		return () => {
			vivo = false;
		};
	}, [motor, sessaoReal]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ctx.Provider, {
		value: motor,
		children
	});
}
function useMotor() {
	return (0, import_react.useContext)(Ctx);
}
function useEstado() {
	const motor = (0, import_react.useContext)(Ctx);
	return (0, import_react.useSyncExternalStore)(motor ? motor.subscribe : () => () => {}, motor ? motor.getSnapshot : () => ESTADO_SSR, () => ESTADO_SSR);
}
/**
* Catálogo real reativo, no formato de dicionário que as telas consomem.
* Substitui o antigo catálogo estático de seed — os arrays começam vazios e
* são preenchidos pela carga do banco.
*/
function useCatalogo() {
	const e = useEstado();
	return (0, import_react.useMemo)(() => ({
		CLIENTES: e.catalogo.clientes,
		FAZENDAS: e.catalogo.fazendas,
		EQUIPAMENTOS: e.catalogo.equipamentos,
		DISPOSITIVOS: e.catalogo.dispositivos,
		GEOFENCES: e.catalogo.geofences
	}), [e.catalogo]);
}
/** Escopo do usuário atual: fazendas permitidas + fazenda selecionada. */
function useEscopo() {
	const e = useEstado();
	return (0, import_react.useMemo)(() => {
		const todas = e.catalogo.fazendas.map((f) => f.id);
		const restritas = e.sessao?.usuario.fazendasPermitidas ?? [];
		const permitidas = restritas.length ? restritas : todas;
		return {
			permitidas,
			fazendaId: e.sessao?.fazendaId || permitidas[0] || "",
			equipamentos: e.catalogo.equipamentos.filter((x) => permitidas.includes(x.fazendaId)),
			sessao: e.sessao
		};
	}, [e.catalogo, e.sessao]);
}
//#endregion
export { useEstado as _, distanciaMetros as a, obterClima as c, obterRota as d, priorizar as f, useEscopo as g, useCatalogo as h, climaComCache as i, obterCorposDeAgua as l, salvarGeofence as m, ProvedorEstado as n, distanciaPoligono as o, removerGeofence as p, avaliar as r, listarGeofences as s, MECANICAS_NEUTRAS as t, obterRegiao as u, useMotor as v };
