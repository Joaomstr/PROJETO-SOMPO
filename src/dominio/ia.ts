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
import { VERSAO_LOGICA_IA } from "./constantes";
import type { AcaoIA, Alerta, EstadoEquipamento, Equipamento, Politicas } from "./tipos";

let seq = 0;
const id = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface ItemPrioridade {
  equipamentoId: string;
  prioridade: number;
  motivo: string;
  tendencia: "piorando" | "estavel" | "melhorando";
  confianca: number;
  degradado: boolean;
}

export function tendenciaDe(
  hist: Array<{ em: string; score: number }>,
): "piorando" | "estavel" | "melhorando" {
  if (hist.length < 4) return "estavel";
  const ult = hist.slice(-4).map((h) => h.score);
  const delta = ult[ult.length - 1]! - ult[0]!;
  if (delta > 6) return "piorando";
  if (delta < -6) return "melhorando";
  return "estavel";
}

/** Priorização dinâmica: score + tendência + severidade de alerta + valor segurado. */
export function priorizar(
  estados: EstadoEquipamento[],
  equipamentos: Equipamento[],
  alertas: Alerta[],
): ItemPrioridade[] {
  return estados
    .map((e) => {
      const eq = equipamentos.find((x) => x.id === e.equipamentoId)!;
      const abertos = alertas.filter(
        (a) => a.equipamentoId === e.equipamentoId && a.estado === "novo",
      );
      const bonusAlerta = abertos.reduce(
        (a, x) => a + (x.severidade === "critico" ? 12 : x.severidade === "alto" ? 7 : 2),
        0,
      );
      const bonusTendencia =
        e.tendencia === "piorando" ? 10 : e.tendencia === "melhorando" ? -5 : 0;
      const bonusValor = Math.min(6, eq.valorSeguradoBRL / 100000);
      const penalidadeOffline = e.online ? 0 : 4;
      const prioridade = Number(
        (e.avaliacao.score + bonusAlerta + bonusTendencia + bonusValor + penalidadeOffline).toFixed(
          1,
        ),
      );
      const motivos: string[] = [`score ${e.avaliacao.score}`];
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
        degradado: e.avaliacao.degradado,
      };
    })
    .sort((a, b) => b.prioridade - a.prioridade);
}

/** Detecta deterioração antes do limiar crítico (US-I2). */
export function detectarDeterioracao(
  estados: EstadoEquipamento[],
  equipamentos: Equipamento[],
  p: Politicas,
): AcaoIA[] {
  const saida: AcaoIA[] = [];
  for (const e of estados) {
    if (e.tendencia !== "piorando" || e.avaliacao.score >= p.limiarCritico) continue;
    const eq = equipamentos.find((x) => x.id === e.equipamentoId)!;
    const hist = e.historicoScore.slice(-4);
    const delta = Number((hist[hist.length - 1]!.score - hist[0]!.score).toFixed(1));
    saida.push({
      id: id("ia"),
      criadoEm: new Date().toISOString(),
      equipamentoId: e.equipamentoId,
      tipo: "deterioracao",
      titulo: `${eq.nome} piorando (+${delta} pontos em ${hist.length} ciclos)`,
      justificativa:
        `A trajetória de score subiu de ${hist[0]!.score} para ${hist[hist.length - 1]!.score} sem cruzar o limiar crítico (${p.limiarCritico}). ` +
        `Driver dominante atual: ${e.avaliacao.drivers[0]!.rotulo} (${e.avaliacao.drivers[0]!.valor} ${e.avaliacao.drivers[0]!.unidade}).`,
      insumos: [
        `histórico de score: ${hist.map((h) => h.score).join(" → ")}`,
        `features: ${e.avaliacao.drivers
          .slice(0, 3)
          .map((d) => `${d.rotulo}=${d.valor}${d.unidade}`)
          .join("; ")}`,
        `origem dos dados: ${e.avaliacao.origem}`,
      ],
      confianca: Number((e.avaliacao.confianca * 0.9).toFixed(2)),
      versaoLogica: VERSAO_LOGICA_IA,
      acaoSugerida: `Antecipar contato com o condutor ${eq.condutor} e redirecionar a frente de trabalho antes do limiar crítico.`,
      estado: "pendente",
      degradado: e.avaliacao.degradado,
    });
  }
  return saida;
}

/** Agrupa alertas correlatos por fazenda + driver dominante (US-C4). */
export function agruparAlertas(alertas: Alerta[], estados: EstadoEquipamento[]): AcaoIA[] {
  const abertos = alertas.filter((a) => a.estado === "novo");
  const grupos = new Map<string, Alerta[]>();
  for (const a of abertos) {
    const est = estados.find((e) => e.equipamentoId === a.equipamentoId);
    const driver = est?.avaliacao.drivers[0]?.rotulo ?? "indeterminado";
    const chave = `${a.fazendaId}::${driver}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), a]);
  }
  const saida: AcaoIA[] = [];
  for (const [chave, lista] of grupos) {
    if (lista.length < 3) continue;
    const [, driver] = chave.split("::");
    saida.push({
      id: id("ia"),
      criadoEm: new Date().toISOString(),
      tipo: "agrupamento",
      titulo: `${lista.length} alertas correlatos: ${driver}`,
      justificativa: `Os alertas compartilham a mesma fazenda e o mesmo driver dominante, indicando causa ambiental comum e não falhas isoladas.`,
      insumos: lista.map((a) => `${a.id} · ${a.titulo}`),
      confianca: 0.78,
      versaoLogica: VERSAO_LOGICA_IA,
      acaoSugerida:
        "Tratar como um único incidente de fazenda e emitir uma orientação coletiva, reduzindo fadiga de notificação.",
      estado: "pendente",
      degradado: lista.some((a) => a.degradado),
    });
  }
  return saida;
}

/** Sinaliza prováveis falsos positivos e baixa confiabilidade (US-I5). */
export function sinalizarBaixaConfianca(
  estados: EstadoEquipamento[],
  equipamentos: Equipamento[],
): AcaoIA[] {
  return estados
    .filter(
      (e) => e.avaliacao.degradado || e.avaliacao.confianca < 0.6 || e.telemetria.posicaoFallback,
    )
    .filter((e) => e.avaliacao.score >= 55)
    .map((e) => {
      const eq = equipamentos.find((x) => x.id === e.equipamentoId)!;
      const motivos = [
        e.telemetria.posicaoFallback ? "posição em fallback (última válida reutilizada)" : null,
        e.avaliacao.degradado
          ? `dado ambiental degradado: ${e.avaliacao.motivoDegradacao ?? "fonte indisponível"}`
          : null,
        e.avaliacao.confianca < 0.6
          ? `confiança do modelo em ${(e.avaliacao.confianca * 100).toFixed(0)}%`
          : null,
      ].filter(Boolean) as string[];
      return {
        id: id("ia"),
        criadoEm: new Date().toISOString(),
        equipamentoId: e.equipamentoId,
        tipo: "falso_positivo",
        titulo: `Confiabilidade reduzida em ${eq.nome}`,
        justificativa: `O score ${e.avaliacao.score} pode estar superestimado. Motivos: ${motivos.join("; ")}. A IA não afirma ausência de risco — apenas sinaliza que a evidência é insuficiente para conclusão firme.`,
        insumos: motivos,
        confianca: 0.55,
        versaoLogica: VERSAO_LOGICA_IA,
        acaoSugerida:
          "Confirmar a posição com o condutor antes de escalar o alerta; considerar diagnóstico do dispositivo.",
        estado: "pendente",
        degradado: true,
      } satisfies AcaoIA;
    });
}

export interface ResumoIA {
  em: string;
  titulo: string;
  executivo: string;
  operacional: string;
  tecnico: string;
  destaques: string[];
  confianca: number;
  degradado: boolean;
  versaoLogica: string;
}

/** Sumarização automática do que merece atenção agora (US-I1 / US-I3). */
export function resumirOperacao(
  estados: EstadoEquipamento[],
  equipamentos: Equipamento[],
  alertas: Alerta[],
  p: Politicas,
): ResumoIA {
  const criticos = estados.filter((e) => e.avaliacao.faixa === "critico");
  const altos = estados.filter((e) => e.avaliacao.faixa === "alto");
  const offline = estados.filter((e) => !e.online);
  const piorando = estados.filter((e) => e.tendencia === "piorando");
  const degradados = estados.filter((e) => e.avaliacao.degradado);
  const naoReconhecidos = alertas.filter((a) => a.estado === "novo");
  const nome = (eid: string) => equipamentos.find((x) => x.id === eid)?.nome ?? eid;
  const media = estados.length
    ? Number((estados.reduce((a, e) => a + e.avaliacao.score, 0) / estados.length).toFixed(1))
    : 0;
  // O motivo que mais se repete entre os críticos — lido dos drivers de cada
  // avaliação, não uma frase fixa: a frase fixa falava de "corpos d'água com
  // solo saturado" mesmo quando o problema era temperatura do motor.
  const motivoDosCriticos = (() => {
    const conta = new Map<string, number>();
    for (const e of criticos) {
      const r = e.avaliacao.drivers[0]?.rotulo;
      if (r) conta.set(r, (conta.get(r) ?? 0) + 1);
    }
    const mais = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return mais ? mais.toLowerCase() : "combinação de fatores de risco";
  })();

  return {
    em: new Date().toISOString(),
    titulo:
      criticos.length > 0
        ? `${criticos.length} equipamento(s) exigem ação imediata`
        : altos.length > 0
          ? `${altos.length} equipamento(s) em risco alto`
          : "Operação sem exposição crítica no momento",
    executivo:
      `Score médio da frota em ${media}. ` +
      (criticos.length
        ? `Exposição imediata concentrada em ${criticos
            .slice(0, 3)
            .map((e) => nome(e.equipamentoId))
            .join(", ")}, principalmente por ${motivoDosCriticos}. `
        : "Nenhuma exposição crítica ativa. ") +
      `${naoReconhecidos.length} alerta(s) aguardando reconhecimento e ${offline.length} dispositivo(s) sem contato. ` +
      `Avaliação produzida por modelo treinado com dados sintéticos — não constitui estimativa atuarial.`,
    operacional:
      (criticos.length
        ? `Priorize ${nome(criticos[0]!.equipamentoId)}: ${criticos[0]!.avaliacao.recomendacao.acao.toLowerCase()}. `
        : "") +
      (piorando.length
        ? `${piorando.length} equipamento(s) em deterioração antes do limiar crítico (${p.limiarCritico}): ${piorando
            .slice(0, 3)
            .map((e) => nome(e.equipamentoId))
            .join(", ")}. `
        : "Nenhuma tendência de piora relevante. ") +
      (offline.length
        ? `Verificar conectividade de ${offline
            .slice(0, 3)
            .map((e) => nome(e.equipamentoId))
            .join(", ")}.`
        : ""),
    tecnico:
      `Limiar moderado/alto/crítico = ${p.limiarModerado}/${p.limiarAlto}/${p.limiarCritico}. ` +
      `${degradados.length} avaliação(ões) com fonte ambiental degradada ou cache expirado. ` +
      `Drivers dominantes agregados: ${
        contarDrivers(estados)
          .slice(0, 3)
          .map(([d, n]) => `${d} (${n})`)
          .join(", ") || "n/d"
      }.`,
    destaques: [
      ...criticos
        .slice(0, 4)
        .map((e) => `CRÍTICO · ${nome(e.equipamentoId)} · ${e.avaliacao.drivers[0]!.rotulo}`),
      ...piorando.slice(0, 3).map((e) => `PIORANDO · ${nome(e.equipamentoId)}`),
      ...offline.slice(0, 2).map((e) => `SEM CONTATO · ${nome(e.equipamentoId)}`),
    ],
    confianca: estados.length
      ? Number((estados.reduce((a, e) => a + e.avaliacao.confianca, 0) / estados.length).toFixed(2))
      : 0,
    degradado: degradados.length > 0,
    versaoLogica: VERSAO_LOGICA_IA,
  };
}

function contarDrivers(estados: EstadoEquipamento[]) {
  const m = new Map<string, number>();
  for (const e of estados) {
    const d = e.avaliacao.drivers[0];
    if (d && d.direcao === "agrava") m.set(d.rotulo, (m.get(d.rotulo) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** Recomendações proativas prontas para virar ação aceita/rejeitada pelo gestor. */
export function gerarAcoesProativas(
  estados: EstadoEquipamento[],
  equipamentos: Equipamento[],
  alertas: Alerta[],
  p: Politicas,
): AcaoIA[] {
  const acoes: AcaoIA[] = [];
  for (const e of estados.filter(
    (x) => x.avaliacao.faixa === "critico" || x.avaliacao.faixa === "alto",
  )) {
    const eq = equipamentos.find((x) => x.id === e.equipamentoId)!;
    acoes.push({
      id: id("ia"),
      criadoEm: new Date().toISOString(),
      equipamentoId: e.equipamentoId,
      tipo: "recomendacao",
      titulo: `${eq.nome}: ${e.avaliacao.recomendacao.acao}`,
      justificativa: e.avaliacao.recomendacao.detalheOperacional,
      insumos: e.avaliacao.drivers
        .slice(0, 3)
        .map((d) => `${d.rotulo} = ${d.valor} ${d.unidade} (contribuição ${d.contribuicao})`),
      confianca: e.avaliacao.confianca,
      versaoLogica: VERSAO_LOGICA_IA,
      acaoSugerida: `Notificar ${eq.condutor} e registrar check-in de execução.`,
      estado: "pendente",
      degradado: e.avaliacao.degradado,
    });
  }
  return [
    ...acoes,
    ...detectarDeterioracao(estados, equipamentos, p),
    ...agruparAlertas(alertas, estados),
    ...sinalizarBaixaConfianca(estados, equipamentos),
  ];
}
