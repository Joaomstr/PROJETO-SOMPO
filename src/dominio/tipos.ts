/**
 * Tipos de domínio do sistema de gestão de risco agrícola (Challenge Sompo).
 * Toda a nomenclatura é em português do Brasil, alinhada aos anexos do projeto.
 */

import type { SaudePlaca } from "./saude-placa";

export type Perfil = "condutor" | "gestor" | "analista" | "tecnico" | "admin";

export type OrigemDado = "real" | "simulado" | "mock" | "degradado";

export type ModoOperacao = "real" | "simulado" | "hibrido";

export type FaixaRisco = "baixo" | "moderado" | "alto" | "critico";

export type Severidade = "info" | "atencao" | "alto" | "critico";

/** Contato de condutor de equipamento — cadastro simples, nome e telefone. */
export interface Condutor {
  nome: string;
  telefone: string;
}

export interface Cliente {
  id: string;
  /** PF: nome; PJ: razão social. */
  nome: string;
  apolice: string;
  segmento: string;
  tipo: "pf" | "pj";
  /** Só PF. */
  sobrenome: string;
  telefone: string;
  email: string;
  /** Só PF. */
  cpf: string;
  /** Só PJ. */
  cnpj: string;
  /** auth.users do usuário de acesso do cliente, quando criado. */
  usuarioAcesso: string | null;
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
  /** Nome do ZIP do CAR arquivado para esta fazenda ("" = nenhum). */
  carArquivoNome: string;
  /**
   * O que esta unidade é, para o gêmeo 3D: campo ou rua.
   *
   * Só `"urbano"` faz o gêmeo buscar edificações e vias na Overpass. O padrão é
   * `"rural"` porque é o que o produto é — e porque consultar um serviço
   * público compartilhado para uma fazenda no meio do mato gasta a cota de
   * todo mundo para receber vazio.
   */
  cenario: CenarioUnidade;
}

export type CenarioUnidade = "rural" | "urbano";

/** Corpo d'água / área crítica usada como geofence do MVP. */
export interface Geofence {
  id: string;
  fazendaId: string;
  nome: string;
  /**
   * `perimetro`, `reserva_legal` e `app` vêm do CAR do imóvel (fonte "car") e
   * alimentam os alertas de posição: fora do perímetro é possível furto; dentro
   * de Reserva Legal ou APP é área protegida. Os demais são áreas críticas.
   */
  tipo:
    | "corpo_agua"
    | "area_alagavel"
    | "declive"
    | "restricao"
    | "perimetro"
    | "reserva_legal"
    | "app";
  /** Polígono simples em [lat, lon]. */
  pontos: Array<[number, number]>;
}

/** Rastreador provisionado (linha de `dispositivos_campo`, nomes de domínio). */
export interface Dispositivo {
  id: string;
  /** Identificador que o firmware envia no campo `id`/`device` do pacote. */
  deviceId: string;
  apelido: string;
  firmware: string;
  modeloHardware: string;
  provisionadoEm: string;
  intervaloReporteS: number;
  equipamentoId: string;
  fazendaId: string;
  ativo: boolean;
  ultimoContato: string | null;
  temGps: boolean;
  temCan: boolean;
  tokenPrefixo: string | null;
}

export interface Equipamento {
  id: string;
  nome: string;
  tipo: "trator" | "colheitadeira" | "pulverizador" | "carreta";
  modelo: string;
  ano: number;
  fazendaId: string;
  condutor: string;
  /** N condutores com contato; `condutor` (texto) fica por compatibilidade. */
  condutores: Condutor[];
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

/**
 * Bloco embarcado do rastreador SAM-001: o que o hardware mede do próprio
 * equipamento (motor, óleo, chassi, cabine) e o que ele lê do barramento CAN
 * da ECU do trator.
 *
 * Só existe quando o dispositivo físico reporta esses sensores — o simulador de
 * frota não os produz. Ausência nunca é preenchida com zero: quem monta este
 * objeto usa valores neutros documentados (ver `MECANICAS_NEUTRAS` em risco.ts),
 * para que um sensor faltando jamais vire agravante nem atenuante inventado.
 */
export interface FeaturesMecanicas {
  /** DS18B20 (J1) acoplado ao bloco do motor / sistema de arrefecimento. */
  temperaturaMotorC: number;
  /** Sensor 0–10 bar (J5) no circuito hidráulico/óleo — risco na queda e no pico. */
  pressaoOleoBar: number;
  /** Inclinação do chassi (MPU6050, J2) em graus: eixo de risco de tombamento. */
  inclinacaoGraus: number;
  /** Magnitude horizontal do acelerômetro (MPU6050, J2), convertida para g. */
  vibracaoG: number;
  /** Rotação do motor lida do barramento CAN (SN65HVD230). */
  rpmMotor: number;
  /** Carga do motor em % lida do barramento CAN. */
  cargaMotorPct: number;
  /** DHT22 (J3) na cabine/compartimento. */
  temperaturaAmbienteC: number;
  umidadeArPct: number;
}

export type NomeFeatureMecanica = keyof FeaturesMecanicas;

/**
 * Leituras do barramento CAN que NÃO entram no score.
 *
 * Um código de falha da ECU é uma afirmação do fabricante, não uma
 * probabilidade estimada por nós — vira alerta direto, com severidade própria,
 * em vez de virar mais um peso diluído na soma. Combustível e horímetro são
 * contexto operacional, não risco.
 */
export interface LeiturasCAN {
  nivelCombustivelPct?: number;
  /** Horímetro total do motor (acumulado da vida da máquina). */
  horasMotor?: number;
  /** Código de falha (DTC) reportado pela ECU, se houver. */
  codigoFalha?: string;
}

export interface Driver {
  feature: NomeFeature | NomeFeatureMecanica;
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
  /** Presente apenas quando o pacote veio de um rastreador com sensores mecânicos (SAM-001). */
  featuresMecanicas?: FeaturesMecanicas;
  /** Decomposição do score final nos dois eixos de risco, quando há bloco mecânico. */
  scoreAmbiental?: number;
  scoreMecanico?: number;
  /** Score calculado a bordo pelo firmware, guardado para conferência — nunca substitui o do servidor. */
  scoreDispositivo?: number;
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
  /** De onde o alerta veio: ambiental, mecanico, can, perimetro ou area_protegida. */
  eixo?: string;
  linhaTempo: Array<{ em: string; texto: string; ator: string }>;
}

export interface AcaoIA {
  id: string;
  criadoEm: string;
  equipamentoId?: string;
  tipo:
    "priorizacao" | "deterioracao" | "agrupamento" | "recomendacao" | "falso_positivo" | "resumo";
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
  tipo: "inferencia" | "alerta" | "acao_ia" | "acao_usuario" | "config" | "simulacao" | "ingestao";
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
  /** deviceId do rastreador que originou a última telemetria. */
  deviceId: string;
  online: boolean;
  ultimoContato: string;
  telemetria: Telemetria;
  avaliacao: Avaliacao;
  historicoScore: Array<{ em: string; score: number }>;
  tendencia: "piorando" | "estavel" | "melhorando";
  /**
   * Saúde da placa componente por componente, lida do último pacote de perfil
   * `physical` — nunca do simulador 3D nem da bancada Wokwi, mesmo quando um
   * deles mandou depois. Este painel existe para dizer que peça do hardware
   * está funcionando: uma luz verde acesa por pacote simulado responderia a
   * pergunta errada, e de forma convincente.
   *
   * `null` enquanto nenhuma placa física reportou este equipamento. Carrega os
   * próprios carimbos de tempo porque a leitura pode ser mais velha que
   * `ultimoContato`, que é do último pacote de qualquer origem.
   */
  placa: {
    saude: SaudePlaca;
    /** Quando a placa mediu. Com a fila da RC2, pode ser bem antes do recebimento. */
    medidaEm: string;
    recebidaEm: string;
    /** A PLACA está dentro da janela de contato — não o equipamento. */
    online: boolean;
  } | null;
}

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

/** Papel REAL do usuário (tabela papeis_usuario) — o que o IAM consulta; `perfil` é só a lente. */
export type PapelReal = "superadmin" | "admin" | "gestor" | "analista" | "tecnico" | "condutor";

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  papel?: PapelReal;
  /** Usuário pertencente a um cliente segurado: enxerga todas as fazendas dele. */
  clienteId?: string;
  fazendasPermitidas: string[];
  ativo: boolean;
}
