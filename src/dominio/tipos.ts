/**
 * Tipos de domínio do sistema de gestão de risco agrícola (Challenge Sompo).
 * Toda a nomenclatura é em português do Brasil, alinhada aos anexos do projeto.
 */

export type Perfil = "condutor" | "gestor" | "analista" | "tecnico" | "admin";

export type OrigemDado = "real" | "simulado" | "mock" | "degradado";

export type ModoOperacao = "real" | "simulado" | "hibrido";

export type FaixaRisco = "baixo" | "moderado" | "alto" | "critico";

export type Severidade = "info" | "atencao" | "alto" | "critico";

export interface Cliente {
  id: string;
  nome: string;
  apolice: string;
  segmento: string;
}

export interface Fazenda {
  id: string;
  clienteId: string;
  nome: string;
  municipio: string;
  uf: string;
  lat: number;
  lon: number;
  areaHa: number;
}

/** Corpo d'água / área crítica usada como geofence do MVP. */
export interface Geofence {
  id: string;
  fazendaId: string;
  nome: string;
  tipo: "corpo_agua" | "area_alagavel" | "declive" | "restricao";
  /** Polígono simples em [lat, lon]. */
  pontos: Array<[number, number]>;
}

export interface Dispositivo {
  id: string;
  /** Identificador enviado ao Traccar (campo "id" do protocolo OsmAnd). */
  deviceId: string;
  firmware: string;
  modeloHardware: string;
  provisionadoEm: string;
  intervaloReporteS: number;
  simulado: boolean;
}

export interface Equipamento {
  id: string;
  nome: string;
  tipo: "trator" | "colheitadeira" | "pulverizador" | "carreta";
  modelo: string;
  ano: number;
  fazendaId: string;
  dispositivoId: string;
  condutor: string;
  valorSeguradoBRL: number;
}

/** Pacote de telemetria equivalente ao enviado pelo ESP32 via protocolo OsmAnd. */
export interface Telemetria {
  id: string;
  deviceId: string;
  timestamp: string;
  lat: number;
  lon: number;
  velocidadeKmh: number;
  rumo: number;
  altitudeM: number;
  satelites: number;
  hdop: number;
  fixValido: boolean;
  posicaoFallback: boolean;
  ciclosFallback: number;
  picoImpactoG: number;
  imuAccelG: [number, number, number];
  imuGyroDps: [number, number, number];
  rssiWifi: number;
  tensaoAlimentacaoV: number;
  firmware: string;
  origem: OrigemDado;
  /** true quando gerado pelo simulador — nunca omitir. */
  simulado: boolean;
}

export interface FonteAmbiental {
  fonte: string;
  coletadoEm: string;
  idadeSegundos: number;
  cache: "hit" | "miss" | "expirado" | "indisponivel";
  celula: string;
}

export interface Features {
  distanciaAguaM: number;
  precipitacao1hMm: number;
  precipitacao24hMm: number;
  umidadeSoloPct: number;
  declividadePct: number;
  ventoKmh: number;
  picoImpactoG: number;
  velocidadeKmh: number;
  horasOperacaoContinua: number;
}

export type NomeFeature = keyof Features;

export interface Driver {
  feature: NomeFeature;
  rotulo: string;
  valor: number;
  unidade: string;
  contribuicao: number; // pontos de score (positivo = agrava)
  direcao: "agrava" | "protege";
  explicacao: string;
}

export interface Avaliacao {
  id: string;
  equipamentoId: string;
  timestamp: string;
  score: number;
  faixa: FaixaRisco;
  confianca: number;
  drivers: Driver[];
  features: Features;
  fontes: FonteAmbiental[];
  versaoModelo: string;
  dadosSinteticos: boolean;
  origem: OrigemDado;
  degradado: boolean;
  motivoDegradacao?: string;
  recomendacao: Recomendacao;
}

export interface Recomendacao {
  acao: string;
  detalheOperacional: string;
  narrativaCondutor: string;
  narrativaExecutiva: string;
  prazo: "imediato" | "1h" | "turno" | "planejado";
}

export interface Alerta {
  id: string;
  equipamentoId: string;
  fazendaId: string;
  criadoEm: string;
  atualizadoEm: string;
  severidade: Severidade;
  titulo: string;
  contexto: string;
  recomendacao: string;
  avaliacaoId: string;
  grupoId?: string;
  estado: "novo" | "reconhecido" | "em_tratativa" | "resolvido" | "descartado";
  classificacao?: "procedente" | "falso_positivo" | "ruido";
  origem: OrigemDado;
  degradado: boolean;
  linhaTempo: Array<{ em: string; texto: string; ator: string }>;
}

export interface AcaoIA {
  id: string;
  criadoEm: string;
  equipamentoId?: string;
  tipo:
    | "priorizacao"
    | "deterioracao"
    | "agrupamento"
    | "recomendacao"
    | "falso_positivo"
    | "resumo";
  titulo: string;
  justificativa: string;
  insumos: string[];
  confianca: number;
  versaoLogica: string;
  acaoSugerida: string;
  estado: "pendente" | "aceita" | "rejeitada" | "ignorada";
  degradado: boolean;
}

export interface RegistroAuditoria {
  id: string;
  em: string;
  ator: string;
  perfil: Perfil | "sistema" | "ia";
  tipo:
    | "inferencia"
    | "alerta"
    | "acao_ia"
    | "acao_usuario"
    | "config"
    | "simulacao"
    | "ingestao";
  entidade: string;
  entidadeId: string;
  resumo: string;
  insumos?: Record<string, unknown>;
  saidas?: Record<string, unknown>;
  versaoModelo?: string;
  origem: OrigemDado;
  dadosSinteticos: boolean;
  /** Chave de idempotência: mesmo evento não gera duas trilhas. */
  chave: string;
}

export interface EstadoEquipamento {
  equipamentoId: string;
  online: boolean;
  ultimoContato: string;
  telemetria: Telemetria;
  avaliacao: Avaliacao;
  historicoScore: Array<{ em: string; score: number }>;
  cenario: CenarioId;
  tendencia: "piorando" | "estavel" | "melhorando";
}

export type CenarioId =
  | "operacao_normal"
  | "chuva_forte"
  | "aproximacao_agua"
  | "dispositivo_offline"
  | "perda_gps"
  | "fallback_posicao"
  | "operacao_critica"
  | "telemetria_atrasada"
  | "impacto_anomalo"
  | "transporte";

export interface Politicas {
  limiarModerado: number;
  limiarAlto: number;
  limiarCritico: number;
  distanciaAguaCriticaM: number;
  precipitacaoAlertaMm: number;
  impactoAlertaG: number;
  minutosOffline: number;
  agruparAlertas: boolean;
  silenciarDegradado: boolean;
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  clienteId?: string;
  fazendasPermitidas: string[];
  ativo: boolean;
}
