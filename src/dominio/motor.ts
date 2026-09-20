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
import { lentesDe } from "./escopo";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { obterClima } from "./ambiente.functions";
import { POLITICAS_PADRAO, VERSAO_MODELO } from "./constantes";
import { avaliar, distanciaPoligono, MECANICAS_NEUTRAS } from "./risco";
import { gerarAcoesProativas, resumirOperacao, tendenciaDe, type ResumoIA } from "./ia";
import { umidadesParaTela } from "./alertas-texto";
import {
  FOLGA_CONSULTA_MS,
  TEMPO_REAL_INICIAL,
  canalFicouMudo,
  combinarStatus,
  descreverStatus,
  esperaReassinatura,
  intervaloConsulta,
  marcoDeConsulta,
  mesclarPorId,
  statusDoCanal,
  type EstadoTempoReal,
  type StatusTempoReal,
} from "./tempo-real";
import { diagnosticarPlaca, ultimoPacoteFisico } from "./saude-placa";
import type {
  AcaoIA,
  Alerta,
  Cliente,
  Dispositivo,
  Equipamento,
  EstadoEquipamento,
  Fazenda,
  Features,
  FeaturesMecanicas,
  FonteAmbiental,
  Geofence,
  Perfil,
  Politicas,
  RegistroAuditoria,
  Severidade,
  Telemetria,
  Usuario,
} from "./tipos";

export interface Ambiente {
  fazendaId: string;
  precipitacao1hMm: number;
  precipitacao24hMm: number;
  umidadeSoloPct: number;
  ventoKmh: number;
  temperaturaC: number;
  fonte: FonteAmbiental;
  degradado: boolean;
}

export interface Sessao {
  usuario: Usuario;
  /** Lente de visualização atual (pode ser trocada pelo superadmin sem novo login). */
  perfil: Perfil;
  clienteId?: string;
  fazendaId: string;
  em: string;
  /** true apenas para a sessão autenticada via Supabase Auth — a única que o servidor reconhece. */
  real: boolean;
  /** "supabase" = JWT real; "local" = credencial de /acesso-local (só interface). */
  origem?: "supabase" | "local";
  authUserId?: string;
}

export interface CatalogoReal {
  clientes: Cliente[];
  fazendas: Fazenda[];
  equipamentos: Equipamento[];
  dispositivos: Dispositivo[];
  geofences: Geofence[];
}

const CATALOGO_VAZIO: CatalogoReal = {
  clientes: [],
  fazendas: [],
  equipamentos: [],
  dispositivos: [],
  geofences: [],
};

export interface EstadoApp {
  pronto: boolean;
  /** true enquanto a carga inicial (ou uma recarga) do banco está em andamento. */
  carregando: boolean;
  /** Falha da última carga — a interface mostra em vez de fingir frota vazia. */
  erroCarga: string | null;
  /**
   * Se a tela está recebendo o banco ao vivo. Sem isto, canal Realtime caído
   * deixava a carga inicial passar por presente — ver `tempo-real.ts`.
   */
  tempoReal: EstadoTempoReal;
  sessao: Sessao | null;
  politicas: Politicas;
  ambientes: Record<string, Ambiente>;
  catalogo: CatalogoReal;
  estados: EstadoEquipamento[];
  alertas: Alerta[];
  acoesIA: AcaoIA[];
  auditoria: RegistroAuditoria[];
  telemetriaRecente: Telemetria[];
  resumoIA: ResumoIA | null;
  checkins: Array<{
    id: string;
    em: string;
    equipamentoId: string;
    condutor: string;
    acao: string;
    observacao: string;
  }>;
  integracoes: Array<{
    nome: string;
    status: "ok" | "degradado" | "indisponivel";
    detalhe: string;
    em: string;
  }>;
  configMapa: { tileUrl: string; atribuicao: string; osrmUrl: string };
}

const CHAVE_PERSIST = "sompo.risco.sessao.v2";

/**
 * Há uma sessão salva neste navegador? Lê o storage direto, sem depender de o
 * motor já tê-la restaurado — é o que permite ao portal decidir "sem sessão,
 * volta para a entrada" antes do primeiro efeito do provedor rodar, sem
 * expulsar quem está logado. `sair()` persiste `sessao: null`, então depois
 * de sair a resposta volta a ser `false`.
 */
export function temSessaoSalva(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    const raw = localStorage.getItem(CHAVE_PERSIST);
    if (!raw) return false;
    return Boolean((JSON.parse(raw) as { sessao?: unknown }).sessao);
  } catch {
    return false;
  }
}
let contadorId = 0;
const novoId = (p: string) => `${p}-${Date.now().toString(36)}${(contadorId++).toString(36)}`;

type LinhaTelemetria = Tables<"eventos_telemetria">;
type LinhaAlerta = Tables<"alertas_campo">;

/** Quantos pacotes por dispositivo entram no histórico de score. */
const HISTORICO_POR_DISPOSITIVO = 48;
/** Total de linhas de telemetria buscadas na carga (todas as máquinas somadas). */
const LIMITE_TELEMETRIA = 600;
/** Linhas por consulta de reserva: sobra para a folga de 15 s com a frota inteira mandando. */
const LIMITE_CONSULTA = 200;

type NomeCanal = "telemetria" | "alertas";
const NOMES_CANAIS: readonly NomeCanal[] = ["telemetria", "alertas"];

function paraTelemetria(l: LinhaTelemetria): Telemetria {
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
    imuAccelG: [Number(l.accel_x_g ?? 0), Number(l.accel_y_g ?? 0), Number(l.accel_z_g ?? 1)],
    imuGyroDps: [0, 0, 0],
    rssiWifi: l.rssi_wifi ?? 0,
    tensaoAlimentacaoV: Number(l.bateria_v ?? 0),
    firmware: l.firmware ?? "",
    origem,
    simulado: origem === "simulado",
  };
}

/**
 * Troca o UUID do equipamento pelo nome no título do alerta. A ingestão gravava
 * `${equipamentoId} em risco…`, e na tela ninguém sabia de qual máquina era. O
 * servidor já grava o nome; isto conserta os alertas antigos, que seguem no banco.
 */
function comNomeDoEquipamento(alerta: Alerta, equipamentos: readonly Equipamento[]): Alerta {
  if (!alerta.equipamentoId || !alerta.titulo.includes(alerta.equipamentoId)) return alerta;
  const nome = equipamentos.find((e) => e.id === alerta.equipamentoId)?.nome;
  return nome
    ? { ...alerta, titulo: alerta.titulo.split(alerta.equipamentoId).join(nome) }
    : alerta;
}

function paraAlerta(l: LinhaAlerta): Alerta {
  const sev: Severidade =
    l.severidade === "critico" || l.severidade === "alto" || l.severidade === "info"
      ? l.severidade
      : "atencao";
  // Alertas antigos guardam o nome da umidade da época em que nasceram; todas
  // as telas leem daqui, então a origem ("clima" ou "placa") entra aqui.
  const texto = umidadesParaTela(l.titulo, l.contexto);
  const alerta: Alerta = {
    id: l.id,
    equipamentoId: l.equipamento_id,
    fazendaId: l.fazenda_id,
    eixo: l.eixo,
    criadoEm: l.criado_em,
    atualizadoEm: l.atualizado_em,
    severidade: sev,
    titulo: texto.titulo,
    contexto: texto.contexto,
    recomendacao: l.recomendacao,
    avaliacaoId: "",
    estado: (l.estado as Alerta["estado"]) ?? "novo",
    origem: l.origem === "simulado" ? "simulado" : l.origem === "degradado" ? "degradado" : "real",
    degradado: l.degradado,
    linhaTempo: [
      { em: l.criado_em, texto: "Alerta aberto pela ingestão de telemetria", ator: "sistema" },
    ],
  };
  if (l.classificacao) {
    alerta.classificacao = l.classificacao as NonNullable<Alerta["classificacao"]>;
  }
  return alerta;
}

export class Motor {
  estado: EstadoApp;
  private ouvintes = new Set<() => void>();
  private linhasTelemetria: LinhaTelemetria[] = [];
  private canais: Record<NomeCanal, ReturnType<typeof supabase.channel> | null> = {
    telemetria: null,
    alertas: null,
  };
  private statusCanais: Record<NomeCanal, StatusTempoReal> = {
    telemetria: "desligado",
    alertas: "desligado",
  };
  private detalheCanais: Record<NomeCanal, string | null> = { telemetria: null, alertas: null };
  private conectadoDesde: Record<NomeCanal, number> = { telemetria: 0, alertas: 0 };
  private tentativasCanal: Record<NomeCanal, number> = { telemetria: 0, alertas: 0 };
  private timerReassinar: Record<NomeCanal, ReturnType<typeof setTimeout> | null> = {
    telemetria: null,
    alertas: null,
  };
  private timerConsulta: ReturnType<typeof setTimeout> | null = null;
  private desligando = false;
  private ouvindoVisibilidade = false;
  private ouvintesAlerta = new Set<(alerta: Alerta) => void>();
  private timerClima: ReturnType<typeof setInterval> | null = null;
  private recalcAgendado: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.estado = {
      pronto: false,
      carregando: false,
      erroCarga: null,
      tempoReal: TEMPO_REAL_INICIAL,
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
        osrmUrl: "https://router.project-osrm.org",
      },
    };
  }

  /* ---------- assinatura (useSyncExternalStore) ---------- */
  subscribe = (fn: () => void) => {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  };
  getSnapshot = () => this.estado;

  /** Cada alerta que a tela ainda não conhecia, venha pelo canal ou pela consulta. */
  aoNovoAlerta = (avisar: (alerta: Alerta) => void) => {
    this.ouvintesAlerta.add(avisar);
    return () => {
      this.ouvintesAlerta.delete(avisar);
    };
  };
  private emitir() {
    this.estado = { ...this.estado };
    this.ouvintes.forEach((f) => f());
  }

  /* ---------- sessão ---------- */
  entrar(
    usuario: Usuario,
    opts?: { fazendaId?: string; real?: boolean; authUserId?: string; origem?: Sessao["origem"] },
  ) {
    const fid = opts?.fazendaId ?? usuario.fazendasPermitidas[0] ?? "";
    const origem = opts?.origem ?? (opts?.real ? "supabase" : "local");
    this.estado.sessao = {
      usuario,
      perfil: usuario.perfil,
      fazendaId: fid,
      em: new Date().toISOString(),
      real: opts?.real ?? false,
      origem,
      ...(opts?.authUserId ? { authUserId: opts.authUserId } : {}),
    };
    this.persistir();
    this.emitir();
    if (this.estado.sessao.real) void this.carregarTudo();
  }

  definirPerfilVisualizacao(perfil: Perfil) {
    if (!this.estado.sessao) return;
    // A lente nunca sobe acima do papel (src/dominio/escopo.ts).
    if (!lentesDe(this.estado.sessao.usuario, this.estado.sessao.origem).includes(perfil)) return;
    this.estado.sessao = {
      ...this.estado.sessao,
      usuario: { ...this.estado.sessao.usuario, perfil },
      perfil,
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

  trocarFazenda(fazendaId: string) {
    if (!this.estado.sessao) return;
    const cliente = this.estado.catalogo.fazendas.find((f) => f.id === fazendaId)?.clienteId;
    this.estado.sessao = {
      ...this.estado.sessao,
      fazendaId,
      ...(cliente ? { clienteId: cliente } : {}),
    };
    this.persistir();
    this.emitir();
  }

  /* ---------- carga real ---------- */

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
      const [
        clientes,
        fazendas,
        equipamentos,
        dispositivos,
        geofences,
        telemetria,
        alertas,
        auditoria,
        checkins,
        config,
      ] = await Promise.all([
        supabase.from("clientes").select("*").eq("ativo", true).order("nome"),
        supabase.from("fazendas").select("*").eq("ativo", true).order("nome"),
        supabase.from("equipamentos").select("*").eq("ativo", true).order("nome"),
        supabase
          .from("dispositivos_campo")
          .select("*")
          .order("provisionado_em", { ascending: false }),
        supabase.from("geofences").select("*").eq("ativo", true),
        supabase
          .from("eventos_telemetria")
          .select("*")
          .order("recebido_em", { ascending: false })
          .limit(LIMITE_TELEMETRIA),
        supabase
          .from("alertas_campo")
          .select("*")
          .order("criado_em", { ascending: false })
          .limit(200),
        supabase.from("auditoria").select("*").order("em", { ascending: false }).limit(250),
        supabase.from("checkins_condutor").select("*").order("em", { ascending: false }).limit(60),
        supabase.from("configuracao_integracoes").select("*"),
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
        config,
      ]
        .map((r) => r.error?.message)
        .find(Boolean);
      if (primeiroErro) throw new Error(primeiroErro);

      this.estado.catalogo = {
        clientes: (clientes.data ?? []).map((c) => {
          // As colunas do cadastro ERP ainda não estão nos tipos gerados do
          // Supabase (regenerados só pelo dono) — leitura defensiva até lá.
          const ext = c as unknown as {
            tipo?: string;
            sobrenome?: string;
            telefone?: string;
            email?: string;
            cpf?: string;
            cnpj?: string;
            usuario_acesso?: string | null;
          };
          return {
            id: c.id,
            nome: c.nome,
            apolice: c.apolice,
            segmento: c.segmento,
            tipo: (ext.tipo === "pf" ? "pf" : "pj") as "pf" | "pj",
            sobrenome: ext.sobrenome ?? "",
            telefone: ext.telefone ?? "",
            email: ext.email ?? "",
            cpf: ext.cpf ?? "",
            cnpj: ext.cnpj ?? "",
            usuarioAcesso: ext.usuario_acesso ?? null,
          };
        }),
        fazendas: (fazendas.data ?? []).map((f) => ({
          id: f.id,
          clienteId: f.cliente_id,
          nome: f.nome,
          municipio: f.municipio,
          uf: f.uf,
          lat: f.lat,
          lon: f.lon,
          areaHa: Number(f.area_ha),
          carArquivoNome: (f as unknown as { car_arquivo_nome?: string }).car_arquivo_nome ?? "",
          // Mesmo molde do `car_arquivo_nome`: a coluna não está nos tipos
          // gerados, e pode nem existir ainda no banco de quem não rodou a
          // migração 20260916120000. Ausente cai em "rural", que é o seguro —
          // no pior caso o gêmeo deixa de buscar rua, nunca busca demais.
          cenario: (f as unknown as { cenario?: string }).cenario === "urbano" ? "urbano" : "rural",
        })),
        equipamentos: (equipamentos.data ?? []).map((e) => ({
          id: e.id,
          nome: e.nome,
          tipo: (["trator", "colheitadeira", "pulverizador", "carreta"].includes(e.tipo)
            ? e.tipo
            : "trator") as Equipamento["tipo"],
          modelo: e.modelo,
          ano: e.ano ?? 0,
          fazendaId: e.fazenda_id,
          condutor: e.condutor,
          condutores: Array.isArray((e as unknown as { condutores?: unknown }).condutores)
            ? (
                e as unknown as { condutores: Array<{ nome?: string; telefone?: string }> }
              ).condutores
                .filter((c) => c && typeof c.nome === "string")
                .map((c) => ({ nome: c.nome ?? "", telefone: c.telefone ?? "" }))
            : [],
          valorSeguradoBRL: Number(e.valor_segurado_brl),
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
          tokenPrefixo: d.token_prefixo,
        })),
        geofences: (geofences.data ?? []).map((g) => ({
          id: g.id,
          fazendaId: g.fazenda_id,
          nome: g.nome,
          tipo: (g.tipo as Geofence["tipo"]) ?? "corpo_agua",
          pontos: (g.pontos as Array<[number, number]>) ?? [],
        })),
      };

      this.linhasTelemetria = telemetria.data ?? [];
      this.estado.alertas = (alertas.data ?? []).map((l) =>
        comNomeDoEquipamento(paraAlerta(l), this.estado.catalogo.equipamentos),
      );
      this.estado.auditoria = (auditoria.data ?? []).map((l) => ({
        id: l.id,
        em: l.em,
        ator: l.ator,
        perfil: l.perfil as RegistroAuditoria["perfil"],
        tipo: l.tipo as RegistroAuditoria["tipo"],
        entidade: l.entidade,
        entidadeId: l.entidade_id,
        resumo: l.resumo,
        ...(l.insumos ? { insumos: l.insumos as Record<string, unknown> } : {}),
        ...(l.saidas ? { saidas: l.saidas as Record<string, unknown> } : {}),
        origem:
          l.origem === "simulado" ? "simulado" : l.origem === "degradado" ? "degradado" : "real",
        dadosSinteticos: l.dados_sinteticos,
        chave: l.chave,
      }));
      this.estado.checkins = (checkins.data ?? []).map((c) => ({
        id: c.id,
        em: c.em,
        equipamentoId: c.equipamento_id,
        condutor: c.condutor,
        acao: c.acao,
        observacao: c.observacao,
      }));
      this.estado.integracoes = (config.data ?? []).map((c) => ({
        nome: c.rotulo || c.chave,
        status:
          c.ultimo_teste_status === "ok"
            ? ("ok" as const)
            : c.ultimo_teste_status === "falha"
              ? ("indisponivel" as const)
              : ("degradado" as const),
        detalhe: c.ultimo_teste_detalhe ?? "Nunca testada — use o botão Testar em /configuracoes.",
        em: c.ultimo_teste_em ?? c.updated_at,
      }));

      this.recalcular();
      this.estado.pronto = true;
      this.estado.carregando = false;
      this.emitir();

      this.assinarRealtime();
      void this.carregarAmbientes();
      if (!this.timerClima) {
        this.timerClima = setInterval(() => void this.carregarAmbientes(), 15 * 60 * 1000);
      }
    } catch (e) {
      this.estado.carregando = false;
      this.estado.erroCarga = e instanceof Error ? e.message : "Falha ao carregar dados do banco.";
      this.emitir();
    }
  }

  /** Clima real (Open-Meteo, via servidor com cache) por fazenda cadastrada. */
  async carregarAmbientes() {
    for (const f of this.estado.catalogo.fazendas) {
      try {
        const c = await obterClima({ data: { lat: f.lat, lon: f.lon } });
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
            celula: c.celula,
          },
          degradado: c.degradado,
        };
      } catch {
        // Sem clima não se inventa clima: a avaliação sai degradada.
      }
    }
    this.recalcular();
    this.emitir();
  }

  /* ---------- Realtime ---------- */

  /**
   * Assina telemetria e alertas e liga a consulta de reserva.
   *
   * O status do canal é tratado de propósito. A versão anterior chamava
   * `.subscribe()` sem callback, e em 15/09/2026 a placa física gravou 209
   * pacotes em 11 minutos enquanto o site mostrava só o primeiro: canal caído ou
   * não autorizado não avisava ninguém. Regras e prazos em `tempo-real.ts`.
   */
  private assinarRealtime() {
    this.desligando = false;
    for (const nome of NOMES_CANAIS) if (!this.canais[nome]) this.assinarCanal(nome);
    if (typeof document !== "undefined" && !this.ouvindoVisibilidade) {
      document.addEventListener("visibilitychange", this.aoMudarVisibilidade);
      this.ouvindoVisibilidade = true;
    }
    if (!this.timerConsulta) this.agendarConsulta(intervaloConsulta(this.estado.tempoReal.status));
  }

  private assinarCanal(nome: NomeCanal) {
    const canal =
      nome === "telemetria"
        ? supabase
            .channel("motor-telemetria")
            .on(
              "postgres_changes",
              { event: "INSERT", schema: "public", table: "eventos_telemetria" },
              (payload) => this.receberTelemetria([payload.new as LinhaTelemetria], "realtime"),
            )
        : supabase
            .channel("motor-alertas")
            .on(
              "postgres_changes",
              { event: "*", schema: "public", table: "alertas_campo" },
              (payload) => {
                const linha = payload.new as LinhaAlerta;
                if (linha?.id) this.receberAlertas([linha], "realtime");
              },
            );
    this.canais[nome] = canal;
    this.definirStatusCanal(nome, "conectando", null);
    canal.subscribe((status, erro) => {
      // Resposta atrasada de um canal que já foi trocado ou removido.
      if (this.canais[nome] !== canal || this.desligando) return;
      const s = String(status);
      if (s === "SUBSCRIBED") {
        this.tentativasCanal[nome] = 0;
        this.conectadoDesde[nome] = Date.now();
        this.definirStatusCanal(nome, "conectado", null);
        return;
      }
      const motivo = erro?.message ? `${s}: ${erro.message}` : s;
      console.warn(
        `[tempo real] canal de ${nome} caiu (${motivo}); a tela consulta o banco enquanto reassina`,
      );
      this.definirStatusCanal(nome, statusDoCanal(s), motivo);
      this.reassinarDepois(nome);
    });
  }

  private reassinarDepois(nome: NomeCanal) {
    const antigo = this.canais[nome];
    this.canais[nome] = null;
    if (antigo) void supabase.removeChannel(antigo);
    if (this.timerReassinar[nome]) return;
    const espera = esperaReassinatura(this.tentativasCanal[nome]);
    this.tentativasCanal[nome] += 1;
    this.timerReassinar[nome] = setTimeout(() => {
      this.timerReassinar[nome] = null;
      if (!this.desligando && !this.canais[nome]) this.assinarCanal(nome);
    }, espera);
  }

  private desassinarRealtime() {
    this.desligando = true;
    for (const nome of NOMES_CANAIS) {
      const canal = this.canais[nome];
      this.canais[nome] = null;
      if (canal) void supabase.removeChannel(canal);
      const timer = this.timerReassinar[nome];
      if (timer) clearTimeout(timer);
      this.timerReassinar[nome] = null;
      this.statusCanais[nome] = "desligado";
      this.detalheCanais[nome] = null;
      this.tentativasCanal[nome] = 0;
    }
    if (this.timerConsulta) clearTimeout(this.timerConsulta);
    this.timerConsulta = null;
    if (typeof document !== "undefined" && this.ouvindoVisibilidade) {
      document.removeEventListener("visibilitychange", this.aoMudarVisibilidade);
      this.ouvindoVisibilidade = false;
    }
    this.estado.tempoReal = TEMPO_REAL_INICIAL;
  }

  private definirStatusCanal(nome: NomeCanal, status: StatusTempoReal, motivo: string | null) {
    const antes = this.estado.tempoReal.status;
    this.statusCanais[nome] = status;
    this.detalheCanais[nome] = motivo;
    const geral = combinarStatus(this.statusCanais.telemetria, this.statusCanais.alertas);
    const pior = NOMES_CANAIS.find((n) => this.statusCanais[n] === geral) ?? nome;
    this.estado.tempoReal = {
      ...this.estado.tempoReal,
      status: geral,
      detalhe: descreverStatus(geral, pior, this.detalheCanais[pior]),
    };
    // Saiu do ao vivo, ou voltou a ele: a consulta muda de ritmo agora, não na próxima volta.
    if (geral !== antes && this.timerConsulta) this.agendarConsulta(intervaloConsulta(geral));
    this.emitir();
  }

  /** Aba escondida não consulta; ao voltar, consulta na hora em vez de esperar o timer. */
  private aoMudarVisibilidade = () => {
    if (document.visibilityState === "visible" && !this.desligando) this.agendarConsulta(0);
  };

  private agendarConsulta(esperaMs: number) {
    if (this.timerConsulta) clearTimeout(this.timerConsulta);
    this.timerConsulta = setTimeout(() => void this.consultarNovidades(), esperaMs);
  }

  /**
   * Consulta de reserva: o que foi gravado desde a última linha conhecida.
   * Com o canal vivo roda a cada 20 s, só para flagrar canal mudo; com ele caído
   * ou mudo, a cada 4 s, e passa a ser a fonte da tela.
   */
  private async consultarNovidades() {
    this.timerConsulta = null;
    if (this.desligando) return;
    try {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const marcoTel = marcoDeConsulta(
        this.linhasTelemetria,
        (l) => l.recebido_em,
        FOLGA_CONSULTA_MS,
      );
      const marcoAle = marcoDeConsulta(
        this.estado.alertas,
        (a) => a.atualizadoEm,
        FOLGA_CONSULTA_MS,
      );
      const tel = supabase.from("eventos_telemetria").select("*");
      const ale = supabase.from("alertas_campo").select("*");
      const [telemetria, alertas] = await Promise.all([
        (marcoTel ? tel.gte("recebido_em", marcoTel) : tel)
          .order("recebido_em", { ascending: false })
          .limit(LIMITE_CONSULTA),
        (marcoAle ? ale.gte("atualizado_em", marcoAle) : ale)
          .order("atualizado_em", { ascending: false })
          .limit(LIMITE_CONSULTA),
      ]);
      if (this.desligando) return;
      if (telemetria.data) this.receberTelemetria(telemetria.data, "consulta");
      if (alertas.data) this.receberAlertas(alertas.data, "consulta");
    } catch {
      // Uma consulta que falha não derruba a tela: a próxima tenta de novo.
    } finally {
      if (!this.desligando && !this.timerConsulta) {
        this.agendarConsulta(intervaloConsulta(this.estado.tempoReal.status));
      }
    }
  }

  private receberTelemetria(linhas: LinhaTelemetria[], via: "realtime" | "consulta") {
    if (!linhas.length) return;
    // Canal que volta a entregar deixou de estar mudo.
    if (via === "realtime" && this.statusCanais.telemetria === "mudo") {
      this.definirStatusCanal("telemetria", "conectado", null);
    }
    const { lista, novas } = mesclarPorId(
      this.linhasTelemetria,
      linhas,
      (l) => l.recebido_em,
      LIMITE_TELEMETRIA,
    );
    if (!novas.length) return;
    const agora = Date.now();
    if (
      via === "consulta" &&
      canalFicouMudo(
        this.statusCanais.telemetria,
        novas,
        (l) => l.recebido_em,
        agora,
        this.conectadoDesde.telemetria,
      )
    ) {
      console.warn(
        "[tempo real] canal de telemetria conectado, mas sem entregar pacotes já gravados; a tela passa a consultar o banco",
      );
      this.definirStatusCanal("telemetria", "mudo", null);
    }
    this.linhasTelemetria = lista;
    const maisNova = novas.reduce((a, b) =>
      Date.parse(b.recebido_em) > Date.parse(a.recebido_em) ? b : a,
    );
    this.estado.tempoReal = {
      ...this.estado.tempoReal,
      via,
      atrasoGravacaoMs: agora - Date.parse(maisNova.recebido_em),
      atrasoMedicaoMs: maisNova.medido_em ? agora - Date.parse(maisNova.medido_em) : null,
    };
    this.agendarRecalculo();
  }

  private receberAlertas(linhas: LinhaAlerta[], via: "realtime" | "consulta") {
    if (!linhas.length) return;
    if (via === "realtime" && this.statusCanais.alertas === "mudo") {
      this.definirStatusCanal("alertas", "conectado", null);
    }
    const { lista, novas, alteradas } = mesclarPorId(
      this.estado.alertas,
      linhas.map((l) => comNomeDoEquipamento(paraAlerta(l), this.estado.catalogo.equipamentos)),
      (a) => a.atualizadoEm,
      200,
    );
    if (!novas.length && !alteradas.length) return;
    if (
      via === "consulta" &&
      canalFicouMudo(
        this.statusCanais.alertas,
        novas,
        (a) => a.atualizadoEm,
        Date.now(),
        this.conectadoDesde.alertas,
      )
    ) {
      console.warn(
        "[tempo real] canal de alertas conectado, mas sem entregar alertas já gravados; a tela passa a consultar o banco",
      );
      this.definirStatusCanal("alertas", "mudo", null);
    }
    this.estado.alertas = lista;
    for (const alerta of novas) this.ouvintesAlerta.forEach((avisar) => avisar(alerta));
    this.agendarRecalculo();
  }

  /**
   * Vários pacotes podem chegar juntos — recalcular uma vez, não N. A janela era
   * de 800 ms; com a placa mandando um pacote por segundo isso somava quase um
   * segundo de atraso só na tela, então ficou no mínimo que ainda agrupa rajada.
   */
  private agendarRecalculo() {
    if (this.recalcAgendado) return;
    this.recalcAgendado = setTimeout(() => {
      this.recalcAgendado = null;
      this.recalcular();
      this.emitir();
    }, 250);
  }

  /* ---------- derivação: telemetria → estados → IA ---------- */

  /**
   * Reconstrói o estado por equipamento a partir das linhas reais. A avaliação
   * roda aqui com o MESMO modelo do servidor (src/dominio/risco.ts) — o que a
   * tela explica é o que o servidor pontuou, recalculado com o clima corrente.
   */
  private recalcular() {
    const { catalogo, politicas } = this.estado;
    const porDevice = new Map<string, LinhaTelemetria[]>();
    for (const linha of this.linhasTelemetria) {
      const lista = porDevice.get(linha.device_id);
      if (lista) lista.push(linha);
      else porDevice.set(linha.device_id, [linha]);
    }

    // Dispositivos com telemetria mas sem equipamento cadastrado continuam
    // visíveis: sintetizamos uma linha de catálogo marcada como sem cadastro.
    const equipamentos = [...catalogo.equipamentos];
    const equipamentoDe = (disp: Dispositivo | undefined, deviceId: string): Equipamento => {
      const cadastrado = disp && equipamentos.find((e) => e.id === disp.equipamentoId);
      if (cadastrado) return cadastrado;
      const sintetico: Equipamento = {
        id: `sem-cadastro:${deviceId}`,
        nome: `${disp?.apelido || deviceId} (sem cadastro)`,
        tipo: "trator",
        modelo: disp?.modeloHardware ?? "",
        ano: 0,
        fazendaId: disp?.fazendaId ?? catalogo.fazendas[0]?.id ?? "",
        condutor: "",
        condutores: [],
        valorSeguradoBRL: 0,
      };
      equipamentos.push(sintetico);
      return sintetico;
    };

    const agora = Date.now();
    const estados: EstadoEquipamento[] = [];
    for (const [deviceId, linhas] of porDevice) {
      const disp = catalogo.dispositivos.find((d) => d.deviceId === deviceId);
      const eq = equipamentoDe(disp, deviceId);
      const ultima = linhas[0]!;

      const geos = catalogo.geofences.filter(
        // Só corpo d'água e área alagável contam como água: perímetro, Reserva Legal
        // e APP do CAR são outra coisa e não podem virar "água a 0 m".
        (g) =>
          g.fazendaId === eq.fazendaId && (g.tipo === "corpo_agua" || g.tipo === "area_alagavel"),
      );
      const amb = this.estado.ambientes[eq.fazendaId];
      const intervaloS = disp?.intervaloReporteS ?? 30;
      const toleranciaMs = Math.max(politicas.minutosOffline * 60_000, intervaloS * 4 * 1000);

      /**
       * Avalia UMA linha de telemetria com o modelo do servidor.
       *
       * Virou função porque agora roda duas vezes: uma para o último pacote —
       * que dá o score, o card e o histórico do equipamento — e outra para o
       * último pacote da placa física, quando os dois não são o mesmo. O
       * diagnóstico da placa precisa dos drivers calculados em cima da leitura
       * DELA: julgar o J1 com a temperatura que veio de outro pacote é
       * exatamente o tipo de mistura que este recorte existe para acabar.
       */
      const avaliarLinha = (l: LinhaTelemetria) => {
        const t = paraTelemetria(l);
        const temPosicao = l.lat !== null && l.lon !== null;
        const distanciaAguaM =
          temPosicao && geos.length
            ? Math.min(...geos.map((g) => distanciaPoligono([t.lat, t.lon], g.pontos)))
            : 999;

        const features: Features = {
          distanciaAguaM: Number(distanciaAguaM.toFixed(0)),
          precipitacao1hMm: amb?.precipitacao1hMm ?? 0,
          precipitacao24hMm: amb?.precipitacao24hMm ?? 0,
          umidadeSoloPct: amb?.umidadeSoloPct ?? 30,
          declividadePct: 2,
          ventoKmh: amb?.ventoKmh ?? 0,
          picoImpactoG: t.picoImpactoG,
          velocidadeKmh: t.velocidadeKmh,
          horasOperacaoContinua: 0,
        };

        const temMecanica =
          l.temperatura_motor_c !== null ||
          l.pressao_bar !== null ||
          l.inclinacao_graus !== null ||
          l.vibracao_g !== null ||
          l.rpm_motor !== null;
        const mecanicas: FeaturesMecanicas | undefined = temMecanica
          ? {
              temperaturaMotorC: Number(
                l.temperatura_motor_c ?? MECANICAS_NEUTRAS.temperaturaMotorC,
              ),
              pressaoOleoBar: Number(l.pressao_bar ?? MECANICAS_NEUTRAS.pressaoOleoBar),
              inclinacaoGraus: Number(l.inclinacao_graus ?? MECANICAS_NEUTRAS.inclinacaoGraus),
              vibracaoG: Number(l.vibracao_g ?? MECANICAS_NEUTRAS.vibracaoG),
              rpmMotor: Number(l.rpm_motor ?? MECANICAS_NEUTRAS.rpmMotor),
              cargaMotorPct: Number(l.carga_motor_pct ?? MECANICAS_NEUTRAS.cargaMotorPct),
              temperaturaAmbienteC: Number(
                l.temperatura_ambiente_c ?? MECANICAS_NEUTRAS.temperaturaAmbienteC,
              ),
              umidadeArPct: Number(l.umidade_ar_pct ?? MECANICAS_NEUTRAS.umidadeArPct),
            }
          : undefined;

        const online = agora - new Date(l.recebido_em).getTime() < toleranciaMs;

        // Sem geofence de água não é degradação: a distância de água saiu do produto.
        const degradado = !online || !t.fixValido || t.posicaoFallback || !!amb?.degradado;
        const motivo = !online
          ? "dispositivo sem contato dentro da janela esperada — última telemetria conhecida"
          : !t.fixValido
            ? "fix GNSS inválido no último pacote"
            : t.posicaoFallback
              ? "posição em fallback (sem GPS no rastreador ou sem fix)"
              : amb?.degradado
                ? amb.fonte.fonte
                : undefined;

        const fontes: FonteAmbiental[] = [
          amb?.fonte ?? {
            fonte: "Clima ainda não carregado",
            coletadoEm: new Date().toISOString(),
            idadeSegundos: 0,
            cache: "indisponivel",
            celula: eq.fazendaId,
          },
          {
            fonte: geos.length
              ? "Geofences reais (Overpass/manual, /fazendas)"
              : "Sem geofence cadastrada",
            coletadoEm: new Date().toISOString(),
            idadeSegundos: 0,
            cache: geos.length ? "hit" : "indisponivel",
            celula: eq.fazendaId,
          },
        ];

        return {
          tel: t,
          online,
          avaliacao: avaliar({
            equipamentoId: eq.id,
            nomeEquipamento: eq.nome,
            features,
            ...(mecanicas ? { featuresMecanicas: mecanicas } : {}),
            ...(l.score_dispositivo !== null
              ? { scoreDispositivo: Number(l.score_dispositivo) }
              : {}),
            fontes,
            politicas,
            origem: t.origem,
            degradado,
            ...(motivo ? { motivoDegradacao: motivo } : {}),
            timestamp: t.timestamp,
          }),
        };
      };

      const { tel, online, avaliacao } = avaliarLinha(ultima);

      /**
       * Último pacote da PLACA FÍSICA — `perfil = 'physical'`, o valor que só o
       * firmware no ESP32 grava. `linhas` já vem do mais novo para o mais
       * velho, então o primeiro que casar é a leitura corrente da placa.
       *
       * Pode ser mais antigo que `ultima`: basta alguém ter ligado o /campo-3d
       * depois. Nesse caso o painel da placa mostra esta leitura com o carimbo
       * de tempo dela, em vez de acender as luzes dos componentes com números
       * que o simulador inventou.
       */
      const ultimaFisica = ultimoPacoteFisico(linhas);
      const daPlaca =
        ultimaFisica === null
          ? null
          : ultimaFisica === ultima
            ? { online, drivers: avaliacao.drivers }
            : (() => {
                const r = avaliarLinha(ultimaFisica);
                return { online: r.online, drivers: r.avaliacao.drivers };
              })();

      const historico = linhas
        .slice(0, HISTORICO_POR_DISPOSITIVO)
        .reverse()
        .map((l) => ({ em: l.medido_em ?? l.recebido_em, score: Number(l.score ?? 0) }));

      estados.push({
        equipamentoId: eq.id,
        deviceId,
        online,
        ultimoContato: ultima.recebido_em,
        telemetria: tel,
        avaliacao,
        historicoScore: historico,
        tendencia: tendenciaDe(historico),
        placa:
          ultimaFisica && daPlaca
            ? {
                saude: diagnosticarPlaca(ultimaFisica, daPlaca.drivers, politicas),
                medidaEm: ultimaFisica.medido_em ?? ultimaFisica.recebido_em,
                recebidaEm: ultimaFisica.recebido_em,
                online: daPlaca.online,
              }
            : null,
      });
    }

    estados.sort((a, b) => b.avaliacao.score - a.avaliacao.score);
    this.estado.estados = estados;
    this.estado.catalogo = { ...catalogo, equipamentos };
    this.estado.telemetriaRecente = this.linhasTelemetria.slice(0, 120).map(paraTelemetria);
    // Só máquinas cadastradas entram no resumo e nas ações: telemetria órfã
    // (rastreador sem cadastro, máquina apagada) vira "sem cadastro" para a
    // lista de dispositivos, mas não pode inflar o "N sem contato" do painel —
    // os cartões do painel só contam o que está no catálogo, e os dois
    // números precisam bater.
    const cadastradas = estados.filter((e) => !e.equipamentoId.startsWith("sem-cadastro:"));
    this.estado.resumoIA = cadastradas.length
      ? resumirOperacao(cadastradas, equipamentos, this.estado.alertas, politicas)
      : null;

    const decididas = this.estado.acoesIA.filter((a) => a.estado !== "pendente").slice(0, 200);
    const novas = cadastradas.length
      ? gerarAcoesProativas(cadastradas, equipamentos, this.estado.alertas, politicas)
      : [];
    this.estado.acoesIA = [...novas, ...decididas];
  }

  /* ---------- ações de usuário ---------- */

  definirPoliticas(p: Partial<Politicas>) {
    this.estado.politicas = { ...this.estado.politicas, ...p };
    this.recalcular();
    this.emitir();
  }

  async atualizarAlerta(id: string, patch: Partial<Alerta>, texto: string) {
    const a = this.estado.alertas.find((x) => x.id === id);
    if (!a) return;
    Object.assign(a, patch, { atualizadoEm: new Date().toISOString() });
    a.linhaTempo = [
      ...a.linhaTempo,
      { em: new Date().toISOString(), texto, ator: this.estado.sessao?.usuario.nome ?? "operador" },
    ];
    this.emitir();
    // Persistência real — a UI não espera; falha silenciosa seria pior, então loga.
    try {
      const { atualizarAlertaReal } = await import("./alertas.functions");
      await atualizarAlertaReal({
        data: {
          id,
          estado: (patch.estado ?? a.estado) as string,
          ...(patch.classificacao !== undefined ? { classificacao: patch.classificacao } : {}),
        },
      });
    } catch (e) {
      console.error("[alerta] falha ao persistir atualização:", e);
    }
  }

  decidirAcaoIA(id: string, estado: AcaoIA["estado"]) {
    const a = this.estado.acoesIA.find((x) => x.id === id);
    if (!a) return;
    a.estado = estado;
    this.emitir();
  }

  async registrarCheckin(equipamentoId: string, acao: string, observacao: string) {
    const reg = {
      id: novoId("chk"),
      em: new Date().toISOString(),
      equipamentoId,
      condutor: this.estado.sessao?.usuario.nome ?? "condutor",
      acao,
      observacao,
    };
    this.estado.checkins = [reg, ...this.estado.checkins].slice(0, 100);
    this.emitir();
    try {
      await supabase.from("checkins_condutor").insert({
        equipamento_id: equipamentoId,
        condutor: reg.condutor,
        acao,
        observacao,
        user_id: this.estado.sessao?.authUserId ?? null,
      });
    } catch (e) {
      console.error("[checkin] falha ao persistir:", e);
    }
  }

  definirAmbiente(fazendaId: string, amb: Ambiente) {
    this.estado.ambientes[fazendaId] = amb;
    this.recalcular();
    this.emitir();
  }

  definirConfigMapa(cfg: EstadoApp["configMapa"]) {
    this.estado.configMapa = cfg;
    this.emitir();
  }

  /* ---------- persistência local (só sessão e preferências) ---------- */

  private persistir() {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        CHAVE_PERSIST,
        JSON.stringify({ sessao: this.estado.sessao, politicas: this.estado.politicas }),
      );
    } catch {
      /* quota cheia: sessão vive só em memória */
    }
  }

  restaurar() {
    if (typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem(CHAVE_PERSIST);
      if (!raw) return;
      const j = JSON.parse(raw) as { sessao?: Sessao | null; politicas?: Politicas };
      // Sessão salva antes do IAM por papel não diz quem o usuário é de
      // verdade: em vez de adivinhar (e adivinhar "tudo"), pede novo login.
      if (j.sessao?.real && !j.sessao.usuario.papel) j.sessao = null;
      if (j.sessao) this.estado.sessao = j.sessao;
      if (j.politicas) this.estado.politicas = j.politicas;
      if (!j.sessao) this.persistir();
      this.emitir();
      if (j.sessao?.real) void this.carregarTudo();
    } catch {
      /* estado corrompido: recomeça limpo */
    }
  }
}

export { VERSAO_MODELO };
