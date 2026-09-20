/**
 * O chat com a IA: o contexto que o modelo recebe e as regras que ele segue.
 *
 * "RESPONDE SÓ COM O QUE O USUÁRIO TEM ACESSO" NÃO É UMA INSTRUÇÃO AO MODELO
 * É uma propriedade do contexto: ele é montado no servidor a partir do escopo
 * real do usuário (`escopo.server.ts`) — só as fazendas, máquinas, alertas e
 * bloqueios que a conta enxerga entram no texto. O que não está no contexto o
 * modelo não tem de onde tirar; e a instrução de sistema manda que ele diga
 * isso em vez de especular. Um usuário do cliente A perguntando pela fazenda
 * do cliente B recebe "não está entre as unidades que a sua conta enxerga",
 * porque para o modelo essa fazenda não existe.
 *
 * O contexto é REMONTADO a cada mensagem, com o último pacote de cada
 * máquina e os alertas mais novos: é isso que faz o chat ser "em tempo real"
 * sem streaming nenhum — a resposta é sempre sobre o agora.
 */
import type { supabaseAdmin as Admin } from "@/integrations/supabase/client.server";
import type { EscopoServidor } from "./escopo.server";
import { reduzirComandos, ROTULO_SITUACAO, situacaoDe } from "./bloqueio";
import { lerLogBloqueio } from "./bloqueio.server";
import { contextoParaTela, umidadesParaTela } from "./alertas-texto";

type Cliente = typeof Admin;

/** Janela de "online": a mesma do motor (`minutosOffline`). */
const MINUTOS_ONLINE = 15;
/** Teto do contexto em caracteres — acima disto as listas são cortadas, com aviso. */
const TETO_CONTEXTO = 26_000;

export const SISTEMA_CHAT =
  "Você é o assistente operacional da plataforma Agro Risco (Sompo Seguros): proteção de " +
  "equipamentos agrícolas segurados — tratores, colheitadeiras, pulverizadores — com telemetria " +
  "de campo, score de risco de 0 a 100 e alertas. Responda sempre em português do Brasil.\n\n" +
  "REGRAS, NESTA ORDEM:\n" +
  "1. Responda SOMENTE com base no CONTEXTO abaixo. Ele contém tudo o que este usuário tem " +
  "permissão de ver, atualizado agora. Nada fora dele existe para você.\n" +
  "2. Se perguntarem por uma unidade, máquina, cliente, condutor ou alerta que NÃO está no " +
  "contexto, responda que isso não está entre as unidades que a conta enxerga (ou que não consta " +
  "no cadastro). Não especule, não invente, não sugira que existe em outro lugar, não peça mais " +
  "detalhes para tentar adivinhar.\n" +
  "3. Nunca invente número, coordenada, nome, horário ou valor. Some, conte, ordene e priorize " +
  "apenas com o que está no contexto.\n" +
  "4. Quando um dado for simulado, degradado, aproximado ou antigo, diga isso.\n" +
  "5. Seja direto e operacional: o que está acontecendo, o que importa mais, o que fazer " +
  "primeiro. Listas curtas ajudam; sem tabelas, sem títulos, sem markdown pesado. Até cerca de " +
  "180 palavras, salvo quando pedirem um resumo completo ou uma lista inteira.\n" +
  "6. Você não executa ações. Desligar máquina, reconhecer alerta, cadastrar: explique em que " +
  "tela isso é feito (ficha do equipamento, /alertas, /fazendas) e pare aí.\n" +
  "7. Não é laudo técnico nem estimativa atuarial; não prometa cobertura de seguro.";

function dataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "sem data";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "sem data";
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function haQuanto(iso: string | null | undefined, agora: number): string {
  if (!iso) return "nunca";
  const min = Math.round((agora - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return "?";
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 48 * 60) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} d`;
}

const n1 = (v: number | null | undefined, sufixo = "") =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v.toFixed(1)}${sufixo}`;
const n0 = (v: number | null | undefined, sufixo = "") =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${Math.round(v)}${sufixo}`;

/** Monta o contexto do usuário — só o que ele enxerga, no estado de agora. */
export async function montarContextoDoUsuario(
  admin: Cliente,
  escopo: EscopoServidor,
): Promise<string> {
  const agora = Date.now();
  const ids = escopo.fazendaIds;
  const linhas: string[] = [];
  const avisos: string[] = [];

  linhas.push(
    `AGORA: ${new Date(agora).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })} (horário de Brasília)`,
  );
  linhas.push(
    `USUÁRIO: ${escopo.nome || escopo.email || escopo.userId} · papéis: ${escopo.papeis.join(", ") || "nenhum"} · ` +
      (escopo.veTudo
        ? "escopo: a carteira inteira da seguradora"
        : `escopo: ${ids.length} unidade(s) do(s) cliente(s) da conta`),
  );

  if (!ids.length) {
    linhas.push(
      "UNIDADES: nenhuma. Esta conta não tem fazenda no escopo — não há dado para consultar.",
    );
    return linhas.join("\n");
  }

  const [{ data: fazendas }, { data: clientes }, { data: equipamentos }, { data: dispositivos }] =
    await Promise.all([
      admin.from("fazendas").select("*").in("id", ids),
      admin.from("clientes").select("id, nome, apolice, segmento").in("id", escopo.clienteIds),
      admin.from("equipamentos").select("*").eq("ativo", true).in("fazenda_id", ids),
      admin
        .from("dispositivos_campo")
        .select("device_id, equipamento_id, fazenda_id, ultimo_contato, firmware, ativo")
        .in("fazenda_id", ids),
    ]);

  const nomeCliente = new Map((clientes ?? []).map((c) => [c.id, c.nome]));
  const nomeFazenda = new Map((fazendas ?? []).map((f) => [f.id, f.nome]));
  const eqs = equipamentos ?? [];
  const nomeEq = new Map(eqs.map((e) => [e.id, e.nome]));
  const disps = (dispositivos ?? []).filter((d) => d.ativo);
  const deviceIds = disps.map((d) => d.device_id);

  // Último pacote por dispositivo (as 800 linhas mais recentes bastam para
  // dezenas de máquinas; o que ficar de fora aparece como "sem pacote recente").
  const { data: eventos } = deviceIds.length
    ? await admin
        .from("eventos_telemetria")
        // Literal único de propósito: o tipo do resultado é inferido do texto
        // do select, e uma concatenação vira `string` e perde as colunas.
        .select(
          "device_id, equipamento_id, recebido_em, medido_em, lat, lon, velocidade_kmh, score, faixa, temperatura_motor_c, inclinacao_graus, rpm_motor, fix_valido, posicao_fallback, perfil, codigo_falha_can, nivel_combustivel_pct, bruto",
        )
        .in("device_id", deviceIds)
        .order("recebido_em", { ascending: false })
        .limit(800)
    : { data: [] };
  type Evento = NonNullable<typeof eventos>[number];
  const ultimo = new Map<string, Evento>();
  for (const ev of eventos ?? []) if (!ultimo.has(ev.device_id)) ultimo.set(ev.device_id, ev);

  const { data: alertas } = await admin
    .from("alertas_campo")
    .select(
      "id, titulo, severidade, estado, eixo, equipamento_id, fazenda_id, criado_em, contexto, recomendacao, classificacao",
    )
    .in("fazenda_id", ids)
    .order("criado_em", { ascending: false })
    .limit(60);

  /* ---- clientes e unidades ---- */
  if (escopo.veTudo || (clientes ?? []).length > 1) {
    linhas.push(`CLIENTES (${(clientes ?? []).length}):`);
    for (const c of clientes ?? [])
      linhas.push(`- ${c.nome} · apólice ${c.apolice} · ${c.segmento}`);
  } else if ((clientes ?? []).length === 1) {
    const c = (clientes ?? [])[0]!;
    linhas.push(`CLIENTE DA CONTA: ${c.nome} · apólice ${c.apolice}`);
  }

  const abertos = (alertas ?? []).filter((a) =>
    ["novo", "reconhecido", "em_tratativa"].includes(a.estado),
  );
  linhas.push(`UNIDADES (${(fazendas ?? []).length}):`);
  for (const f of fazendas ?? []) {
    const maquinas = eqs.filter((e) => e.fazenda_id === f.id).length;
    const abertosF = abertos.filter((a) => a.fazenda_id === f.id).length;
    linhas.push(
      `- ${f.nome} · ${f.municipio}/${f.uf} · ${n0(f.area_ha)} ha · cliente ${nomeCliente.get(f.cliente_id) ?? "?"} · ` +
        `sede ${f.lat.toFixed(4)},${f.lon.toFixed(4)} · ${maquinas} máquina(s) · ${abertosF} alerta(s) aberto(s)`,
    );
  }

  /* ---- máquinas, com o último pacote e o bloqueio ---- */
  const bloqueios = new Map<string, string>();
  for (const e of eqs) {
    try {
      const comandos = reduzirComandos(await lerLogBloqueio(admin, e.id, 30));
      if (comandos.length) bloqueios.set(e.id, ROTULO_SITUACAO[situacaoDe(comandos).situacao]);
    } catch {
      /* bloqueio indisponível: a máquina aparece sem esse dado */
    }
  }

  let critico = 0;
  let alto = 0;
  let moderado = 0;
  let baixo = 0;
  let online = 0;
  let semContato = 0;
  const linhasMaq: string[] = [];
  const ordenados = [...eqs].sort((a, b) => {
    const ea = ultimo.get(disps.find((d) => d.equipamento_id === a.id)?.device_id ?? "");
    const eb = ultimo.get(disps.find((d) => d.equipamento_id === b.id)?.device_id ?? "");
    return (eb?.score ?? -1) - (ea?.score ?? -1);
  });
  for (const e of ordenados) {
    const disp = disps.find((d) => d.equipamento_id === e.id);
    const ev = disp ? ultimo.get(disp.device_id) : undefined;
    const cabeca = `- ${e.nome} (${e.tipo} ${e.modelo}${e.ano ? " " + e.ano : ""}) · unidade ${nomeFazenda.get(e.fazenda_id) ?? "?"} · condutor ${e.condutor || "—"}`;
    if (!disp) {
      linhasMaq.push(`${cabeca} · sem rastreador ligado`);
      continue;
    }
    if (!ev) {
      linhasMaq.push(`${cabeca} · rastreador ${disp.device_id} sem pacote recente`);
      semContato++;
      continue;
    }
    const recebido = new Date(ev.recebido_em).getTime();
    const estaOnline = agora - recebido <= MINUTOS_ONLINE * 60000;
    if (estaOnline) online++;
    else semContato++;
    switch (ev.faixa) {
      case "critico":
        critico++;
        break;
      case "alto":
        alto++;
        break;
      case "moderado":
        moderado++;
        break;
      default:
        baixo++;
    }
    const bruto = (ev.bruto ?? {}) as Record<string, unknown>;
    const simulado =
      ev.perfil === "simulator" || bruto["origem"] === "simulado" || ev.perfil === "bancada";
    const posicao = ev.posicao_fallback
      ? "posição aproximada (sede da unidade, sem GPS)"
      : ev.lat !== null && ev.lon !== null
        ? `posição ${ev.lat.toFixed(4)},${ev.lon.toFixed(4)}${ev.fix_valido ? "" : " (fix inválido)"}`
        : "sem posição";
    const partes = [
      cabeca,
      `rastreador ${disp.device_id}`,
      `último pacote ${dataHoraBR(ev.recebido_em)} (${haQuanto(ev.recebido_em, agora)}, ${estaOnline ? "online" : "sem contato"})`,
      `score ${n0(ev.score)} ${ev.faixa ?? "—"}`,
      `vel ${n1(ev.velocidade_kmh, " km/h")}`,
      `motor ${n0(ev.temperatura_motor_c, " °C")}`,
      `inclinação ${n0(ev.inclinacao_graus, "°")}`,
      `rpm ${n0(ev.rpm_motor)}`,
      posicao,
      simulado ? "dado SIMULADO" : "dado de campo",
    ];
    if (ev.codigo_falha_can) partes.push(`falha ECU ${ev.codigo_falha_can}`);
    if (ev.nivel_combustivel_pct !== null)
      partes.push(`combustível ${n0(ev.nivel_combustivel_pct, "%")}`);
    const b = bloqueios.get(e.id);
    if (b) partes.push(`bloqueio remoto: ${b}`);
    linhasMaq.push(partes.join(" · "));
  }
  linhas.push(
    `MÁQUINAS (${eqs.length}; ordenadas do maior para o menor score): ${online} online, ${semContato} sem contato · ` +
      `faixas: ${critico} crítico, ${alto} alto, ${moderado} moderado, ${baixo} baixo`,
  );
  linhas.push(...linhasMaq);

  /* ---- alertas ---- */
  const lista = (alertas ?? []).slice(0, 40);
  linhas.push(
    `ALERTAS (${abertos.length} aberto(s) de ${(alertas ?? []).length} recentes; do mais novo ao mais velho; ` +
      `"aberto" = novo, reconhecido ou em tratativa):`,
  );
  for (const a of lista) {
    // O mesmo texto que as telas mostram: umidade com a origem, sem "água N m".
    const t = umidadesParaTela(a.titulo, contextoParaTela(a.contexto ?? ""));
    linhas.push(
      `- ${dataHoraBR(a.criado_em)} · ${a.severidade.toUpperCase()} · ${a.estado}${a.classificacao ? "/" + a.classificacao : ""} · ` +
        `${nomeEq.get(a.equipamento_id) ?? "máquina"} (${nomeFazenda.get(a.fazenda_id) ?? "unidade"}) · ${t.titulo}` +
        (t.contexto ? ` · ${t.contexto.slice(0, 160)}` : "") +
        (a.recomendacao ? ` · recomendação: ${a.recomendacao.slice(0, 140)}` : ""),
    );
  }

  let texto = linhas.join("\n");
  if (texto.length > TETO_CONTEXTO) {
    avisos.push(
      "O contexto foi cortado por tamanho: as máquinas de menor score e os alertas mais antigos ficaram de fora.",
    );
    texto = texto.slice(0, TETO_CONTEXTO);
  }
  if (avisos.length) texto += "\nAVISOS: " + avisos.join(" ");
  return "CONTEXTO (tudo o que este usuário pode ver, agora):\n" + texto;
}
