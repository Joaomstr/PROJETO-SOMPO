/**
 * Tempo real do site: como a tela sabe que o dado parou de chegar.
 *
 * POR QUE ISTO EXISTE
 * Em 15/09/2026 a placa física SAM-001.3-01 gravou 209 pacotes em 11 minutos,
 * todos aceitos com 202, e o site ficou parado no primeiro. O motor assinava o
 * Realtime do Supabase com `.subscribe()` sem callback: canal que cai, estoura
 * o tempo ou nunca é autorizado não avisa ninguém. A tela seguia mostrando a
 * carga inicial como se fosse o presente — o pior tipo de falha para um gêmeo
 * digital, porque parece funcionar.
 *
 * O QUE MUDA
 * 1. o status do canal passa a ser lido e mostrado;
 * 2. uma consulta de reserva busca o que foi gravado desde a última linha
 *    conhecida — rara com o canal vivo, a cada poucos segundos com ele caído;
 * 3. se a consulta acha pacote que o canal "conectado" deveria ter entregado,
 *    o canal é declarado mudo, em vez de a tela confiar nele.
 *
 * Tudo aqui é puro, para `bun run verificar` travar as regras sem navegador.
 */

export type StatusTempoReal = "desligado" | "conectando" | "conectado" | "caido" | "mudo";

export interface EstadoTempoReal {
  status: StatusTempoReal;
  /** Por que a tela não está ao vivo, pronto para exibir. `null` quando está. */
  detalhe: string | null;
  /** Por onde chegou o último pacote novo. */
  via: "realtime" | "consulta" | null;
  /**
   * Do banco gravar (`recebido_em`) até esta tela receber, no último pacote.
   * Compara o relógio deste computador com o do banco.
   */
  atrasoGravacaoMs: number | null;
  /** Da placa medir (`medido_em`, relógio NTP da placa) até esta tela receber. */
  atrasoMedicaoMs: number | null;
}

export const TEMPO_REAL_INICIAL: EstadoTempoReal = {
  status: "desligado",
  detalhe: null,
  via: null,
  atrasoGravacaoMs: null,
  atrasoMedicaoMs: null,
};

/** Com o canal vivo, a consulta só existe para flagrar o canal que finge estar conectado. */
export const CONSULTA_VIVO_MS = 20_000;
/** Com o canal caído ou mudo, a consulta vira a fonte da tela. */
export const CONSULTA_SEM_CANAL_MS = 4_000;
/**
 * Quanto a consulta volta antes da última linha conhecida. `recebido_em` é o
 * início da transação, não o commit: uma gravação lenta pode aparecer depois de
 * outra mais nova, e um filtro exato pularia essa linha para sempre.
 */
export const FOLGA_CONSULTA_MS = 15_000;
/**
 * Prazo para o Realtime entregar uma linha gravada antes de a tela acusar o canal.
 * Folgado de propósito: o canal costuma entregar em menos de 1 s, mas a conta
 * compara dois relógios — deste computador e do banco — que podem divergir.
 */
export const TOLERANCIA_REALTIME_MS = 8_000;

export function intervaloConsulta(status: StatusTempoReal): number {
  return status === "conectado" ? CONSULTA_VIVO_MS : CONSULTA_SEM_CANAL_MS;
}

/** Espera antes de reassinar um canal que caiu: 1 s, 2 s, 4 s… até 30 s. */
export function esperaReassinatura(tentativa: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, tentativa));
}

/** Traduz o status que o supabase-js entrega no callback de `subscribe`. */
export function statusDoCanal(status: string): StatusTempoReal {
  return status === "SUBSCRIBED" ? "conectado" : "caido";
}

const GRAVIDADE: Record<StatusTempoReal, number> = {
  conectado: 0,
  desligado: 1,
  conectando: 2,
  mudo: 3,
  caido: 4,
};

/** O selo mostra o pior canal: um canal vivo não disfarça o outro caído. */
export function combinarStatus(
  primeiro: StatusTempoReal,
  ...resto: StatusTempoReal[]
): StatusTempoReal {
  return resto.reduce((pior, s) => (GRAVIDADE[s] > GRAVIDADE[pior] ? s : pior), primeiro);
}

const instante = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
};

/**
 * Junta o que chegou ao que a tela já tem, sem duplicar.
 *
 * A mesma linha pode chegar duas vezes — pelo canal e pela consulta — e as duas
 * vias são legítimas. Uma linha conhecida só é substituída quando o carimbo de
 * tempo mudou (é assim que o alerta reconhecido atualiza); reescrever a mesma
 * versão a cada consulta apagaria o que a tela mudou localmente.
 */
export function mesclarPorId<T extends { id: string }>(
  atuais: readonly T[],
  chegadas: readonly T[],
  tempo: (item: T) => string,
  limite: number,
): { lista: T[]; novas: T[]; alteradas: T[] } {
  const porId = new Map<string, T>();
  for (const item of atuais) porId.set(item.id, item);
  const novas: T[] = [];
  const alteradas: T[] = [];
  const vistas = new Set<string>();
  for (const item of chegadas) {
    if (vistas.has(item.id)) continue;
    vistas.add(item.id);
    const antes = porId.get(item.id);
    if (!antes) {
      novas.push(item);
      porId.set(item.id, item);
    } else if (tempo(antes) !== tempo(item)) {
      alteradas.push(item);
      porId.set(item.id, item);
    }
  }
  const lista = [...porId.values()]
    .sort((a, b) => {
      const d = instante(tempo(b)) - instante(tempo(a));
      return Number.isNaN(d) ? 0 : d;
    })
    .slice(0, limite);
  return { lista, novas, alteradas };
}

/** Onde a próxima consulta começa: a linha mais nova conhecida, menos a folga. */
export function marcoDeConsulta<T>(
  itens: readonly T[],
  tempo: (item: T) => string,
  folgaMs: number,
): string | null {
  let max = Number.NEGATIVE_INFINITY;
  for (const item of itens) {
    const t = instante(tempo(item));
    if (t > max) max = t;
  }
  return Number.isFinite(max) ? new Date(max - folgaMs).toISOString() : null;
}

/**
 * A consulta achou linhas que o canal "conectado" deveria ter entregado?
 *
 * Só conta linha gravada depois de o canal conectar — a de antes nunca passaria
 * por ele — e mais velha que a tolerância, porque a recém-gravada ainda pode
 * estar a caminho. `novas` precisa ser só o que a tela não tinha: linha já
 * entregue pelo canal não prova nada contra ele.
 */
export function canalFicouMudo<T>(
  status: StatusTempoReal,
  novas: readonly T[],
  tempo: (item: T) => string,
  agoraMs: number,
  conectadoDesdeMs: number,
): boolean {
  if (status !== "conectado") return false;
  return novas.some((item) => {
    const t = instante(tempo(item));
    return t >= conectadoDesdeMs && agoraMs - t > TOLERANCIA_REALTIME_MS;
  });
}

const ROTULO: Record<StatusTempoReal, string> = {
  desligado: "",
  conectando: "conectando…",
  conectado: "ao vivo",
  caido: "sem tempo real",
  mudo: "sem tempo real",
};

export function rotuloTempoReal(status: StatusTempoReal): string {
  return ROTULO[status];
}

const segundos = (ms: number): string =>
  ms <= 0 ? "≈ 0 s" : `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;

export function descreverStatus(
  status: StatusTempoReal,
  canal: string,
  motivo: string | null,
): string | null {
  const consulta = `a tela consulta o banco a cada ${CONSULTA_SEM_CANAL_MS / 1000} s`;
  switch (status) {
    case "conectado":
    case "desligado":
      return null;
    case "conectando":
      return `conectando o canal de ${canal}`;
    case "caido":
      return `canal de ${canal} caiu${motivo ? ` (${motivo})` : ""} — ${consulta} enquanto reconecta`;
    case "mudo":
      return `o canal de ${canal} diz conectado, mas não entregou o que já está gravado — ${consulta}`;
  }
}

/** Texto do selo ao passar o mouse: o estado e o atraso medido no último pacote. */
export function explicarTempoReal(t: EstadoTempoReal): string {
  const partes = [
    t.status === "conectado"
      ? "Ao vivo pelo Realtime do Supabase."
      : `${t.detalhe ?? rotuloTempoReal(t.status)}.`,
  ];
  if (t.atrasoGravacaoMs !== null) {
    const via = t.via === "consulta" ? "achado pela consulta" : "entregue pelo canal";
    const medicao =
      t.atrasoMedicaoMs !== null
        ? ` e ${segundos(t.atrasoMedicaoMs)} depois de medido pela placa`
        : "";
    partes.push(
      `Último pacote ${via} ${segundos(t.atrasoGravacaoMs)} depois de gravado no banco${medicao}.`,
      "Atrasos medidos com o relógio deste computador.",
    );
  }
  return partes.join(" ");
}
