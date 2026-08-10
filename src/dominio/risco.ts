/**
 * Modelo de risco explicável do MVP (eixo: proximidade de água / terreno crítico).
 *
 * HONESTIDADE ACADÊMICA: os coeficientes abaixo foram calibrados sobre um dataset
 * SINTÉTICO. Nenhuma sinistralidade real da Sompo foi utilizada. Toda avaliação
 * produzida por este módulo carrega `dadosSinteticos: true`.
 */
import type { Avaliacao, Driver, FaixaRisco, Features, FonteAmbiental, NomeFeature, Politicas, Recomendacao } from "./tipos";
import { VERSAO_MODELO } from "./seed";

interface Def {
  rotulo: string;
  unidade: string;
  peso: number;
  /** normalização: valor -> 0..1 de "agravamento" */
  norm: (v: number) => number;
  explicaAlto: string;
  explicaBaixo: string;
}

export const DEFINICOES: Record<NomeFeature, Def> = {
  distanciaAguaM: {
    rotulo: "Distância ao corpo d'água", unidade: "m", peso: 30,
    norm: (v) => clamp(1 - v / 300, 0, 1) ** 1.4,
    explicaAlto: "Equipamento operando muito próximo de corpo d'água ou área alagável.",
    explicaBaixo: "Distância segura de corpos d'água mapeados.",
  },
  precipitacao24hMm: {
    rotulo: "Chuva acumulada 24 h", unidade: "mm", peso: 16,
    norm: (v) => clamp(v / 60, 0, 1),
    explicaAlto: "Chuva acumulada elevada aumenta encharcamento e risco de atolamento.",
    explicaBaixo: "Acumulado de chuva sem impacto relevante no solo.",
  },
  precipitacao1hMm: {
    rotulo: "Chuva na última hora", unidade: "mm", peso: 10,
    norm: (v) => clamp(v / 15, 0, 1),
    explicaAlto: "Chuva intensa em curso reduz aderência e visibilidade.",
    explicaBaixo: "Sem chuva significativa na última hora.",
  },
  umidadeSoloPct: {
    rotulo: "Umidade do solo", unidade: "%", peso: 14,
    norm: (v) => clamp((v - 25) / 45, 0, 1),
    explicaAlto: "Solo saturado eleva chance de atolamento e tombamento lateral.",
    explicaBaixo: "Solo com capacidade de suporte adequada.",
  },
  declividadePct: {
    rotulo: "Declividade do talhão", unidade: "%", peso: 12,
    norm: (v) => clamp(v / 25, 0, 1),
    explicaAlto: "Terreno inclinado combinado a solo úmido eleva risco de capotamento.",
    explicaBaixo: "Terreno praticamente plano.",
  },
  picoImpactoG: {
    rotulo: "Pico de impacto (IMU)", unidade: "g", peso: 12,
    norm: (v) => clamp((v - 1.2) / 5, 0, 1),
    explicaAlto: "Aceleração anômala registrada pelo acelerômetro no ciclo.",
    explicaBaixo: "Sem impacto anômalo registrado.",
  },
  velocidadeKmh: {
    rotulo: "Velocidade", unidade: "km/h", peso: 8,
    norm: (v) => clamp((v - 8) / 25, 0, 1),
    explicaAlto: "Velocidade acima da faixa segura para as condições atuais.",
    explicaBaixo: "Velocidade compatível com a operação.",
  },
  ventoKmh: {
    rotulo: "Vento", unidade: "km/h", peso: 5,
    norm: (v) => clamp((v - 20) / 40, 0, 1),
    explicaAlto: "Rajadas elevadas afetam estabilidade e pulverização.",
    explicaBaixo: "Vento dentro do normal.",
  },
  horasOperacaoContinua: {
    rotulo: "Horas contínuas de operação", unidade: "h", peso: 7,
    norm: (v) => clamp((v - 5) / 7, 0, 1),
    explicaAlto: "Jornada longa aumenta probabilidade de erro humano.",
    explicaBaixo: "Jornada dentro do previsto.",
  },
};

export const NOMES_FEATURES = Object.keys(DEFINICOES) as NomeFeature[];

function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}

/** Interação: água próxima + solo saturado é pior que a soma das partes. */
function interacao(f: Features) {
  const agua = DEFINICOES.distanciaAguaM.norm(f.distanciaAguaM);
  const solo = DEFINICOES.umidadeSoloPct.norm(f.umidadeSoloPct);
  const decl = DEFINICOES.declividadePct.norm(f.declividadePct);
  return 18 * agua * solo + 10 * decl * solo;
}

export function faixaDe(score: number, p: Politicas): FaixaRisco {
  if (score >= p.limiarCritico) return "critico";
  if (score >= p.limiarAlto) return "alto";
  if (score >= p.limiarModerado) return "moderado";
  return "baixo";
}

export function calcularDrivers(f: Features): Driver[] {
  return NOMES_FEATURES.map((nome) => {
    const d = DEFINICOES[nome];
    const n = d.norm(f[nome]);
    const contribuicao = Number((n * d.peso).toFixed(2));
    return {
      feature: nome, rotulo: d.rotulo, valor: f[nome], unidade: d.unidade,
      contribuicao, direcao: n > 0.15 ? "agrava" : "protege",
      explicacao: n > 0.15 ? d.explicaAlto : d.explicaBaixo,
    } satisfies Driver;
  }).sort((a, b) => b.contribuicao - a.contribuicao);
}

export function calcularScore(f: Features): number {
  const base = NOMES_FEATURES.reduce((acc, n) => acc + DEFINICOES[n].norm(f[n]) * DEFINICOES[n].peso, 0);
  const total = base + interacao(f);
  const max = NOMES_FEATURES.reduce((a, n) => a + DEFINICOES[n].peso, 0) + 28;
  return Number(clamp((total / max) * 128, 0, 100).toFixed(1));
}

export function gerarRecomendacao(f: Features, faixa: FaixaRisco, drivers: Driver[], nomeEquip: string): Recomendacao {
  const principal = drivers[0]!;
  const perto = f.distanciaAguaM < 80;
  const encharcado = f.umidadeSoloPct > 55 || f.precipitacao24hMm > 25;

  if (faixa === "critico") {
    return {
      acao: perto ? "Afastar-se imediatamente da margem" : "Interromper a operação em segurança",
      detalheOperacional: perto
        ? `Recuar no mínimo 100 m do corpo d'água mais próximo (${Math.round(f.distanciaAguaM)} m atualmente) e retomar apenas em piso firme.`
        : `Parar a operação, acionar o gestor e aguardar reavaliação. Driver dominante: ${principal.rotulo}.`,
      narrativaCondutor: perto
        ? "PARE. Você está muito perto da água com solo encharcado. Recue para o terreno firme agora."
        : "PARE em local seguro e avise o gestor. Condição de risco crítico.",
      narrativaExecutiva: `${nomeEquip} em risco crítico por ${principal.rotulo.toLowerCase()}. Exposição imediata de perda parcial ou total; ação de contenção recomendada no ato.`,
      prazo: "imediato",
    };
  }
  if (faixa === "alto") {
    return {
      acao: encharcado ? "Reduzir velocidade e evitar áreas de várzea" : "Reduzir velocidade e reavaliar rota",
      detalheOperacional: `Manter velocidade abaixo de 8 km/h, evitar manobras em curva junto à margem e replanejar o talhão. Driver dominante: ${principal.rotulo} (${principal.valor} ${principal.unidade}).`,
      narrativaCondutor: "Reduza a velocidade e não se aproxime da área alagada. Prefira o carreador mais alto.",
      narrativaExecutiva: `${nomeEquip} com risco alto sustentado por ${principal.rotulo.toLowerCase()}. Recomenda-se replanejamento do talhão no turno.`,
      prazo: "1h",
    };
  }
  if (faixa === "moderado") {
    return {
      acao: "Monitorar e evitar aproximação de margens",
      detalheOperacional: `Operação pode continuar com atenção. Reavaliar caso a chuva acumulada ultrapasse 25 mm ou a distância de água caia abaixo de 80 m.`,
      narrativaCondutor: "Pode continuar, com atenção. Mantenha distância das margens e do terreno mole.",
      narrativaExecutiva: `${nomeEquip} em atenção. Sem ação imediata; monitoramento ativo mantido.`,
      prazo: "turno",
    };
  }
  return {
    acao: "Manter operação normal",
    detalheOperacional: "Nenhum driver relevante acima do limiar. Continuar monitoramento automático a cada ciclo.",
    narrativaCondutor: "Tudo certo. Pode seguir a operação normalmente.",
    narrativaExecutiva: `${nomeEquip} sem exposição relevante no período.`,
    prazo: "planejado",
  };
}

export function avaliar(args: {
  equipamentoId: string;
  nomeEquipamento: string;
  features: Features;
  fontes: FonteAmbiental[];
  politicas: Politicas;
  origem: Avaliacao["origem"];
  degradado: boolean;
  motivoDegradacao?: string;
  timestamp?: string;
}): Avaliacao {
  const { features, politicas } = args;
  const score = calcularScore(features);
  const faixa = faixaDe(score, politicas);
  const drivers = calcularDrivers(features);
  // Confiança cai com dado degradado, cache expirado e ausência de fix.
  const penalidadeFonte = args.fontes.reduce((a, f) => a + (f.cache === "expirado" ? 0.12 : f.cache === "indisponivel" ? 0.25 : 0), 0);
  const confianca = Number(clamp(0.92 - penalidadeFonte - (args.degradado ? 0.15 : 0), 0.25, 0.95).toFixed(2));
  return {
    id: `av-${args.equipamentoId}-${(args.timestamp ?? new Date().toISOString()).replace(/\D/g, "").slice(0, 17)}`,
    equipamentoId: args.equipamentoId,
    timestamp: args.timestamp ?? new Date().toISOString(),
    score, faixa, confianca, drivers, features, fontes: args.fontes,
    versaoModelo: VERSAO_MODELO,
    dadosSinteticos: true,
    origem: args.origem,
    degradado: args.degradado,
    ...(args.motivoDegradacao ? { motivoDegradacao: args.motivoDegradacao } : {}),
    recomendacao: gerarRecomendacao(features, faixa, drivers, args.nomeEquipamento),
  };
}

/* ---------- geometria: distância a geofences ---------- */

export function distanciaMetros(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function distanciaSegmento(p: [number, number], a: [number, number], b: [number, number]) {
  const kx = 111320 * Math.cos((p[0] * Math.PI) / 180);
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
export function distanciaPoligono(p: [number, number], poly: Array<[number, number]>) {
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i]!;
    const [yj, xj] = poly[j]!;
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  if (dentro) return 0;
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    d = Math.min(d, distanciaSegmento(p, poly[j]!, poly[i]!));
  }
  return d;
}
