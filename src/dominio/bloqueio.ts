/**
 * Bloqueio remoto da máquina: o comando de desligar/ligar e o estado que ele
 * produz.
 *
 * COMO O COMANDO CHEGA À MÁQUINA
 * O rastreador não tem porta aberta para a plataforma falar com ele: quem fala
 * é ele, a cada pacote de telemetria. Então o comando viaja na RESPOSTA da
 * ingestão (`comandos` no JSON que o POST /api/public/telemetria devolve): a
 * placa recebe na próxima vez que reporta, executa com a máquina parada e
 * confirma no pacote seguinte (`cmd_ack=<id>`). Mesmo canal, mesma
 * autenticação por dispositivo, mesma fila — nada novo para abrir na rede da
 * fazenda, e o comando chega mesmo a uma placa atrás de NAT.
 *
 * ONDE O COMANDO MORA
 * Na trilha de auditoria (`auditoria`, tipo "bloqueio", entidade
 * "equipamentos"), como um registro por transição — pedido, entregue,
 * confirmado, cancelado — todos com o mesmo `comandoId` em `saidas`. Um corte
 * de ignição é, antes de tudo, um ato auditável: quem pediu, quando a placa
 * recebeu, quando executou. Guardá-lo na auditoria dá isso de graça, sem
 * tabela nova. Este módulo é puro: reduz o log a comandos e a uma situação.
 *
 * O QUE "BLOQUEADA" QUER DIZER
 * Só o que o rastreador confirmou. Comando pedido é "pendente"; comando que
 * saiu na resposta de um pacote é "entregue"; "bloqueada" é quando a placa
 * disse que executou. A tela nunca afirma que uma máquina parou porque
 * alguém clicou num botão.
 */

export type TipoComando = "desligar" | "ligar";
export type EstadoComando = "pendente" | "entregue" | "confirmado" | "cancelado";

/** Como o comando é gravado na auditoria. */
export const TIPO_AUDITORIA_BLOQUEIO = "bloqueio";
export const ENTIDADE_AUDITORIA_BLOQUEIO = "equipamentos";

/** Um registro do log: uma transição de um comando. */
export interface RegistroComando {
  comandoId: string;
  equipamentoId: string;
  deviceId: string;
  fazendaId: string;
  tipo: TipoComando;
  estado: EstadoComando;
  /** ISO — quando esta transição aconteceu. */
  em: string;
  /** uuid de quem pediu, ou "rastreador" / "sistema". */
  ator: string;
  detalhe?: string;
}

/** Um comando, reduzido de todos os seus registros. */
export interface Comando {
  comandoId: string;
  equipamentoId: string;
  deviceId: string;
  fazendaId: string;
  tipo: TipoComando;
  estado: EstadoComando;
  criadoEm: string;
  atualizadoEm: string;
  /** Quem pediu. */
  ator: string;
  entregueEm: string | null;
  confirmadoEm: string | null;
  detalhe?: string;
}

export type SituacaoBloqueio =
  "liberada" | "desligamento_pendente" | "bloqueada" | "religamento_pendente";

export const ROTULO_SITUACAO: Record<SituacaoBloqueio, string> = {
  liberada: "Liberada",
  desligamento_pendente: "Desligamento a caminho",
  bloqueada: "Bloqueada",
  religamento_pendente: "Religamento a caminho",
};

export const ROTULO_ESTADO_COMANDO: Record<EstadoComando, string> = {
  pendente: "aguardando o rastreador falar",
  entregue: "entregue ao rastreador, aguardando confirmação",
  confirmado: "executado pelo rastreador",
  cancelado: "cancelado",
};

export const ROTULO_TIPO_COMANDO: Record<TipoComando, string> = {
  desligar: "Desligar",
  ligar: "Ligar",
};

/** Um comando só anda para a frente: a transição mais avançada é a que vale. */
const ORDEM_ESTADO: Record<EstadoComando, number> = {
  pendente: 0,
  entregue: 1,
  confirmado: 2,
  cancelado: 3,
};

function texto(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** Lê um registro de `auditoria.saidas`; devolve null para qualquer outra coisa gravada ali. */
export function lerRegistro(saidas: unknown): RegistroComando | null {
  if (!saidas || typeof saidas !== "object") return null;
  const o = saidas as Record<string, unknown>;
  const tipo = o["tipo"];
  const estado = o["estado"];
  if (tipo !== "desligar" && tipo !== "ligar") return null;
  if (!(typeof estado === "string" && estado in ORDEM_ESTADO)) return null;
  const comandoId = texto(o["comandoId"]);
  const equipamentoId = texto(o["equipamentoId"]);
  const deviceId = texto(o["deviceId"]);
  const em = texto(o["em"]);
  if (!comandoId || !equipamentoId || !deviceId || !em) return null;
  return {
    comandoId,
    equipamentoId,
    deviceId,
    fazendaId: texto(o["fazendaId"]) ?? "",
    tipo,
    estado: estado as EstadoComando,
    em,
    ator: texto(o["ator"]) ?? "sistema",
    ...(texto(o["detalhe"]) ? { detalhe: texto(o["detalhe"])! } : {}),
  };
}

/**
 * Reduz o log (em qualquer ordem) a um comando por id, do mais novo para o
 * mais velho. O estado de cada comando é a transição mais avançada gravada.
 */
export function reduzirComandos(registros: RegistroComando[]): Comando[] {
  const porId = new Map<string, Comando>();
  for (const r of registros) {
    const atual = porId.get(r.comandoId);
    if (!atual) {
      porId.set(r.comandoId, {
        comandoId: r.comandoId,
        equipamentoId: r.equipamentoId,
        deviceId: r.deviceId,
        fazendaId: r.fazendaId,
        tipo: r.tipo,
        estado: r.estado,
        criadoEm: r.em,
        atualizadoEm: r.em,
        ator: r.ator,
        entregueEm: r.estado === "entregue" ? r.em : null,
        confirmadoEm: r.estado === "confirmado" ? r.em : null,
        ...(r.detalhe ? { detalhe: r.detalhe } : {}),
      });
      continue;
    }
    // O registro "pendente" é o nascimento do comando: dele saem o autor e a hora.
    if (r.estado === "pendente" || r.em < atual.criadoEm) {
      atual.criadoEm = r.em < atual.criadoEm ? r.em : atual.criadoEm;
      if (r.estado === "pendente") atual.ator = r.ator;
    }
    if (r.estado === "entregue") atual.entregueEm = r.em;
    if (r.estado === "confirmado") atual.confirmadoEm = r.em;
    if (ORDEM_ESTADO[r.estado] >= ORDEM_ESTADO[atual.estado]) {
      atual.estado = r.estado;
      atual.atualizadoEm = r.em > atual.atualizadoEm ? r.em : atual.atualizadoEm;
      if (r.detalhe) atual.detalhe = r.detalhe;
    }
  }
  return [...porId.values()].sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1));
}

/** O comando que ainda está em curso (pedido ou entregue, sem confirmação), se houver. */
export function comandoEmCurso(comandos: Comando[]): Comando | null {
  return comandos.find((c) => c.estado === "pendente" || c.estado === "entregue") ?? null;
}

/** O último comando que chegou a algum lugar — ignora os cancelados. */
export function ultimoComandoValido(comandos: Comando[]): Comando | null {
  return comandos.find((c) => c.estado !== "cancelado") ?? null;
}

/** A situação da máquina segundo o log — só o que o rastreador confirmou vira "bloqueada". */
export function situacaoDe(comandos: Comando[]): {
  situacao: SituacaoBloqueio;
  comando: Comando | null;
} {
  const c = ultimoComandoValido(comandos);
  if (!c) return { situacao: "liberada", comando: null };
  if (c.tipo === "desligar") {
    return {
      situacao: c.estado === "confirmado" ? "bloqueada" : "desligamento_pendente",
      comando: c,
    };
  }
  return { situacao: c.estado === "confirmado" ? "liberada" : "religamento_pendente", comando: c };
}

export type Operacao = "em_funcionamento" | "parada" | "sem_contato";

export const ROTULO_OPERACAO: Record<Operacao, string> = {
  em_funcionamento: "em funcionamento",
  parada: "parada",
  sem_contato: "sem contato",
};

/** O que a telemetria diz da máquina agora: andando/rodando, parada, ou muda. */
export function operacaoDe(m: {
  online: boolean;
  velocidadeKmh: number;
  rpm?: number | null;
}): Operacao {
  if (!m.online) return "sem_contato";
  if (m.velocidadeKmh > 0.5 || (m.rpm ?? 0) > 0) return "em_funcionamento";
  return "parada";
}

/** Chave única da transição na auditoria — a mesma transição nunca é gravada duas vezes. */
export function chaveTransicao(comandoId: string, estado: EstadoComando): string {
  return `bloqueio-${comandoId}-${estado}`;
}
