/**
 * Bloqueio remoto — o lado do servidor: ler e gravar o log na auditoria e
 * atender o rastreador na ingestão.
 *
 * Só roda no servidor (usa o cliente de serviço). A regra da ingestão vale
 * aqui também: nada disto pode derrubar um pacote de telemetria — qualquer
 * falha vira aviso no log e a ingestão segue como se não houvesse comando.
 */
import type { supabaseAdmin as Admin } from "@/integrations/supabase/client.server";
import {
  chaveTransicao,
  comandoEmCurso,
  ENTIDADE_AUDITORIA_BLOQUEIO,
  lerRegistro,
  reduzirComandos,
  TIPO_AUDITORIA_BLOQUEIO,
  ultimoComandoValido,
  type Comando,
  type RegistroComando,
} from "./bloqueio";

type Cliente = typeof Admin;

/** Registros de bloqueio de um equipamento, do mais novo para o mais velho. */
export async function lerLogBloqueio(
  admin: Cliente,
  equipamentoId: string,
  limite = 80,
): Promise<RegistroComando[]> {
  const { data, error } = await admin
    .from("auditoria")
    .select("saidas")
    .eq("tipo", TIPO_AUDITORIA_BLOQUEIO)
    .eq("entidade", ENTIDADE_AUDITORIA_BLOQUEIO)
    .eq("entidade_id", equipamentoId)
    .order("em", { ascending: false })
    .limit(limite);
  if (error) throw new Error(error.message);
  const registros: RegistroComando[] = [];
  for (const linha of data ?? []) {
    const r = lerRegistro(linha.saidas);
    if (r) registros.push(r);
  }
  return registros;
}

/**
 * Grava uma transição. Devolve false quando ela já existia (a chave é única
 * por comando e estado): reenvio do mesmo ack não duplica nada.
 */
export async function gravarTransicao(
  admin: Cliente,
  r: RegistroComando,
  resumo: string,
  perfil: string,
): Promise<boolean> {
  const { error } = await admin.from("auditoria").insert({
    ator: r.ator,
    perfil,
    tipo: TIPO_AUDITORIA_BLOQUEIO,
    entidade: ENTIDADE_AUDITORIA_BLOQUEIO,
    entidade_id: r.equipamentoId,
    resumo,
    saidas: r as never,
    chave: chaveTransicao(r.comandoId, r.estado),
  });
  if (!error) return true;
  if (/duplicate|unique|23505/i.test(error.message)) return false;
  throw new Error(error.message);
}

/** O que a resposta da ingestão leva para a placa. */
export interface ComandoEntregue {
  id: string;
  tipo: Comando["tipo"];
  criadoEm: string;
}

/**
 * Atende o rastreador num pacote: registra as confirmações que ele trouxe e
 * devolve o comando em curso para ir na resposta.
 *
 *  - `ack`: ids separados por vírgula (`cmd_ack=<id>[,<id>]`) — a placa
 *    executou esses comandos;
 *  - `estadoPlaca`: `bloqueio=1|0`, o estado do imobilizador como a placa o
 *    vê. Serve de confirmação quando a placa reporta o estado mas não o id.
 *
 * O comando em curso é reenviado a cada pacote até ser confirmado ou
 * cancelado: a placa pode ter perdido a resposta anterior.
 */
export async function atenderRastreador(opcoes: {
  admin: Cliente;
  deviceId: string;
  equipamentoId: string;
  ack?: string | undefined;
  estadoPlaca?: string | undefined;
}): Promise<{ comandos: ComandoEntregue[] }> {
  const { admin, deviceId, equipamentoId } = opcoes;
  try {
    let comandos = reduzirComandos(await lerLogBloqueio(admin, equipamentoId));
    if (!comandos.length) return { comandos: [] };
    const agora = new Date().toISOString();

    const confirmar = async (c: Comando, detalhe: string) => {
      await gravarTransicao(
        admin,
        { ...registroBase(c), estado: "confirmado", em: agora, ator: "rastreador", detalhe },
        `${c.tipo === "desligar" ? "Desligamento" : "Religamento"} confirmado pelo rastreador ${deviceId}`,
        "rastreador",
      );
    };

    // Confirmações explícitas, por id.
    const ids = new Set(
      (opcoes.ack ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    for (const c of comandos) {
      if (!ids.has(c.comandoId)) continue;
      if (c.estado === "pendente" || c.estado === "entregue") {
        await confirmar(c, `cmd_ack recebido no pacote de ${agora}`);
      }
    }
    // Confirmação pelo estado: a placa diz "bloqueio=1" e o comando entregue era desligar.
    const estadoPlaca = opcoes.estadoPlaca;
    if (estadoPlaca === "1" || estadoPlaca === "0") {
      const ultimo = ultimoComandoValido(comandos);
      if (
        ultimo &&
        ultimo.estado === "entregue" &&
        !ids.has(ultimo.comandoId) &&
        ((estadoPlaca === "1" && ultimo.tipo === "desligar") ||
          (estadoPlaca === "0" && ultimo.tipo === "ligar"))
      ) {
        await confirmar(ultimo, `a placa reportou bloqueio=${estadoPlaca}`);
      }
    }
    if (ids.size || estadoPlaca === "1" || estadoPlaca === "0") {
      comandos = reduzirComandos(await lerLogBloqueio(admin, equipamentoId));
    }

    // O comando em curso vai na resposta; se é a primeira vez, vira "entregue".
    const emCurso = comandoEmCurso(comandos);
    if (!emCurso) return { comandos: [] };
    if (emCurso.estado === "pendente") {
      await gravarTransicao(
        admin,
        {
          ...registroBase(emCurso),
          estado: "entregue",
          em: agora,
          ator: "sistema",
          detalhe: `entregue na resposta do pacote de ${deviceId}`,
        },
        `Comando "${emCurso.tipo}" entregue ao rastreador ${deviceId}`,
        "sistema",
      );
    }
    return {
      comandos: [{ id: emCurso.comandoId, tipo: emCurso.tipo, criadoEm: emCurso.criadoEm }],
    };
  } catch (e) {
    console.warn("[bloqueio] comandos indisponíveis neste pacote:", e);
    return { comandos: [] };
  }
}

/** Os campos fixos de um comando, para gravar a próxima transição. */
export function registroBase(
  c: Comando,
): Pick<RegistroComando, "comandoId" | "equipamentoId" | "deviceId" | "fazendaId" | "tipo"> {
  return {
    comandoId: c.comandoId,
    equipamentoId: c.equipamentoId,
    deviceId: c.deviceId,
    fazendaId: c.fazendaId,
    tipo: c.tipo,
  };
}
