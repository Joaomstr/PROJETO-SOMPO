/**
 * Reconciliação frota ↔ telemetria para o gêmeo digital.
 *
 * Esta é a camada honesta do /gemeo, e é de propósito que ela não conhece
 * three.js: recebe o catálogo real (equipamentos da unidade) e o estado por
 * equipamento que o motor já derivou da telemetria do Supabase, e devolve duas
 * listas separadas —
 *
 *   - `comPosicao`: equipamentos cuja posição foi MEDIDA e chegou num pacote;
 *   - `semPosicao`: equipamentos que existem no cadastro mas cuja posição o
 *     sistema não conhece, cada um com o motivo.
 *
 * A separação é a regra dura do projeto posta em código: posição não medida
 * nunca vira posição desenhada. Um equipamento sem pacote não aparece no campo;
 * um pacote em fallback (o servidor carimbou a sede porque o rastreador não
 * tinha fix) também não, porque "a sede" é o que o servidor sabe da FAZENDA, não
 * o que ele sabe da MÁQUINA. Frota vazia continua sendo frota vazia.
 */
import { latLonParaLocal } from "@/dominio/campo3d/sensores";
import { limitarAoCampo, METADE } from "@/dominio/campo3d/terreno";
import type { Equipamento, EstadoEquipamento, Fazenda, OrigemDado } from "@/dominio/tipos";
import type { IdMaquina } from "../fazenda/maquinas";

/* ------------------------------------------------------------------ */
/* Ponto de extensão: modelo 3D por tipo de equipamento                */
/* ------------------------------------------------------------------ */

/**
 * PONTO DE EXTENSÃO — de `Equipamento["tipo"]` para o id do catálogo de
 * máquinas (`src/simulador/fazenda/maquinas.ts`).
 *
 * Hoje TODOS apontam para `trator` de propósito: os outros modelos do catálogo
 * (`colheitadeira`, `pulverizador`, `carregadeira`) foram desenhados para o
 * simulador dirigível, com centro de gravidade e porte próprios, e ainda não
 * foram conferidos como representação de frota remota. Enquanto isso, uma
 * máquina genérica igual para todos é mais honesta do que uma colheitadeira
 * desenhada em cima de um dado que só diz "colheitadeira" no cadastro.
 *
 * Quando houver modelo por tipo, o trabalho é trocar os valores DESTE mapa —
 * nada mais no /gemeo precisa mudar, porque a cena só conhece o id.
 */
export const MODELO_POR_TIPO: Record<Equipamento["tipo"], IdMaquina> = {
  trator: "trator",
  colheitadeira: "trator",
  pulverizador: "trator",
  carreta: "trator",
};

/* ------------------------------------------------------------------ */
/* Formas                                                              */
/* ------------------------------------------------------------------ */

/** Motivo pelo qual a posição de um equipamento não é conhecida. */
export type MotivoSemPosicao =
  "sem_sede" | "sem_telemetria" | "pacote_sem_coordenada" | "posicao_fallback";

export const TEXTO_SEM_POSICAO: Record<MotivoSemPosicao, string> = {
  sem_sede: "Unidade sem latitude/longitude da sede cadastrada — não há âncora para o campo.",
  sem_telemetria: "Nenhum pacote de telemetria recebido deste equipamento.",
  pacote_sem_coordenada: "O último pacote chegou sem coordenada GNSS.",
  posicao_fallback:
    "Posição em fallback: o pacote veio sem fix e o servidor carimbou a sede da fazenda. " +
    "Isso localiza a unidade, não a máquina — por isso ela não é desenhada no campo.",
};

/** Um equipamento cadastrado cuja posição o sistema não conhece. */
export interface EquipamentoSemPosicao {
  equipamentoId: string;
  nome: string;
  tipo: Equipamento["tipo"];
  /** deviceId do rastreador ligado, quando há um. */
  deviceId: string | null;
  motivo: MotivoSemPosicao;
  detalhe: string;
}

/**
 * O que a cena precisa saber de uma máquina para colocá-la no campo.
 *
 * É tudo dado MEDIDO (ou derivado de dado medido por conversão determinística):
 * nada aqui é suavizado, arredondado para a estética nem preenchido por padrão.
 * A suavização entre pacotes acontece depois, na camada visual, e é declarada
 * como tal.
 */
export interface MaquinaRemota {
  equipamentoId: string;
  nome: string;
  tipo: Equipamento["tipo"];
  /** Id do catálogo de máquinas — resolvido por `MODELO_POR_TIPO`. */
  idModelo: IdMaquina;
  deviceId: string;
  /** Coordenadas do pacote, guardadas para a tela poder mostrar o dado cru. */
  lat: number;
  lon: number;
  /** Posição no campo local, em metros, com origem no centro. +z = norte, +x = leste. */
  x: number;
  z: number;
  /** true quando o pacote caiu fora dos 800 m do campo modelado e foi encostado na borda. */
  foraDoCampo: boolean;
  /** Rumo do pacote em radianos, para girar a máquina em torno de Y. */
  rumoRad: number;
  velocidadeKmh: number;
  origem: OrigemDado;
  /** Espelha `Telemetria.simulado` — é o que separa demonstração de campo. */
  simulado: boolean;
  online: boolean;
  medidoEm: string;
  ultimoContato: string;
  score: number;
  faixa: EstadoEquipamento["avaliacao"]["faixa"];
}

export interface FrotaGemeo {
  /** Sede da unidade selecionada: a âncora lat/lon do campo local. */
  sede: { fazendaId: string; nome: string; lat: number; lon: number } | null;
  comPosicao: MaquinaRemota[];
  semPosicao: EquipamentoSemPosicao[];
}

export interface EntradaFrota {
  fazendaId: string;
  fazendas: Fazenda[];
  equipamentos: Equipamento[];
  estados: EstadoEquipamento[];
  /**
   * Âncora do campo local, quando não é a sede cadastrada.
   *
   * Uma cena pré-montada (`cena-pronta.ts`) tem centro próprio: relevo, ruas e
   * prédios foram projetados a partir DELE. Projetar a frota a partir da sede
   * poria o carro tantos metros fora da rua quantos a sede estiver fora do
   * centro da cena. Ausente, a sede continua sendo a âncora, como sempre.
   */
  centro?: { lat: number; lon: number } | null;
}

/* ------------------------------------------------------------------ */
/* Reconciliação                                                       */
/* ------------------------------------------------------------------ */

/**
 * Liga equipamento → dispositivo → telemetria mais recente e devolve as poses.
 *
 * O elo equipamento↔dispositivo já vem resolvido: `EstadoEquipamento` é
 * produzido pelo motor agrupando `eventos_telemetria` por `device_id` e
 * casando com `dispositivos_campo.equipamento_id`. Refazer esse casamento aqui
 * criaria uma segunda verdade sobre quem é quem.
 */
export function montarFrotaGemeo(entrada: EntradaFrota): FrotaGemeo {
  const { fazendaId, fazendas, equipamentos, estados } = entrada;
  const fazenda = fazendas.find((f) => f.id === fazendaId) ?? null;
  const daUnidade = equipamentos.filter((e) => e.fazendaId === fazendaId);

  const semPosicao: EquipamentoSemPosicao[] = [];
  const comPosicao: MaquinaRemota[] = [];

  // Sem coordenada de sede não há como converter lat/lon em metros de campo:
  // toda a frota fica sem posição, e a tela diz exatamente por quê.
  const ancora = entrada.centro ?? (fazenda ? { lat: fazenda.lat, lon: fazenda.lon } : null);
  const temSede =
    !!ancora &&
    Number.isFinite(ancora.lat) &&
    Number.isFinite(ancora.lon) &&
    !(ancora.lat === 0 && ancora.lon === 0);

  for (const eq of daUnidade) {
    const estado = estados.find((s) => s.equipamentoId === eq.id) ?? null;
    const deviceId = estado?.deviceId ?? null;

    if (!temSede) {
      semPosicao.push(cair(eq, deviceId, "sem_sede"));
      continue;
    }
    if (!estado) {
      semPosicao.push(cair(eq, null, "sem_telemetria"));
      continue;
    }

    const tel = estado.telemetria;
    if (tel.posicaoFallback) {
      semPosicao.push(cair(eq, deviceId, "posicao_fallback"));
      continue;
    }
    if (
      !Number.isFinite(tel.lat) ||
      !Number.isFinite(tel.lon) ||
      (tel.lat === 0 && tel.lon === 0)
    ) {
      semPosicao.push(cair(eq, deviceId, "pacote_sem_coordenada"));
      continue;
    }

    const bruto = latLonParaLocal(tel.lat, tel.lon, ancora!.lat, ancora!.lon);
    const foraDoCampo = Math.abs(bruto.x) > METADE || Math.abs(bruto.z) > METADE;

    comPosicao.push({
      equipamentoId: eq.id,
      nome: eq.nome,
      tipo: eq.tipo,
      idModelo: MODELO_POR_TIPO[eq.tipo] ?? "trator",
      deviceId: estado.deviceId,
      lat: tel.lat,
      lon: tel.lon,
      // Encostar na borda é uma escolha visível, não um disfarce: `foraDoCampo`
      // vai junto e a tela mostra o selo.
      x: limitarAoCampo(bruto.x),
      z: limitarAoCampo(bruto.z),
      foraDoCampo,
      rumoRad: (((tel.rumo % 360) + 360) % 360) * (Math.PI / 180),
      velocidadeKmh: tel.velocidadeKmh,
      origem: tel.origem,
      simulado: tel.simulado,
      online: estado.online,
      medidoEm: tel.timestamp,
      ultimoContato: estado.ultimoContato,
      score: estado.avaliacao.score,
      faixa: estado.avaliacao.faixa,
    });
  }

  comPosicao.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  semPosicao.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return {
    sede:
      temSede && fazenda
        ? { fazendaId: fazenda.id, nome: fazenda.nome, lat: fazenda.lat, lon: fazenda.lon }
        : null,
    comPosicao,
    semPosicao,
  };
}

function cair(
  eq: Equipamento,
  deviceId: string | null,
  motivo: MotivoSemPosicao,
): EquipamentoSemPosicao {
  return {
    equipamentoId: eq.id,
    nome: eq.nome,
    tipo: eq.tipo,
    deviceId,
    motivo,
    detalhe: TEXTO_SEM_POSICAO[motivo],
  };
}
