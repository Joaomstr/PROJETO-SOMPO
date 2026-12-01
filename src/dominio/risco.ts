/**
 * Modelo de risco explicável do MVP, com dois eixos independentes:
 *
 *  1. AMBIENTAL / OPERACIONAL — proximidade de água, chuva, solo, declive,
 *     velocidade e jornada. Alimentado por APIs abertas + GNSS.
 *  2. EMBARCADO / MECÂNICO — inclinação e vibração do chassi, temperatura do
 *     motor, pressão hidráulica, condição da cabine e o que a ECU informa pelo
 *     barramento CAN. Alimentado pelos sensores do rastreador SAM-001
 *     (DS18B20, MPU6050, DHT22, sensor 0–10 bar, SN65HVD230).
 *
 * Os eixos são combinados por "noisy-or" (`combinarScores`): um equipamento
 * pode se perder por atolar na margem OU por fundir o motor, e um risco nunca
 * cancela o outro. Quando não há bloco mecânico (frota simulada), o resultado é
 * idêntico ao do eixo ambiental sozinho.
 *
 * HONESTIDADE ACADÊMICA: os coeficientes abaixo foram calibrados sobre um dataset
 * SINTÉTICO. Nenhuma sinistralidade real da seguradora foi utilizada. Toda avaliação
 * produzida por este módulo carrega `dadosSinteticos: true`.
 */
import type {
  Avaliacao,
  Driver,
  FaixaRisco,
  Features,
  FeaturesMecanicas,
  FonteAmbiental,
  NomeFeature,
  NomeFeatureMecanica,
  Politicas,
  Recomendacao,
} from "./tipos";
import { VERSAO_MODELO } from "./constantes";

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
    rotulo: "Distância ao corpo d'água",
    unidade: "m",
    peso: 30,
    norm: (v) => clamp(1 - v / 300, 0, 1) ** 1.4,
    explicaAlto: "Equipamento operando muito próximo de corpo d'água ou área alagável.",
    explicaBaixo: "Distância segura de corpos d'água mapeados.",
  },
  precipitacao24hMm: {
    rotulo: "Chuva acumulada 24 h",
    unidade: "mm",
    peso: 16,
    norm: (v) => clamp(v / 60, 0, 1),
    explicaAlto: "Chuva acumulada elevada aumenta encharcamento e risco de atolamento.",
    explicaBaixo: "Acumulado de chuva sem impacto relevante no solo.",
  },
  precipitacao1hMm: {
    rotulo: "Chuva na última hora",
    unidade: "mm",
    peso: 10,
    norm: (v) => clamp(v / 15, 0, 1),
    explicaAlto: "Chuva intensa em curso reduz aderência e visibilidade.",
    explicaBaixo: "Sem chuva significativa na última hora.",
  },
  // A UMIDADE DO SOLO SAIU DO MODELO (20/09/2026). A plataforma não a mede — a
  // placa não tem sonda de solo — e o número vinha de uma estimativa do modelo
  // de clima. Variável que ninguém mede não explica score para ninguém. O chão
  // molhado continua no modelo pelo que É medido/observado: a chuva acumulada.
  declividadePct: {
    rotulo: "Declividade do talhão",
    unidade: "%",
    peso: 12,
    norm: (v) => clamp(v / 25, 0, 1),
    explicaAlto: "Terreno inclinado combinado a solo úmido eleva risco de capotamento.",
    explicaBaixo: "Terreno praticamente plano.",
  },
  picoImpactoG: {
    rotulo: "Pico de impacto (IMU)",
    unidade: "g",
    peso: 12,
    norm: (v) => clamp((v - 1.2) / 5, 0, 1),
    explicaAlto: "Aceleração anômala registrada pelo acelerômetro no ciclo.",
    explicaBaixo: "Sem impacto anômalo registrado.",
  },
  velocidadeKmh: {
    rotulo: "Velocidade",
    unidade: "km/h",
    peso: 8,
    norm: (v) => clamp((v - 8) / 25, 0, 1),
    explicaAlto: "Velocidade acima da faixa segura para as condições atuais.",
    explicaBaixo: "Velocidade compatível com a operação.",
  },
  ventoKmh: {
    rotulo: "Vento",
    unidade: "km/h",
    peso: 5,
    norm: (v) => clamp((v - 20) / 40, 0, 1),
    explicaAlto: "Rajadas elevadas afetam estabilidade e pulverização.",
    explicaBaixo: "Vento dentro do normal.",
  },
  horasOperacaoContinua: {
    rotulo: "Horas contínuas de operação",
    unidade: "h",
    peso: 7,
    norm: (v) => clamp((v - 5) / 7, 0, 1),
    explicaAlto: "Jornada longa aumenta probabilidade de erro humano.",
    explicaBaixo: "Jornada dentro do previsto.",
  },
};

export const NOMES_FEATURES = Object.keys(DEFINICOES) as NomeFeature[];

/* ---------- eixo mecânico (rastreador SAM-001) ---------- */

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
export const DEFINICOES_MECANICAS: Record<NomeFeatureMecanica, Def> = {
  // Severidade máxima do bloco: capotamento é o sinistro de maior perda em
  // máquina agrícola e, diferente de motor fundido, também é risco de vida.
  inclinacaoGraus: {
    rotulo: "Inclinação do chassi",
    unidade: "°",
    peso: 95,
    norm: (v) => clamp((Math.abs(v) - 8) / 17, 0, 1) ** 0.85,
    explicaAlto:
      "Chassi inclinado além da faixa estável para trator de pneus — risco de tombamento lateral.",
    explicaBaixo: "Chassi dentro da faixa de inclinação estável.",
  },
  temperaturaMotorC: {
    rotulo: "Temperatura do motor",
    unidade: "°C",
    peso: 90,
    norm: (v) => clamp((v - 88) / 32, 0, 1) ** 0.9,
    explicaAlto: "Motor acima da faixa de trabalho: risco de superaquecimento e dano ao cabeçote.",
    explicaBaixo: "Temperatura do motor dentro da faixa de trabalho.",
  },
  pressaoOleoBar: {
    rotulo: "Pressão do óleo",
    unidade: "bar",
    peso: 90,
    // Risco nas duas pontas: abaixo de 2,5 bar falta lubrificação; acima de 7,5 bar há restrição no circuito.
    norm: (v) => clamp(Math.max((2.5 - v) / 2.5, (v - 7.5) / 2.5), 0, 1),
    explicaAlto:
      "Pressão do óleo fora da faixa segura — lubrificação comprometida ou circuito restrito.",
    explicaBaixo: "Circuito de óleo dentro da faixa de operação.",
  },
  vibracaoG: {
    rotulo: "Vibração do chassi",
    unidade: "g",
    peso: 55,
    norm: (v) => clamp((v - 0.35) / 1.45, 0, 1),
    explicaAlto:
      "Vibração horizontal anômala: terreno agressivo, desbalanceamento ou folga mecânica.",
    explicaBaixo: "Vibração dentro do esperado para operação de campo.",
  },
  rpmMotor: {
    rotulo: "Rotação do motor (CAN)",
    unidade: "rpm",
    peso: 35,
    norm: (v) => clamp((v - 2100) / 700, 0, 1),
    explicaAlto:
      "Rotação sustentada acima da faixa econômica: desgaste acelerado e consumo elevado.",
    explicaBaixo: "Rotação dentro da faixa de trabalho.",
  },
  cargaMotorPct: {
    rotulo: "Carga do motor (CAN)",
    unidade: "%",
    peso: 30,
    norm: (v) => clamp((v - 80) / 20, 0, 1),
    explicaAlto: "Motor próximo do limite de carga por período prolongado.",
    explicaBaixo: "Carga do motor dentro do regime normal.",
  },
  temperaturaAmbienteC: {
    rotulo: "Temperatura ambiente",
    unidade: "°C",
    peso: 25,
    norm: (v) => clamp((v - 33) / 15, 0, 1),
    explicaAlto:
      "Calor ambiente elevado reduz a troca térmica do motor e a resistência do condutor.",
    explicaBaixo: "Temperatura ambiente sem impacto relevante.",
  },
  umidadeArPct: {
    rotulo: "Umidade do ar",
    unidade: "%",
    peso: 20,
    norm: (v) => clamp((v - 78) / 22, 0, 1),
    explicaAlto: "Ar saturado dificulta a dissipação de calor e indica condição de chuva iminente.",
    explicaBaixo: "Umidade do ar dentro do normal.",
  },
};

export const NOMES_FEATURES_MECANICAS = Object.keys(DEFINICOES_MECANICAS) as NomeFeatureMecanica[];

/**
 * Valores neutros (normalização 0) para sensores que o dispositivo não reporta.
 * Nunca usar zero: 0 bar de pressão é uma emergência real, não "sem dado".
 */
export const MECANICAS_NEUTRAS: FeaturesMecanicas = {
  temperaturaMotorC: 80,
  pressaoOleoBar: 4.5,
  inclinacaoGraus: 0,
  vibracaoG: 0.2,
  rpmMotor: 1600,
  cargaMotorPct: 50,
  temperaturaAmbienteC: 26,
  umidadeArPct: 55,
};

function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}

/**
 * Interação: água próxima ou declive, COM o chão molhado de chuva, é pior que a
 * soma das partes. O "molhado" é a chuva acumulada em 24 h — o que o modelo
 * tem de observado sobre o estado do chão.
 */
function interacao(f: Features) {
  const agua = DEFINICOES.distanciaAguaM.norm(f.distanciaAguaM);
  const molhado = DEFINICOES.precipitacao24hMm.norm(f.precipitacao24hMm);
  const decl = DEFINICOES.declividadePct.norm(f.declividadePct);
  return 18 * agua * molhado + 10 * decl * molhado;
}

/**
 * Denominador do score ambiental. É a escala HISTÓRICA do modelo (soma dos
 * pesos de quando ele foi calibrado, 114, mais os 28 pontos de interação),
 * fixada de propósito: tirar uma variável não pode reescalar as outras. Com a
 * umidade do solo fora, cada máquina perde só a parcela que aquela variável
 * somava — o resto do score fica exatamente onde estava.
 */
const ESCALA_AMBIENTAL = 142;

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
      feature: nome,
      rotulo: d.rotulo,
      valor: f[nome],
      unidade: d.unidade,
      contribuicao,
      direcao: n > 0.15 ? "agrava" : "protege",
      explicacao: n > 0.15 ? d.explicaAlto : d.explicaBaixo,
    } satisfies Driver;
  }).sort((a, b) => b.contribuicao - a.contribuicao);
}

export function calcularDriversMecanicos(m: FeaturesMecanicas): Driver[] {
  return NOMES_FEATURES_MECANICAS.map((nome) => {
    const d = DEFINICOES_MECANICAS[nome];
    const n = d.norm(m[nome]);
    return {
      feature: nome,
      rotulo: d.rotulo,
      valor: m[nome],
      unidade: d.unidade,
      contribuicao: Number((n * d.peso).toFixed(2)),
      direcao: n > 0.15 ? "agrava" : "protege",
      explicacao: n > 0.15 ? d.explicaAlto : d.explicaBaixo,
    } satisfies Driver;
  }).sort((a, b) => b.contribuicao - a.contribuicao);
}

export function calcularScore(f: Features): number {
  const base = NOMES_FEATURES.reduce(
    (acc, n) => acc + DEFINICOES[n].norm(f[n]) * DEFINICOES[n].peso,
    0,
  );
  const total = base + interacao(f);
  return Number(clamp((total / ESCALA_AMBIENTAL) * 128, 0, 100).toFixed(1));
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
function interacoesMecanicas(m: FeaturesMecanicas): number[] {
  const quente = DEFINICOES_MECANICAS.temperaturaMotorC.norm(m.temperaturaMotorC);
  const oleo = clamp((2.5 - m.pressaoOleoBar) / 2.5, 0, 1);
  const vibra = DEFINICOES_MECANICAS.vibracaoG.norm(m.vibracaoG);
  const incl = DEFINICOES_MECANICAS.inclinacaoGraus.norm(m.inclinacaoGraus);
  return [95 * quente * oleo, 60 * incl * vibra, 40 * quente * vibra];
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
export function calcularScoreMecanico(m: FeaturesMecanicas): number {
  const severidades = [
    ...NOMES_FEATURES_MECANICAS.map(
      (n) => DEFINICOES_MECANICAS[n].norm(m[n]) * DEFINICOES_MECANICAS[n].peso,
    ),
    ...interacoesMecanicas(m),
  ];
  const sobrevivencia = severidades.reduce((acc, s) => acc * (1 - clamp(s, 0, 100) / 100), 1);
  return Number((100 * (1 - sobrevivencia)).toFixed(1));
}

/**
 * Combina os dois eixos como probabilidades independentes de perda (noisy-or):
 * o resultado nunca é menor que o maior dos dois, e dois riscos médios somam
 * para um risco alto. Com `mecanico = 0`, devolve exatamente o score ambiental —
 * é o que mantém a frota simulada com o mesmo comportamento de antes.
 */
export function combinarScores(ambiental: number, mecanico: number): number {
  const a = clamp(ambiental, 0, 100) / 100;
  const m = clamp(mecanico, 0, 100) / 100;
  return Number((100 * (1 - (1 - a) * (1 - m))).toFixed(1));
}

function ehMecanica(nome: Driver["feature"]): nome is NomeFeatureMecanica {
  return nome in DEFINICOES_MECANICAS;
}

/**
 * Recomendação quando o driver dominante é mecânico. Ação de campo é diferente
 * da ambiental: aqui não adianta "recuar da margem" — o que salva o equipamento
 * é desligar o motor antes da fusão.
 */
function recomendacaoMecanica(
  m: FeaturesMecanicas,
  faixa: FaixaRisco,
  principal: Driver,
  nomeEquip: string,
): Recomendacao {
  const oleoBaixo = m.pressaoOleoBar < 2.5;
  const superaquecendo = m.temperaturaMotorC > 100;
  const tombando = principal.feature === "inclinacaoGraus";

  // Tombamento tem manobra própria e contraintuitiva: manobra brusca para
  // "corrigir" é justamente o que capota a máquina. Trata antes de tudo.
  if (tombando && (faixa === "critico" || faixa === "alto")) {
    return {
      acao:
        faixa === "critico"
          ? "Parar sem manobrar e descer para terreno plano"
          : "Reduzir velocidade e sair da linha de maior declive",
      detalheOperacional:
        `Inclinação de ${Math.abs(m.inclinacaoGraus).toFixed(0)}° com vibração de ${m.vibracaoG.toFixed(2)} g. ` +
        `Reduzir a velocidade progressivamente, sem esterçar bruscamente e sem frear na descida; ` +
        `sair pelo sentido de menor declive e evitar trabalhar em curva de nível com implemento elevado.`,
      narrativaCondutor:
        faixa === "critico"
          ? "ATENÇÃO: a máquina está muito inclinada. Reduza devagar, NÃO vire o volante de uma vez e desça para o plano."
          : "Terreno inclinado. Diminua a velocidade, mantenha o implemento baixo e evite curvas fechadas.",
      narrativaExecutiva: `${nomeEquip} em risco de tombamento por inclinação de ${Math.abs(m.inclinacaoGraus).toFixed(0)}°. Evento de maior severidade da carteira agrícola: perda total do equipamento e risco à vida do condutor.`,
      prazo: "imediato",
    };
  }

  if (faixa === "critico") {
    return {
      acao: oleoBaixo ? "Desligar o motor imediatamente" : "Parar e deixar o motor esfriar",
      detalheOperacional: oleoBaixo
        ? `Pressão de óleo em ${m.pressaoOleoBar.toFixed(1)} bar com motor a ${m.temperaturaMotorC.toFixed(0)} °C. Desligar agora e não dar partida antes de verificar nível de óleo, bomba e filtro. Rodar assim funde o motor.`
        : `Motor a ${m.temperaturaMotorC.toFixed(0)} °C. Parar em local seguro, manter em marcha lenta por 1 min e desligar. Checar radiador, correia e nível de arrefecimento antes de retomar.`,
      narrativaCondutor: oleoBaixo
        ? "PARE E DESLIGUE O MOTOR AGORA. A pressão do óleo caiu. Não tente seguir até a sede."
        : "PARE. O motor está superaquecendo. Deixe esfriar antes de continuar.",
      narrativaExecutiva: `${nomeEquip} em risco crítico de falha mecânica por ${principal.rotulo.toLowerCase()} (${principal.valor} ${principal.unidade}). Parada imediata evita perda de motor — sinistro de alto valor e alta previsibilidade.`,
      prazo: "imediato",
    };
  }
  if (faixa === "alto") {
    return {
      acao: superaquecendo
        ? "Reduzir carga e monitorar temperatura"
        : "Reduzir ritmo e agendar inspeção",
      detalheOperacional: `Driver dominante: ${principal.rotulo} (${principal.valor} ${principal.unidade}). Aliviar a carga de trabalho, evitar rotação alta sustentada e agendar inspeção mecânica ainda neste turno.`,
      narrativaCondutor:
        "Pegue mais leve com a máquina e fique de olho no painel. Avise a manutenção ao terminar a faixa.",
      narrativaExecutiva: `${nomeEquip} com risco mecânico alto sustentado por ${principal.rotulo.toLowerCase()}. Manutenção preventiva agora custa uma fração do reparo corretivo.`,
      prazo: "1h",
    };
  }
  if (faixa === "moderado") {
    return {
      acao: "Monitorar indicadores do motor",
      detalheOperacional: `Operação pode continuar. Reavaliar se a temperatura do motor passar de 100 °C ou a pressão de óleo sair da faixa de 2,5 a 7,5 bar.`,
      narrativaCondutor: "Pode continuar, com atenção. Se o motor esquentar mais, pare e avise.",
      narrativaExecutiva: `${nomeEquip} em atenção por indicadores mecânicos. Sem ação imediata; monitoramento ativo mantido.`,
      prazo: "turno",
    };
  }
  return {
    acao: "Manter operação normal",
    detalheOperacional:
      "Indicadores mecânicos dentro da faixa de trabalho. Monitoramento automático mantido a cada pacote recebido.",
    narrativaCondutor: "Tudo certo com a máquina. Pode seguir normalmente.",
    narrativaExecutiva: `${nomeEquip} sem exposição mecânica relevante no período.`,
    prazo: "planejado",
  };
}

export function gerarRecomendacao(
  f: Features,
  faixa: FaixaRisco,
  drivers: Driver[],
  nomeEquip: string,
  mecanicas?: FeaturesMecanicas,
): Recomendacao {
  const principal = drivers[0]!;
  if (mecanicas && ehMecanica(principal.feature)) {
    return recomendacaoMecanica(mecanicas, faixa, principal, nomeEquip);
  }
  const perto = f.distanciaAguaM < 80;
  const encharcado = f.precipitacao24hMm > 25;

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
      acao: encharcado
        ? "Reduzir velocidade e evitar áreas de várzea"
        : "Reduzir velocidade e reavaliar rota",
      detalheOperacional: `Manter velocidade abaixo de 8 km/h, evitar manobras em curva junto à margem e replanejar o talhão. Driver dominante: ${principal.rotulo} (${principal.valor} ${principal.unidade}).`,
      narrativaCondutor:
        "Reduza a velocidade e não se aproxime da área alagada. Prefira o carreador mais alto.",
      narrativaExecutiva: `${nomeEquip} com risco alto sustentado por ${principal.rotulo.toLowerCase()}. Recomenda-se replanejamento do talhão no turno.`,
      prazo: "1h",
    };
  }
  if (faixa === "moderado") {
    return {
      acao: "Monitorar e evitar aproximação de margens",
      detalheOperacional: `Operação pode continuar com atenção. Reavaliar caso a chuva acumulada ultrapasse 25 mm ou a distância de água caia abaixo de 80 m.`,
      narrativaCondutor:
        "Pode continuar, com atenção. Mantenha distância das margens e do terreno mole.",
      narrativaExecutiva: `${nomeEquip} em atenção. Sem ação imediata; monitoramento ativo mantido.`,
      prazo: "turno",
    };
  }
  return {
    acao: "Manter operação normal",
    detalheOperacional:
      "Nenhum driver relevante acima do limiar. Continuar monitoramento automático a cada ciclo.",
    narrativaCondutor: "Tudo certo. Pode seguir a operação normalmente.",
    narrativaExecutiva: `${nomeEquip} sem exposição relevante no período.`,
    prazo: "planejado",
  };
}

export function avaliar(args: {
  equipamentoId: string;
  nomeEquipamento: string;
  features: Features;
  /** Bloco mecânico do SAM-001. Omitir quando o dispositivo não tem esses sensores. */
  featuresMecanicas?: FeaturesMecanicas;
  /** Score que o firmware calculou a bordo — só para conferência/auditoria. */
  scoreDispositivo?: number;
  fontes: FonteAmbiental[];
  politicas: Politicas;
  origem: Avaliacao["origem"];
  degradado: boolean;
  motivoDegradacao?: string;
  timestamp?: string;
}): Avaliacao {
  const { features, featuresMecanicas: mec, politicas } = args;
  const scoreAmbiental = calcularScore(features);
  const scoreMecanico = mec ? calcularScoreMecanico(mec) : 0;
  const score = mec ? combinarScores(scoreAmbiental, scoreMecanico) : scoreAmbiental;
  const faixa = faixaDe(score, politicas);
  const drivers = mec
    ? [...calcularDrivers(features), ...calcularDriversMecanicos(mec)].sort(
        (a, b) => b.contribuicao - a.contribuicao,
      )
    : calcularDrivers(features);
  // Confiança cai com dado degradado, cache expirado e ausência de fix.
  const penalidadeFonte = args.fontes.reduce(
    (a, f) => a + (f.cache === "expirado" ? 0.12 : f.cache === "indisponivel" ? 0.25 : 0),
    0,
  );
  const confianca = Number(
    clamp(0.92 - penalidadeFonte - (args.degradado ? 0.15 : 0), 0.25, 0.95).toFixed(2),
  );
  return {
    id: `av-${args.equipamentoId}-${(args.timestamp ?? new Date().toISOString()).replace(/\D/g, "").slice(0, 17)}`,
    equipamentoId: args.equipamentoId,
    timestamp: args.timestamp ?? new Date().toISOString(),
    score,
    faixa,
    confianca,
    drivers,
    features,
    fontes: args.fontes,
    ...(mec ? { featuresMecanicas: mec, scoreAmbiental, scoreMecanico } : {}),
    ...(args.scoreDispositivo !== undefined ? { scoreDispositivo: args.scoreDispositivo } : {}),
    versaoModelo: VERSAO_MODELO,
    dadosSinteticos: true,
    origem: args.origem,
    degradado: args.degradado,
    ...(args.motivoDegradacao ? { motivoDegradacao: args.motivoDegradacao } : {}),
    recomendacao: gerarRecomendacao(features, faixa, drivers, args.nomeEquipamento, mec),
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
  const px = p[1] * kx,
    py = p[0] * ky;
  const ax = a[1] * kx,
    ay = a[0] * ky;
  const bx = b[1] * kx,
    by = b[0] * ky;
  const dx = bx - ax,
    dy = by - ay;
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
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi)
      dentro = !dentro;
  }
  if (dentro) return 0;
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    d = Math.min(d, distanciaSegmento(p, poly[j]!, poly[i]!));
  }
  return d;
}
