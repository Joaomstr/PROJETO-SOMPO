/**
 * Motor de execução do sistema (camada de aplicação).
 *
 * Orquestra: ingestão de telemetria (real ou simulada) → enriquecimento ambiental
 * com cache → cálculo de features → avaliação explicável → alertas → ações da IA →
 * trilha de auditoria idempotente.
 *
 * Estado é mantido em memória no cliente e persistido em localStorage para a demo.
 * A troca para persistência de servidor está documentada em docs/arquitetura.md.
 */
import {
  CLIENTES,
  DISPOSITIVOS,
  EQUIPAMENTOS,
  FAZENDAS,
  GEOFENCES,
  POLITICAS_PADRAO,
  USUARIOS,
  VERSAO_MODELO,
  criarRandom,
} from "./seed";
import { avaliar } from "./risco";
import {
  CENARIOS,
  criarEstadoInicial,
  declividade,
  distanciaAgua,
  proximoCiclo,
  type EstadoSimulado,
} from "./simulador";
import { gerarAcoesProativas, priorizar, resumirOperacao, tendenciaDe, type ResumoIA } from "./ia";
import type {
  AcaoIA,
  Alerta,
  Avaliacao,
  CenarioId,
  EstadoEquipamento,
  Features,
  FonteAmbiental,
  ModoOperacao,
  Perfil,
  Politicas,
  RegistroAuditoria,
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
  /**
   * Como o usuário entrou:
   *  - "supabase": JWT real, habilita as serverFn de admin;
   *  - "local": credencial de /acesso-local, destrava só a interface local.
   * Ausente em sessões gravadas antes deste campo existir (tratadas como supabase).
   */
  origem?: "supabase" | "local";
  /** id do usuário no Supabase Auth, quando `real` é true. */
  authUserId?: string;
}

export interface EstadoApp {
  pronto: boolean;
  modo: ModoOperacao;
  rodando: boolean;
  tick: number;
  sessao: Sessao | null;
  politicas: Politicas;
  ambientes: Record<string, Ambiente>;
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
  cenariosAtivos: CenarioId[];
  configMapa: { tileUrl: string; atribuicao: string; osrmUrl: string };
}

const CHAVE_PERSIST = "sompo.risco.estado.v1";
let contadorId = 0;
const novoId = (p: string) => `${p}-${Date.now().toString(36)}${(contadorId++).toString(36)}`;

function ambienteSintetico(fazendaId: string, tick: number, chuvaForte: boolean): Ambiente {
  const rnd = criarRandom(fazendaId.length * 7919 + Math.floor(tick / 6));
  const base = chuvaForte ? 18 + rnd() * 20 : rnd() * 6;
  return {
    fazendaId,
    precipitacao1hMm: Number((chuvaForte ? 6 + rnd() * 9 : rnd() * 1.4).toFixed(1)),
    precipitacao24hMm: Number(base.toFixed(1)),
    umidadeSoloPct: Number(((chuvaForte ? 62 : 34) + rnd() * 14).toFixed(1)),
    ventoKmh: Number((8 + rnd() * 26).toFixed(1)),
    temperaturaC: Number((22 + rnd() * 9).toFixed(1)),
    fonte: {
      fonte: "Gerador sintético local (fallback — API externa não consultada)",
      coletadoEm: new Date().toISOString(),
      idadeSegundos: 0,
      cache: "indisponivel",
      celula: "sintetica",
    },
    degradado: true,
  };
}

export class Motor {
  estado: EstadoApp;
  private sim: EstadoSimulado[];
  private ouvintes = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private chavesAuditoria = new Set<string>();

  constructor() {
    this.sim = criarEstadoInicial(EQUIPAMENTOS, FAZENDAS);
    this.estado = {
      pronto: false,
      modo: "simulado",
      rodando: true,
      tick: 0,
      sessao: null,
      politicas: { ...POLITICAS_PADRAO },
      ambientes: {},
      estados: [],
      alertas: [],
      acoesIA: [],
      auditoria: [],
      telemetriaRecente: [],
      resumoIA: null,
      checkins: [],
      integracoes: [
        {
          nome: "Ingestão real (/api/public/telemetria)",
          status: "ok",
          detalhe:
            "Endpoint público autenticado por token de dispositivo; recebe pacotes reais do ESP32 e roda o score no servidor.",
          em: new Date().toISOString(),
        },
        {
          nome: "Open-Meteo",
          status: "ok",
          detalhe: "Clima e umidade do solo por célula geográfica, cache de 15 min.",
          em: new Date().toISOString(),
        },
        {
          nome: "Overpass / OpenStreetMap",
          status: "ok",
          detalhe: "Corpos d'água por célula, cache de 12 h.",
          em: new Date().toISOString(),
        },
        {
          nome: "Nominatim",
          status: "ok",
          detalhe: "Geocodificação reversa, cache de 24 h.",
          em: new Date().toISOString(),
        },
        {
          nome: "OSRM",
          status: "ok",
          detalhe: "Cálculo de rota alternativa até a sede, sob demanda.",
          em: new Date().toISOString(),
        },
        {
          nome: "Tiles OpenStreetMap",
          status: "ok",
          detalhe: "Camada de mapa real (raster) configurável em /configuracoes.",
          em: new Date().toISOString(),
        },
      ],
      cenariosAtivos: [],
      configMapa: {
        tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        atribuicao: "© OpenStreetMap contributors",
        osrmUrl: "https://router.project-osrm.org",
      },
    };
    for (const f of FAZENDAS) this.estado.ambientes[f.id] = ambienteSintetico(f.id, 0, false);
    this.cicloCompleto(true);
    this.estado.pronto = true;
  }

  /* ---------- assinatura (useSyncExternalStore) ---------- */
  subscribe = (fn: () => void) => {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  };
  getSnapshot = () => this.estado;
  private emitir() {
    this.estado = { ...this.estado };
    this.ouvintes.forEach((f) => f());
  }

  iniciarRelogio(intervaloMs = 6000) {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.estado.rodando) this.cicloCompleto();
    }, intervaloMs);
  }
  pararRelogio() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /* ---------- auditoria idempotente ---------- */
  auditar(r: Omit<RegistroAuditoria, "id" | "em"> & { em?: string }) {
    if (this.chavesAuditoria.has(r.chave)) return;
    this.chavesAuditoria.add(r.chave);
    this.estado.auditoria = [
      { ...r, id: novoId("aud"), em: r.em ?? new Date().toISOString() },
      ...this.estado.auditoria,
    ].slice(0, 2000);
  }

  /* ---------- ciclo principal ---------- */
  cicloCompleto(inicial = false) {
    const tick = this.estado.tick + (inicial ? 0 : 1);
    const rnd = criarRandom(1337 + tick);
    const novosEstados: EstadoEquipamento[] = [];
    const telemetrias: Telemetria[] = [];

    for (let i = 0; i < this.sim.length; i++) {
      const s = this.sim[i]!;
      const eq = EQUIPAMENTOS.find((e) => e.id === s.equipamentoId)!;
      const disp = DISPOSITIVOS.find((d) => d.id === eq.dispositivoId)!;
      const faz = FAZENDAS.find((f) => f.id === eq.fazendaId)!;
      const anterior = this.estado.estados.find((e) => e.equipamentoId === eq.id);

      const { estado: novoSim, telemetria } = proximoCiclo(s, eq, disp, faz, rnd);
      this.sim[i] = novoSim;

      const online = telemetria !== null;
      const tel = telemetria ?? anterior?.telemetria;
      if (!tel) continue;
      if (telemetria) telemetrias.push(telemetria);

      const amb = this.estado.ambientes[faz.id] ?? ambienteSintetico(faz.id, tick, false);
      const chuva = novoSim.cenario === "chuva_forte" || novoSim.cenario === "operacao_critica";
      const features: Features = {
        distanciaAguaM: Number(distanciaAgua(tel.lat, tel.lon, faz.id).toFixed(0)),
        precipitacao1hMm: chuva ? Math.max(amb.precipitacao1hMm, 7.5) : amb.precipitacao1hMm,
        precipitacao24hMm: chuva ? Math.max(amb.precipitacao24hMm, 32) : amb.precipitacao24hMm,
        umidadeSoloPct: chuva ? Math.max(amb.umidadeSoloPct, 66) : amb.umidadeSoloPct,
        declividadePct: Number(declividade(tel.lat, tel.lon, faz.id).toFixed(1)),
        ventoKmh: amb.ventoKmh,
        picoImpactoG: tel.picoImpactoG,
        velocidadeKmh: tel.velocidadeKmh,
        horasOperacaoContinua: novoSim.horasOperacao,
      };

      const degradado = amb.degradado || tel.posicaoFallback || !tel.fixValido || !online;
      const motivo = !online
        ? "dispositivo sem contato: última telemetria conhecida reutilizada"
        : tel.posicaoFallback
          ? "posição em fallback (última posição válida do firmware)"
          : !tel.fixValido
            ? "fix GNSS inválido no ciclo"
            : amb.degradado
              ? amb.fonte.fonte
              : undefined;

      const avaliacao = avaliar({
        equipamentoId: eq.id,
        nomeEquipamento: eq.nome,
        features,
        fontes: [
          amb.fonte,
          {
            fonte: "Geofences locais do projeto (corpos d'água mapeados)",
            coletadoEm: new Date().toISOString(),
            idadeSegundos: 0,
            cache: "hit",
            celula: faz.id,
          },
        ],
        politicas: this.estado.politicas,
        origem:
          this.estado.modo === "real"
            ? "real"
            : this.estado.modo === "hibrido" && online
              ? "real"
              : "simulado",
        degradado,
        ...(motivo ? { motivoDegradacao: motivo } : {}),
      });

      const historico = [
        ...(anterior?.historicoScore ?? []),
        { em: avaliacao.timestamp, score: avaliacao.score },
      ].slice(-48);
      const est: EstadoEquipamento = {
        equipamentoId: eq.id,
        online,
        ultimoContato: online ? tel.timestamp : (anterior?.ultimoContato ?? tel.timestamp),
        telemetria: tel,
        avaliacao,
        historicoScore: historico,
        cenario: novoSim.cenario,
        tendencia: tendenciaDe(historico),
      };
      novosEstados.push(est);

      this.auditar({
        ator: "motor-de-risco",
        perfil: "sistema",
        tipo: "inferencia",
        entidade: "avaliacao",
        entidadeId: avaliacao.id,
        resumo: `Score ${avaliacao.score} (${avaliacao.faixa}) para ${eq.nome}. Driver dominante: ${avaliacao.drivers[0]!.rotulo}.`,
        insumos: { features, fontes: avaliacao.fontes.map((f) => `${f.fonte} [${f.cache}]`) },
        saidas: {
          score: avaliacao.score,
          faixa: avaliacao.faixa,
          recomendacao: avaliacao.recomendacao.acao,
          confianca: avaliacao.confianca,
        },
        versaoModelo: VERSAO_MODELO,
        origem: avaliacao.origem,
        dadosSinteticos: true,
        chave: `inf:${avaliacao.id}`,
      });
    }

    this.estado.tick = tick;
    this.estado.estados = novosEstados;
    this.estado.telemetriaRecente = [...telemetrias, ...this.estado.telemetriaRecente].slice(
      0,
      300,
    );
    this.avaliarAlertas(novosEstados);
    this.estado.resumoIA = resumirOperacao(
      novosEstados,
      EQUIPAMENTOS,
      this.estado.alertas,
      this.estado.politicas,
    );

    // Ações da IA: mantém as já decididas, recria as pendentes.
    const decididas = this.estado.acoesIA.filter((a) => a.estado !== "pendente").slice(0, 200);
    const novas = gerarAcoesProativas(
      novosEstados,
      EQUIPAMENTOS,
      this.estado.alertas,
      this.estado.politicas,
    );
    this.estado.acoesIA = [...novas, ...decididas];
    for (const a of novas.slice(0, 12)) {
      this.auditar({
        ator: "ia-operacional",
        perfil: "ia",
        tipo: "acao_ia",
        entidade: "acao_ia",
        entidadeId: a.id,
        resumo: a.titulo,
        insumos: { insumos: a.insumos },
        saidas: { acaoSugerida: a.acaoSugerida, confianca: a.confianca },
        versaoModelo: a.versaoLogica,
        origem: a.degradado ? "degradado" : this.estado.modo === "real" ? "real" : "simulado",
        dadosSinteticos: true,
        chave: `ia:${a.tipo}:${a.equipamentoId ?? "frota"}:${Math.floor(tick / 5)}`,
      });
    }
    this.estado.cenariosAtivos = [...new Set(this.sim.map((s) => s.cenario))];
    this.persistir();
    this.emitir();
  }

  private avaliarAlertas(estados: EstadoEquipamento[]) {
    const p = this.estado.politicas;
    for (const e of estados) {
      const eq = EQUIPAMENTOS.find((x) => x.id === e.equipamentoId)!;
      const sev: Alerta["severidade"] | null =
        e.avaliacao.faixa === "critico"
          ? "critico"
          : e.avaliacao.faixa === "alto"
            ? "alto"
            : !e.online
              ? "atencao"
              : e.telemetria.picoImpactoG >= p.impactoAlertaG
                ? "alto"
                : null;
      if (!sev) continue;
      if (p.silenciarDegradado && e.avaliacao.degradado) continue;

      const janela = Math.floor(this.estado.tick / 6);
      const chave = `alerta:${e.equipamentoId}:${sev}:${janela}`;
      const existente = this.estado.alertas.find((a) => a.id === chave);
      const agora = new Date().toISOString();
      if (existente) {
        existente.atualizadoEm = agora;
        continue;
      }
      const alerta: Alerta = {
        id: chave,
        equipamentoId: e.equipamentoId,
        fazendaId: eq.fazendaId,
        criadoEm: agora,
        atualizadoEm: agora,
        severidade: sev,
        titulo: !e.online
          ? `${eq.nome} sem contato há mais de um ciclo`
          : e.telemetria.picoImpactoG >= p.impactoAlertaG && e.avaliacao.faixa !== "critico"
            ? `Impacto anômalo de ${e.telemetria.picoImpactoG} g em ${eq.nome}`
            : `${eq.nome} em risco ${e.avaliacao.faixa}`,
        contexto: `Score ${e.avaliacao.score} · ${e.avaliacao.drivers[0]!.rotulo}: ${e.avaliacao.drivers[0]!.valor} ${e.avaliacao.drivers[0]!.unidade} · distância de água ${e.avaliacao.features.distanciaAguaM} m · solo ${e.avaliacao.features.umidadeSoloPct}%`,
        recomendacao: e.avaliacao.recomendacao.acao,
        avaliacaoId: e.avaliacao.id,
        estado: "novo",
        origem: e.avaliacao.origem,
        degradado: e.avaliacao.degradado,
        linhaTempo: [{ em: agora, texto: "Alerta gerado pelo motor de risco", ator: "sistema" }],
      };
      this.estado.alertas = [alerta, ...this.estado.alertas].slice(0, 400);
      this.auditar({
        ator: "motor-de-risco",
        perfil: "sistema",
        tipo: "alerta",
        entidade: "alerta",
        entidadeId: alerta.id,
        resumo: alerta.titulo,
        insumos: { avaliacaoId: alerta.avaliacaoId },
        saidas: { severidade: sev },
        versaoModelo: VERSAO_MODELO,
        origem: alerta.origem,
        dadosSinteticos: true,
        chave: `aud:${chave}`,
      });
    }
  }

  /* ---------- ações de usuário ---------- */
  entrar(
    usuario: Usuario,
    opts?: { fazendaId?: string; real?: boolean; authUserId?: string; origem?: Sessao["origem"] },
  ) {
    const fid = opts?.fazendaId ?? usuario.fazendasPermitidas[0] ?? FAZENDAS[0]!.id;
    const cliente = FAZENDAS.find((f) => f.id === fid)?.clienteId;
    const origem = opts?.origem ?? (opts?.real ? "supabase" : "local");
    this.estado.sessao = {
      usuario,
      perfil: usuario.perfil,
      fazendaId: fid,
      ...(cliente ? { clienteId: cliente } : {}),
      em: new Date().toISOString(),
      real: opts?.real ?? false,
      origem,
      ...(opts?.authUserId ? { authUserId: opts.authUserId } : {}),
    };
    this.auditar({
      ator: usuario.nome,
      perfil: usuario.perfil,
      tipo: "acao_usuario",
      entidade: "sessao",
      entidadeId: usuario.id,
      resumo: `Login efetuado (${origem === "supabase" ? "autenticação real Supabase" : "acesso local, sem privilégio de servidor"}, lente ${usuario.perfil})`,
      origem: "real",
      dadosSinteticos: false,
      chave: `login:${usuario.id}:${Date.now()}`,
    });
    this.persistir();
    this.emitir();
  }
  /** Troca só a lente de visualização (nav/telas por perfil), sem exigir novo login — só o superadmin real vê o seletor. */
  definirPerfilVisualizacao(perfil: Perfil) {
    if (!this.estado.sessao) return;
    this.estado.sessao = {
      ...this.estado.sessao,
      usuario: { ...this.estado.sessao.usuario, perfil },
      perfil,
    };
    this.auditar({
      ator: this.estado.sessao.usuario.nome,
      perfil: this.estado.sessao.perfil,
      tipo: "acao_usuario",
      entidade: "sessao",
      entidadeId: this.estado.sessao.usuario.id,
      resumo: `Visualização trocada para o perfil ${perfil}`,
      origem: "real",
      dadosSinteticos: false,
      chave: `view:${perfil}:${Date.now()}`,
    });
    this.persistir();
    this.emitir();
  }
  sair() {
    if (this.estado.sessao) {
      this.auditar({
        ator: this.estado.sessao.usuario.nome,
        perfil: this.estado.sessao.perfil,
        tipo: "acao_usuario",
        entidade: "sessao",
        entidadeId: this.estado.sessao.usuario.id,
        resumo: "Logout",
        origem: "real",
        dadosSinteticos: false,
        chave: `logout:${Date.now()}`,
      });
    }
    this.estado.sessao = null;
    this.persistir();
    this.emitir();
  }
  trocarFazenda(fazendaId: string) {
    if (!this.estado.sessao) return;
    const cliente = FAZENDAS.find((f) => f.id === fazendaId)?.clienteId;
    this.estado.sessao = {
      ...this.estado.sessao,
      fazendaId,
      ...(cliente ? { clienteId: cliente } : {}),
    };
    this.persistir();
    this.emitir();
  }
  definirModo(modo: ModoOperacao) {
    this.estado.modo = modo;
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "sistema",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "config",
      entidade: "modo",
      entidadeId: modo,
      resumo: `Modo de operação alterado para ${modo}`,
      origem: "real",
      dadosSinteticos: false,
      chave: `modo:${modo}:${Date.now()}`,
    });
    this.emitir();
  }
  definirPoliticas(p: Partial<Politicas>) {
    this.estado.politicas = { ...this.estado.politicas, ...p };
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "sistema",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "config",
      entidade: "politicas",
      entidadeId: "global",
      resumo: `Políticas atualizadas: ${Object.entries(p)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ")}`,
      origem: "real",
      dadosSinteticos: false,
      chave: `pol:${JSON.stringify(p)}:${Date.now()}`,
    });
    this.persistir();
    this.emitir();
  }
  atualizarAlerta(id: string, patch: Partial<Alerta>, texto: string) {
    const a = this.estado.alertas.find((x) => x.id === id);
    if (!a) return;
    Object.assign(a, patch, { atualizadoEm: new Date().toISOString() });
    a.linhaTempo = [
      ...a.linhaTempo,
      { em: new Date().toISOString(), texto, ator: this.estado.sessao?.usuario.nome ?? "operador" },
    ];
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "operador",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "acao_usuario",
      entidade: "alerta",
      entidadeId: id,
      resumo: texto,
      saidas: patch as Record<string, unknown>,
      origem: a.origem,
      dadosSinteticos: true,
      chave: `alt:${id}:${texto}:${Date.now()}`,
    });
    this.persistir();
    this.emitir();
  }
  decidirAcaoIA(id: string, estado: AcaoIA["estado"]) {
    const a = this.estado.acoesIA.find((x) => x.id === id);
    if (!a) return;
    a.estado = estado;
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "operador",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "acao_ia",
      entidade: "acao_ia",
      entidadeId: id,
      resumo: `Ação sugerida pela IA foi ${estado}: ${a.titulo}`,
      insumos: { insumos: a.insumos, confianca: a.confianca },
      saidas: { decisao: estado },
      versaoModelo: a.versaoLogica,
      origem: a.degradado ? "degradado" : "simulado",
      dadosSinteticos: true,
      chave: `iadec:${id}:${estado}`,
    });
    this.persistir();
    this.emitir();
  }
  registrarCheckin(equipamentoId: string, acao: string, observacao: string) {
    const eq = EQUIPAMENTOS.find((e) => e.id === equipamentoId);
    const reg = {
      id: novoId("chk"),
      em: new Date().toISOString(),
      equipamentoId,
      condutor: this.estado.sessao?.usuario.nome ?? eq?.condutor ?? "condutor",
      acao,
      observacao,
    };
    this.estado.checkins = [reg, ...this.estado.checkins].slice(0, 200);
    this.auditar({
      ator: reg.condutor,
      perfil: "condutor",
      tipo: "acao_usuario",
      entidade: "checkin",
      entidadeId: reg.id,
      resumo: `Condutor confirmou execução: ${acao}`,
      saidas: { observacao },
      origem: "real",
      dadosSinteticos: false,
      chave: `chk:${reg.id}`,
    });
    this.persistir();
    this.emitir();
  }
  aplicarCenario(equipamentoId: string, cenario: CenarioId) {
    const s = this.sim.find((x) => x.equipamentoId === equipamentoId);
    if (!s) return;
    s.cenario = cenario;
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "operador",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "simulacao",
      entidade: "cenario",
      entidadeId: equipamentoId,
      resumo: `Cenário "${CENARIOS.find((c) => c.id === cenario)?.nome}" aplicado a ${EQUIPAMENTOS.find((e) => e.id === equipamentoId)?.nome}`,
      origem: "simulado",
      dadosSinteticos: true,
      chave: `cen:${equipamentoId}:${cenario}:${Date.now()}`,
    });
    this.cicloCompleto();
  }
  aplicarCenarioEmMassa(cenario: CenarioId, fazendaId?: string) {
    for (const s of this.sim) {
      const eq = EQUIPAMENTOS.find((e) => e.id === s.equipamentoId)!;
      if (fazendaId && eq.fazendaId !== fazendaId) continue;
      s.cenario = cenario;
    }
    this.auditar({
      ator: this.estado.sessao?.usuario.nome ?? "operador",
      perfil: this.estado.sessao?.perfil ?? "sistema",
      tipo: "simulacao",
      entidade: "cenario_massa",
      entidadeId: cenario,
      resumo: `Cenário aplicado em massa: ${cenario}${fazendaId ? ` (fazenda ${fazendaId})` : ""}`,
      origem: "simulado",
      dadosSinteticos: true,
      chave: `cenm:${cenario}:${fazendaId ?? "todas"}:${Date.now()}`,
    });
    this.cicloCompleto();
  }
  definirAmbiente(fazendaId: string, amb: Ambiente) {
    this.estado.ambientes[fazendaId] = amb;
    const integ = this.estado.integracoes.find((i) => i.nome === "Open-Meteo");
    if (integ) {
      integ.status = amb.degradado ? "degradado" : "ok";
      integ.detalhe = `${amb.fonte.fonte} · cache ${amb.fonte.cache} · idade ${amb.fonte.idadeSegundos}s`;
      integ.em = new Date().toISOString();
    }
    this.emitir();
  }
  definirConfigMapa(cfg: EstadoApp["configMapa"]) {
    this.estado.configMapa = cfg;
    this.emitir();
  }
  resetar() {
    localStorage.removeItem(CHAVE_PERSIST);
    this.sim = criarEstadoInicial(EQUIPAMENTOS, FAZENDAS);
    this.chavesAuditoria.clear();
    const sessao = this.estado.sessao;
    this.estado = {
      ...this.estado,
      tick: 0,
      alertas: [],
      acoesIA: [],
      auditoria: [],
      checkins: [],
      estados: [],
      telemetriaRecente: [],
      sessao,
    };
    this.cicloCompleto(true);
  }
  pausar(v: boolean) {
    this.estado.rodando = !v;
    this.emitir();
  }

  private persistir() {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        CHAVE_PERSIST,
        JSON.stringify({
          sessao: this.estado.sessao,
          politicas: this.estado.politicas,
          modo: this.estado.modo,
          alertas: this.estado.alertas.slice(0, 80),
          checkins: this.estado.checkins.slice(0, 40),
        }),
      );
    } catch {
      /* quota — a demo segue em memória */
    }
  }
  restaurar() {
    if (typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem(CHAVE_PERSIST);
      if (!raw) return;
      const j = JSON.parse(raw) as Partial<EstadoApp>;
      if (j.sessao) this.estado.sessao = j.sessao;
      if (j.politicas) this.estado.politicas = j.politicas;
      if (j.modo) this.estado.modo = j.modo;
      if (j.alertas) {
        // O construtor já rodou um ciclo e pode ter gerado alertas com o mesmo
        // id determinístico (`alerta:<equip>:<sev>:<janela>`) dos que estavam
        // persistidos. Mesclar sem deduplicar duplicava a linha na tela e
        // colidia as keys do React. O registro persistido vence: ele carrega o
        // estado de triagem (reconhecido, classificação, linha do tempo).
        const porId = new Map(this.estado.alertas.map((a) => [a.id, a]));
        for (const a of j.alertas) porId.set(a.id, a);
        this.estado.alertas = [...porId.values()].sort((a, b) =>
          b.criadoEm.localeCompare(a.criadoEm),
        );
      }
      if (j.checkins) this.estado.checkins = j.checkins;
      this.emitir();
    } catch {
      /* estado corrompido: segue com seed limpo */
    }
  }
}

export const catalogo = {
  CLIENTES,
  FAZENDAS,
  EQUIPAMENTOS,
  DISPOSITIVOS,
  GEOFENCES,
  USUARIOS,
  CENARIOS,
};
export { ambienteSintetico };
