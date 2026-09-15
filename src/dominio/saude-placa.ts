/**
 * Saúde da placa física SAM-001.3, componente por componente.
 *
 * POR QUE ISTO EXISTE
 * O alerta dizia "risco crítico · Pressão do óleo" e ninguém sabia se o
 * problema era o sensor, a placa ou a máquina. A REV11 manda em todo pacote o
 * que responde isso: o código do alarme que o buzzer toca, a máscara de sensores
 * com falha confirmada e a validade de cada leitura. Este módulo traduz isso numa
 * luz por componente e no ritmo dos LEDs da própria placa.
 *
 * ESPELHO DO FIRMWARE, NÃO INTERPRETAÇÃO
 * Cada regra aqui tem par no firmware REV11 (RC2 a RC4), e o comentário diz onde.
 * Quando a placa e a tela discordam, a tela está errada. Foi comparando as duas,
 * em 15/09/2026, que apareceram o limite de falha do J5 (0,30 V na REV11, não os
 * 0,25 V da REV J) e o RSSI 0 que a placa manda quando está sem Wi-Fi.
 *
 * DUAS FONTES, SEPARADAS DE PROPÓSITO
 * - a PLACA: o que o firmware julga e sinaliza, com limiares de demonstração que
 *   mudam de revisão (o motor avisa a 24 °C na RC2 e a 40 °C da RC3 em diante);
 * - a PLATAFORMA: o risco que o modelo do servidor atribui à leitura.
 * O alarme de pressão da placa vem desligado: o J5 pode estar em risco crítico
 * para a plataforma com o buzzer mudo. Uma luz só esconderia essa diferença.
 *
 * Dado ausente vira "sem leitura", nunca zero: 0 bar é emergência, não silêncio.
 */
import type { Tables } from "../integrations/supabase/types";
import { faixaDe } from "./risco";
import type { Driver, FaixaRisco, Politicas } from "./tipos";

export type IdComponente = "j1" | "j2" | "j3" | "j4" | "j5" | "j7" | "wifi";

export type Luz = "verde" | "amarelo" | "vermelho" | "cinza";

/**
 * O que a própria placa diz do componente.
 * `confirmando`: a leitura veio inválida, mas o firmware só declara falha depois
 * de 3 s seguidos — até lá a placa não acusa nada, e a tela também não.
 */
export type EstadoNaPlaca =
  "ok" | "atencao" | "critico" | "falha" | "confirmando" | "aguardando" | "sem_dado";

/** Ritmo de um LED da PCB, igual ao `applyOutputs` do alerts.cpp. */
export type RitmoLed = "apagado" | "aceso" | "pisca_1s" | "pisca_300ms" | "pulso_duplo" | "codigo";

export interface ComponentePlaca {
  id: IdComponente;
  /** Como o firmware declara o sensor no pacote (`motor.sensor`, `can.protocol`…). */
  sensor: string | null;
  /** Leitura pronta para exibir. "sem leitura" quando não há — nunca um zero inventado. */
  leitura: string;
  /** Diagnóstico cru que a placa manda: contadores, tensão no pino, erros de barramento. */
  detalhe: string | null;
  luz: Luz;
  piscando: boolean;
  /** É por este componente que o buzzer está tocando agora. */
  apitando: boolean;
  placa: { estado: EstadoNaPlaca; motivo: string | null };
  /** `null` quando o modelo de risco não usa este componente ou não há leitura dele. */
  plataforma: { faixa: FaixaRisco; motivo: string } | null;
}

export interface SaudePlaca {
  /**
   * "pacote": REV11, com alarme, máscara de falhas e rede.
   * "colunas": firmware anterior; sabe só o que foi para as colunas do banco.
   */
  fonte: "pacote" | "colunas";
  buzzer: {
    apitando: boolean;
    /** Bipes por ciclo — o código do firmware: 1 J3, 2 J1, 3 J2, 4 J5, 5 J4, 6 vários. */
    bipes: number;
    nivel: "normal" | "atencao" | "critico";
    codigo: string | null;
    explicacao: string;
    observacao: string | null;
  };
  /** LED2 a LED5 da PCB, no ritmo em que o firmware os acende. */
  leds: { sistema: RitmoLed; sensor: RitmoLed; comunicacao: RitmoLed; alerta: RitmoLed };
  componentes: ComponentePlaca[];
  /** Os limiares da revisão que ESTE pacote declarou — é com eles que a tela fala. */
  regras: RegrasFirmware;
  /** O pacote REV11 como a placa mandou, para conferir a tela contra ele. */
  pacote: Record<string, unknown> | null;
}

export type LinhaPlaca = Pick<
  Tables<"eventos_telemetria">,
  | "bruto"
  | "ds18b20_ok"
  | "dht22_ok"
  | "mpu6050_ok"
  | "temperatura_motor_c"
  | "temperatura_ambiente_c"
  | "umidade_ar_pct"
  | "inclinacao_graus"
  | "vibracao_g"
  | "pressao_bar"
  | "pressao_entrada_v"
  | "fix_valido"
  | "satelites"
  | "hdop"
  | "rpm_motor"
  | "velocidade_kmh"
  | "rssi_wifi"
  | "alerta_dispositivo"
>;

export const NOME_COMPONENTE: Record<IdComponente, string> = {
  j1: "J1 · temperatura do motor",
  j2: "J2 · inclinação e impacto",
  j3: "J3 · ar da cabine",
  j4: "J4 · GPS",
  j5: "J5 · pressão",
  j7: "J7 · CAN",
  wifi: "Wi-Fi",
};

/* ------------------------------------------------------------------ */
/* Constantes espelhadas do firmware REV11                             */
/* ------------------------------------------------------------------ */

/** `API_QUEUE_SIZE` (config.h). */
const FILA_DA_PLACA = 30;

/** `pressureVoltageValid` (sam_math.h): 0,5–4,5 V com 0,20 V de folga. */
const FAIXA_FIRMWARE_SEN0257 = { min: 0.3, max: 4.7 };

/**
 * Faixa em que o SERVIDOR converte em bar: 0,5–4,5 V com 2% de folga em
 * `pressaoEmBar` (rev-j.ts). Entre esta faixa e a do firmware, a placa diz "ok"
 * e não existe bar — e a placa satura em 0 bar, que o servidor não repete.
 */
const CURVA_SERVIDOR_SEN0257 = { min: 0.42, max: 4.58 };

/** `ALERT_PULSE_ON_MS` e `ALERT_PULSE_OFF_MS` (config.h), iguais em toda a REV11. */
export const PULSO_LIGADO_MS = 150;
export const PULSO_DESLIGADO_MS = 180;

/** `TELEMETRY_INTERVAL_MS`: a placa mede uma amostra por segundo em toda a REV11. */
const INTERVALO_DE_MEDIDA_MS = 1000;

/**
 * Os números do firmware que a tela repete, por revisão.
 *
 * A RC3 mexeu nos dois que aparecem no painel: o motor passou a avisar em 40 °C
 * (eram 24 °C, de bancada) e os grupos de bipes passaram a repetir a cada 3 s
 * (eram 6 s). A RC4 manteve esses e passou a mandar 1 amostra a cada 5 s, em vez
 * de todas. Fixar uma revisão aqui faria a tela descrever o buzzer errado assim
 * que a placa fosse regravada, sem nenhum sinal de que mudou — por isso os
 * números vêm de `firmware_version`, que o próprio pacote declara.
 *
 * Nenhum destes limiares é de segurança de máquina: são de demonstração.
 */
export interface RegrasFirmware {
  /** Como chamar a revisão na tela ("RC4"), ou `null` quando o pacote não diz. */
  rotulo: string | null;
  /** `ALERT_CODE_CYCLE_MS`: de quanto em quanto tempo o grupo de bipes repete. */
  cicloCodigoMs: number;
  /** `API_UPLOAD_INTERVAL_MS`, ou o intervalo de medida quando a revisão envia tudo. */
  envioMs: number;
  motorLigaC: number;
  motorDesligaC: number;
  ambienteLigaC: number;
  ambienteDesligaC: number;
}

type Limiares = Omit<RegrasFirmware, "rotulo">;

/** `config.h` da RC2, a que está gravada na placa da bancada. */
const LIMIARES_RC2: Limiares = {
  cicloCodigoMs: 6000,
  envioMs: INTERVALO_DE_MEDIDA_MS,
  motorLigaC: 24,
  motorDesligaC: 23,
  ambienteLigaC: 24,
  ambienteDesligaC: 23,
};

/** `config.h` da RC3: limiares de demonstração mais altos e ciclo de bipes mais curto. */
const LIMIARES_RC3: Limiares = {
  cicloCodigoMs: 3000,
  envioMs: INTERVALO_DE_MEDIDA_MS,
  motorLigaC: 40,
  motorDesligaC: 37,
  ambienteLigaC: 35,
  ambienteDesligaC: 33,
};

/** `config.h` da RC4: os limiares da RC3, com upload a cada 5 s. */
const LIMIARES_RC4: Limiares = { ...LIMIARES_RC3, envioMs: 5000 };

/**
 * `2.1.0-rev11-rc4-api-fix` → RC4. Sem `rcN` no nome a tela não inventa limiar:
 * fica com os números da revisão mais nova conhecida e devolve `rotulo: null`,
 * e é isso que faz os textos omitirem o valor em vez de afirmar um que talvez
 * não seja o que está gravado.
 */
export function regrasDoFirmware(versao: string | null): RegrasFirmware {
  const achado = /rc(\d+)/i.exec(versao ?? "");
  if (!achado) return { rotulo: null, ...LIMIARES_RC4 };
  const n = Number(achado[1] ?? 0);
  return { rotulo: `RC${n}`, ...(n >= 4 ? LIMIARES_RC4 : n === 3 ? LIMIARES_RC3 : LIMIARES_RC2) };
}

/** Códigos negativos que a camada de rede da placa grava em `last_http_code`. */
const CODIGO_HTTP_DA_PLACA: Record<number, string> = {
  [-1001]: "sem CA raiz",
  [-1002]: "falha ao abrir a conexão",
  [-1]: "conexão recusada",
  [-11]: "resposta não chegou no prazo",
};

/* ------------------------------------------------------------------ */
/* Leitura segura do pacote bruto                                      */
/* ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const texto = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

const fmt = (n: number, casas: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const SEM_LEITURA = "sem leitura";

/**
 * Quadros de uma animação SVG discreta que repete o `codedPulse` do firmware:
 * N pulsos de 150 ms separados por 180 ms, e silêncio até fechar o ciclo da
 * revisão (6 s na RC2, 3 s da RC3 em diante). É o ritmo do buzzer e do LED3 —
 * na tela, igual ao que se ouve na bancada.
 */
export function quadrosDoCodigo(
  bipes: number,
  cicloMs: number,
): { keyTimes: string; values: string } | null {
  if (!Number.isInteger(bipes) || bipes <= 0) return null;
  const passo = PULSO_LIGADO_MS + PULSO_DESLIGADO_MS;
  const tempos: number[] = [];
  const valores: string[] = [];
  for (let i = 0; i < bipes; i++) {
    tempos.push(i * passo, i * passo + PULSO_LIGADO_MS);
    valores.push("1", "0");
  }
  return {
    keyTimes: tempos.map((t) => (t / cicloMs).toFixed(4)).join(";"),
    values: valores.join(";"),
  };
}

/* ------------------------------------------------------------------ */
/* Alarme: código, bipes e máscara (alerts.cpp)                        */
/* ------------------------------------------------------------------ */

interface EntradaDoCodigo {
  id: IdComponente;
  estado: EstadoNaPlaca;
  motivo: string;
  /** Qual par liga/desliga de `regras` completa o motivo, quando há um. */
  limiar?: "motor" | "ambiente";
}

/** `alert.code` → componente e julgamento da placa (`chooseAlert`). */
const COMPONENTE_DO_CODIGO: Record<string, EntradaDoCodigo> = {
  MOTOR_TEMP_HIGH: {
    id: "j1",
    estado: "atencao",
    motivo: "acima do limiar de temperatura do firmware",
    limiar: "motor",
  },
  AMBIENT_TEMP_HIGH: {
    id: "j3",
    estado: "atencao",
    motivo: "ar acima do limiar do firmware",
    limiar: "ambiente",
  },
  EXCESSIVE_TILT: {
    id: "j2",
    estado: "critico",
    motivo: "inclinação acima do limiar de tombamento do firmware",
  },
  IMPACT_DETECTED: {
    id: "j2",
    estado: "critico",
    motivo: "impacto detectado (alarme segura por 5 s)",
  },
  PRESSURE_HIGH: { id: "j5", estado: "atencao", motivo: "pressão acima do limite do firmware" },
  MOTOR_TEMP_SENSOR_FAULT: { id: "j1", estado: "falha", motivo: "" },
  ENVIRONMENT_SENSOR_FAULT: { id: "j3", estado: "falha", motivo: "" },
  MOTION_SENSOR_FAULT: { id: "j2", estado: "falha", motivo: "" },
  PRESSURE_SENSOR_FAULT: { id: "j5", estado: "falha", motivo: "" },
  GPS_RECEIVER_FAULT: { id: "j4", estado: "falha", motivo: "" },
};

/**
 * O aviso de temperatura dá os dois números da revisão: o firmware liga o alarme
 * num valor e só desliga noutro, mais baixo (`updateAlerts`). Sem revisão
 * declarada no pacote, o texto não cita número nenhum — um limiar errado na tela
 * mandaria procurar defeito onde não há.
 */
function motivoDoCodigo(entrada: EntradaDoCodigo, regras: RegrasFirmware): string {
  if (!entrada.limiar || regras.rotulo === null) return entrada.motivo;
  const liga = entrada.limiar === "motor" ? regras.motorLigaC : regras.ambienteLigaC;
  const desliga = entrada.limiar === "motor" ? regras.motorDesligaC : regras.ambienteDesligaC;
  return `${entrada.motivo}: a ${regras.rotulo} liga em ${fmt(liga, 0)} °C e só desliga abaixo de ${fmt(desliga, 0)} °C`;
}

/** Bits de `alert.sensor_fault_mask` — o enum SensorFaultBit do telemetry.h. */
const BITS_DE_FALHA: ReadonlyArray<readonly [number, IdComponente]> = [
  [1, "j1"],
  [2, "j3"],
  [4, "j2"],
  [8, "j5"],
  [16, "j4"],
];

/** Motivo de uma falha que a placa CONFIRMOU (bit na máscara). */
const MOTIVO_FALHA_CONFIRMADA: Partial<Record<IdComponente, string>> = {
  j1: "falha confirmada: sem leitura válida há mais de 3 s (fio, pull-up de 4,7 kΩ ou sensor)",
  j3: "falha confirmada: DHT22 sem leitura válida há mais de 3 s",
  j2: "falha confirmada: MPU6050 sem resposta no I²C (0x68/0x69) há mais de 3 s",
  j5: "falha confirmada: tensão fora de 0,30–4,70 V há mais de 3 s (fio solto ou J5 sem 5 V)",
  j4: "falha confirmada: nenhum caractere da UART há mais de 3 s",
};

const MOTIVO_CONFIRMANDO =
  "leitura inválida neste pacote; a placa só acusa falha depois de 3 s seguidos (e nunca logo após ligar)";

/* ------------------------------------------------------------------ */
/* Risco da plataforma                                                 */
/* ------------------------------------------------------------------ */

/**
 * Qual conector mede cada fator do modelo. Velocidade fica de fora: vem do CAN
 * ou do GPS conforme o pacote, e pendurá-la num dos dois seria um palpite.
 */
const COMPONENTE_DO_FATOR: Partial<Record<Driver["feature"], IdComponente>> = {
  temperaturaMotorC: "j1",
  inclinacaoGraus: "j2",
  vibracaoG: "j2",
  picoImpactoG: "j2",
  temperaturaAmbienteC: "j3",
  umidadeArPct: "j3",
  pressaoOleoBar: "j5",
  rpmMotor: "j7",
  cargaMotorPct: "j7",
};

const ROTULO_FAIXA: Record<FaixaRisco, string> = {
  baixo: "baixo",
  moderado: "moderado",
  alto: "alto",
  critico: "crítico",
};

/**
 * O pior fator do componente, na mesma régua de faixa do score. Serve porque a
 * contribuição dos fatores mecânicos já é a severidade de 0 a 100 que a condição
 * justifica sozinha (DEFINICOES_MECANICAS em risco.ts).
 */
function riscoDoComponente(
  id: IdComponente,
  drivers: readonly Driver[],
  politicas: Politicas,
): ComponentePlaca["plataforma"] {
  let maior: Driver | null = null;
  for (const d of drivers) {
    if (d.direcao !== "agrava" || COMPONENTE_DO_FATOR[d.feature] !== id) continue;
    if (!maior || d.contribuicao > maior.contribuicao) maior = d;
  }
  if (!maior) return null;
  const faixa = faixaDe(maior.contribuicao, politicas);
  const valor = fmt(maior.valor, maior.unidade === "g" ? 2 : 1);
  const unidade = maior.unidade === "°" ? "°" : ` ${maior.unidade}`;
  return { faixa, motivo: `risco ${ROTULO_FAIXA[faixa]} · ${maior.rotulo} ${valor}${unidade}` };
}

/* ------------------------------------------------------------------ */
/* Luz                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Vermelho piscando: falha confirmada ou crítico na placa, ou risco alto/crítico
 * na plataforma. Amarelo piscando: a placa pede atenção. Amarelo fixo: aguardando
 * (GPS sem fix, CAN sem quadros), leitura inválida ainda não confirmada, ou risco
 * moderado. Cinza: nada a dizer sobre o componente.
 */
export function decidirLuz(
  placa: EstadoNaPlaca,
  faixa: FaixaRisco | null,
): { luz: Luz; piscando: boolean } {
  if (placa === "falha" || placa === "critico" || faixa === "critico" || faixa === "alto") {
    return { luz: "vermelho", piscando: true };
  }
  if (placa === "atencao") return { luz: "amarelo", piscando: true };
  if (placa === "confirmando" || placa === "aguardando" || faixa === "moderado") {
    return { luz: "amarelo", piscando: false };
  }
  if (placa === "sem_dado") return { luz: "cinza", piscando: false };
  return { luz: "verde", piscando: false };
}

const GRAVIDADE_NA_PLACA: Record<EstadoNaPlaca, number> = {
  sem_dado: 0,
  ok: 1,
  aguardando: 2,
  confirmando: 3,
  atencao: 4,
  falha: 5,
  critico: 6,
};
const maisGrave = (a: EstadoNaPlaca, b: EstadoNaPlaca) =>
  GRAVIDADE_NA_PLACA[a] >= GRAVIDADE_NA_PLACA[b] ? a : b;

/* ------------------------------------------------------------------ */
/* Diagnóstico                                                         */
/* ------------------------------------------------------------------ */

interface Rascunho {
  sensor: string | null;
  leitura: string;
  detalhe: string | null;
  estado: EstadoNaPlaca;
  motivo: string | null;
  /** A leitura existe? Sem ela, a plataforma não tem o que julgar do componente. */
  temLeitura: boolean;
}

/**
 * Qual pacote o diagnóstico da placa pode usar: o mais recente de perfil
 * `physical`, e só ele.
 *
 * `physical` é o valor que apenas o firmware rodando no ESP32 grava. Tudo o
 * mais — `simulador-3d`, `wokwi`, um perfil novo que alguém invente amanhã, ou
 * a ausência do campo — é bancada e não pode acender luz de componente: a
 * pergunta que este painel responde é que peça do hardware está funcionando, e
 * uma luz verde acesa por dado simulado responde outra pergunta de forma
 * convincente. Errar para "isto não é a placa" é reversível; o contrário não.
 *
 * Espera `linhas` do mais recente para o mais antigo, que é como as consultas
 * de telemetria já ordenam. Devolve `null` quando nenhuma placa física falou —
 * caso em que a tela mostra o vazio, em vez de um diagnóstico emprestado.
 */
export function ultimoPacoteFisico<T extends { perfil: string | null }>(
  linhas: readonly T[],
): T | null {
  return linhas.find((l) => l.perfil === "physical") ?? null;
}

export function diagnosticarPlaca(
  linha: LinhaPlaca,
  drivers: readonly Driver[],
  politicas: Politicas,
): SaudePlaca {
  const pacote = obj(obj(linha.bruto)?.["rev11"]);
  return pacote
    ? doPacote(pacote, linha, drivers, politicas)
    : dasColunas(linha, drivers, politicas);
}

function montarComponentes(
  rascunhos: Record<IdComponente, Rascunho>,
  drivers: readonly Driver[],
  politicas: Politicas,
  apitando: ReadonlySet<IdComponente>,
): ComponentePlaca[] {
  const ids: IdComponente[] = ["j1", "j2", "j3", "j4", "j5", "j7", "wifi"];
  return ids.map((id): ComponentePlaca => {
    const r = rascunhos[id];
    const plataforma = r.temLeitura ? riscoDoComponente(id, drivers, politicas) : null;
    const { luz, piscando } = decidirLuz(r.estado, plataforma?.faixa ?? null);
    return {
      id,
      sensor: r.sensor,
      leitura: r.leitura,
      detalhe: r.detalhe,
      luz,
      piscando,
      apitando: apitando.has(id),
      placa: { estado: r.estado, motivo: r.motivo },
      plataforma,
    };
  });
}

/** Estado pela validade da leitura: inválida só vira falha quando a máscara confirmar. */
function estadoDaLeitura(valida: boolean | null): EstadoNaPlaca {
  if (valida === false) return "confirmando";
  if (valida === true) return "ok";
  return "sem_dado";
}

function doPacote(
  pacote: Obj,
  linha: LinhaPlaca,
  drivers: readonly Driver[],
  politicas: Politicas,
): SaudePlaca {
  const regras = regrasDoFirmware(texto(pacote["firmware_version"]));
  const alerta = obj(pacote["alert"]);
  const ativo = bool(alerta?.["active"]) === true;
  const codigo = texto(alerta?.["code"]);
  const bipes = num(alerta?.["pulse_code"]) ?? 0;
  const nivelBruto = texto(alerta?.["level"]);
  const nivel: SaudePlaca["buzzer"]["nivel"] =
    nivelBruto === "critical" ? "critico" : nivelBruto === "warning" ? "atencao" : "normal";
  const mascara = num(alerta?.["sensor_fault_mask"]) ?? 0;
  const confirmados = new Set(
    BITS_DE_FALHA.filter(([bit]) => (mascara & bit) !== 0).map(([, id]) => id),
  );

  // Por quem o buzzer toca. Falha múltipla toca pelos bits da máscara; os demais
  // códigos apontam um componente só. Uma falha confirmada escondida atrás de um
  // alarme de maior prioridade (impacto, tombamento) aparece em vermelho, mas não
  // "apitando": o LED3 e o buzzer da placa estão tocando outro código.
  const apitando = new Set<IdComponente>();
  const doCodigo = codigo ? COMPONENTE_DO_CODIGO[codigo] : undefined;
  if (ativo && codigo === "MULTIPLE_SENSOR_FAULT") confirmados.forEach((id) => apitando.add(id));
  else if (ativo && doCodigo) apitando.add(doCodigo.id);

  const rascunhos = rascunhosDoPacote(pacote, linha, regras);
  for (const id of confirmados) {
    const r = rascunhos[id];
    r.estado = maisGrave(r.estado, "falha");
    const confirmado = MOTIVO_FALHA_CONFIRMADA[id];
    // No GPS a causa específica (nenhum byte x UART que parou) vale mais que o
    // aviso genérico: as duas vão juntas.
    r.motivo =
      confirmado && id === "j4" && r.motivo
        ? `${confirmado}: ${r.motivo}`
        : (confirmado ?? r.motivo);
  }
  if (ativo && doCodigo && doCodigo.estado !== "falha") {
    const r = rascunhos[doCodigo.id];
    r.estado = maisGrave(r.estado, doCodigo.estado);
    r.motivo = motivoDoCodigo(doCodigo, regras);
  }

  const nomes = [...apitando].map((id) => NOME_COMPONENTE[id]);
  const explicacao = !ativo
    ? "em silêncio"
    : nomes.length
      ? `${bipes} ${bipes === 1 ? "bipe" : "bipes"} a cada ${regras.cicloCodigoMs / 1000} s: ${nomes.join(", ")}`
      : `tocando (${codigo ?? "código não informado"})`;

  const rede = obj(pacote["network"]);
  const plataformaRede = obj(rede?.["platform"]);
  const localRede = obj(rede?.["local_api"]);
  const destinoConfigurado =
    bool(plataformaRede?.["configured"]) === true || bool(localRede?.["configured"]) === true;
  const algumDestinoOk =
    (bool(plataformaRede?.["configured"]) === true && bool(plataformaRede?.["last_ok"]) === true) ||
    (bool(localRede?.["configured"]) === true && bool(localRede?.["last_ok"]) === true);
  const wifi = bool(rede?.["wifi_connected"]);

  return {
    fonte: "pacote",
    buzzer: {
      apitando: ativo,
      bipes,
      nivel,
      codigo,
      explicacao,
      // O guia da RC2: só com USB o barramento de 5 V fica sem alimentação, e o
      // buzzer não soa mesmo com o firmware mandando tocar.
      observacao: ativo
        ? "o firmware está mandando tocar; o som só sai com 12–24 V no P1 (só USB não alimenta o buzzer)"
        : null,
    },
    leds: {
      sistema: "pisca_1s",
      sensor: ativo ? "codigo" : "aceso",
      comunicacao: !destinoConfigurado
        ? "pisca_1s"
        : wifi === false
          ? "pisca_300ms"
          : !algumDestinoOk
            ? "pulso_duplo"
            : "aceso",
      alerta: nivel === "critico" ? "pisca_300ms" : nivel === "atencao" ? "pisca_1s" : "apagado",
    },
    componentes: montarComponentes(rascunhos, drivers, politicas, apitando),
    regras,
    pacote,
  };
}

function rascunhosDoPacote(
  pacote: Obj,
  linha: LinhaPlaca,
  regras: RegrasFirmware,
): Record<IdComponente, Rascunho> {
  const motor = obj(pacote["motor"]);
  const ambiente = obj(pacote["environment"]);
  const movimento = obj(pacote["motion"]);
  const pressao = obj(pacote["pressure"]);
  const local = obj(pacote["location"]);
  const can = obj(pacote["can"]);
  const rede = obj(pacote["network"]);

  /* ---- J1 · sensor 1-Wire (sensors.cpp, serviceOneWire) ---- */
  const tMotor = num(motor?.["temperature_c"]);
  const eJ1 = estadoDaLeitura(bool(motor?.["valid"]));
  const j1: Rascunho = {
    sensor: texto(motor?.["sensor"]),
    leitura: tMotor !== null ? `${fmt(tMotor, 1)} °C` : SEM_LEITURA,
    detalhe: null,
    estado: eJ1,
    motivo: eJ1 === "confirmando" ? MOTIVO_CONFIRMANDO : null,
    temLeitura: tMotor !== null,
  };

  /* ---- J2 · MPU6050 (serviceMpu) ---- */
  const incl = num(movimento?.["tilt_deg"]);
  const vib = num(movimento?.["vibration_rms_g"]);
  const pico = num(movimento?.["impact_peak_g"]);
  const roll = num(movimento?.["roll_deg"]);
  const pitch = num(movimento?.["pitch_deg"]);
  const impacto = bool(movimento?.["impact_detected"]) === true;
  const eJ2 = estadoDaLeitura(bool(movimento?.["valid"]));
  const j2: Rascunho = {
    sensor: texto(movimento?.["sensor"]),
    leitura:
      incl !== null
        ? `${fmt(incl, 1)}° · ${vib !== null ? `${fmt(vib, 2)} g` : "vibração sem leitura"}${impacto ? " · impacto" : ""}`
        : SEM_LEITURA,
    detalhe:
      roll !== null && pitch !== null
        ? `rolagem ${fmt(roll, 1)}° · arfagem ${fmt(pitch, 1)}°${pico !== null ? ` · pico ${fmt(pico, 2)} g` : ""} (zere com ZERO_IMU no serial)`
        : null,
    estado: eJ2,
    motivo: eJ2 === "confirmando" ? MOTIVO_CONFIRMANDO : null,
    temLeitura: incl !== null,
  };

  /* ---- J3 · DHT22 (serviceDht) ---- */
  const tAr = num(ambiente?.["temperature_c"]);
  const umid = num(ambiente?.["humidity_pct"]);
  const eJ3 = estadoDaLeitura(bool(ambiente?.["valid"]));
  const j3: Rascunho = {
    sensor: texto(ambiente?.["sensor"]),
    leitura:
      tAr !== null
        ? `${fmt(tAr, 1)} °C · ${umid !== null ? `${fmt(umid, 0)} %` : "umidade sem leitura"}`
        : SEM_LEITURA,
    detalhe: null,
    estado: eJ3,
    motivo: eJ3 === "confirmando" ? MOTIVO_CONFIRMANDO : null,
    temLeitura: tAr !== null,
  };

  /* ---- J4 · GPS NMEA (gps.cpp) ---- */
  const diagGps = obj(local?.["diagnostics"]);
  const caracteres = num(diagGps?.["chars_processed"]);
  const falhasChecksum = num(diagGps?.["checksum_failed"]);
  const sentencasComFix = num(diagGps?.["sentences_with_fix"]);
  const gpsLigado = bool(local?.["enabled"]);
  const receptor = bool(local?.["receiver_online"]);
  const fix = bool(local?.["fix_valid"]);
  const sat = num(local?.["satellites"]);
  const hdop = num(local?.["hdop"]);
  const detalheGps =
    caracteres !== null
      ? `${fmt(caracteres, 0)} caracteres · ${fmt(falhasChecksum ?? 0, 0)} falhas de checksum · ${fmt(sentencasComFix ?? 0, 0)} sentenças com fix`
      : null;
  let j4: Rascunho;
  if (gpsLigado === false) {
    j4 = {
      sensor: texto(local?.["sensor"]),
      leitura: "desativado",
      detalhe: null,
      estado: "sem_dado",
      motivo: "GPS desligado no firmware (GPS_ENABLED)",
      temLeitura: false,
    };
  } else if (receptor === false) {
    // O guia da placa separa as causas pelos contadores da UART.
    const causa =
      caracteres === 0
        ? "nenhum byte desde que ligou: TX/RX invertidos ou GPS sem alimentação"
        : "a UART parou de receber há mais de 3 s";
    j4 = {
      sensor: texto(local?.["sensor"]),
      leitura: "sem dados na UART",
      detalhe: detalheGps,
      estado: "confirmando",
      motivo: causa,
      temLeitura: false,
    };
  } else if (fix === true) {
    j4 = {
      sensor: texto(local?.["sensor"]),
      leitura: `${sat !== null ? fmt(sat, 0) : "?"} sat${hdop !== null ? ` · HDOP ${fmt(hdop, 1)}` : ""}`,
      detalhe: detalheGps,
      estado: "ok",
      motivo: null,
      temLeitura: true,
    };
  } else {
    const baudSuspeito =
      (falhasChecksum ?? 0) > 0 && (sentencasComFix ?? 0) === 0 && (caracteres ?? 0) > 0;
    j4 = {
      sensor: texto(local?.["sensor"]),
      leitura: "sem fix",
      detalhe: detalheGps,
      estado: "aguardando",
      motivo: baudSuspeito
        ? "bytes chegando com falhas de checksum e nenhum fix: confira o baud (SAM_GPS_BAUD)"
        : "receptor falando, aguardando satélites — normal em ambiente fechado",
      temLeitura: false,
    };
  }

  /* ---- J5 · SEN0257 (servicePressure) ---- */
  const tensao = num(pressao?.["sensor_voltage_v"]) ?? linha.pressao_entrada_v;
  const tensaoPino = num(pressao?.["adc_voltage_v"]);
  const barPlaca = num(pressao?.["bar"]);
  const bar = linha.pressao_bar;
  const eJ5 = estadoDaLeitura(bool(pressao?.["valid"]));
  const abaixo = bar === null && tensao !== null && tensao < CURVA_SERVIDOR_SEN0257.min;
  const acima = bar === null && tensao !== null && tensao > CURVA_SERVIDOR_SEN0257.max;
  // A razão que o FIRMWARE usa para reconstruir a tensão do sensor
  // (PRESSURE_DIVIDER_RATIO). Sai do pacote, mas não é medida: pino ÷ sensor dá
  // essa constante por construção. Diz qual R11 o firmware supõe (0,455 = 12 kΩ,
  // 0,500 = 10 kΩ); qual está soldado, só o multímetro diz.
  const divisor = tensaoPino !== null && tensao !== null && tensao > 0 ? tensaoPino / tensao : null;
  const j5: Rascunho = {
    sensor: texto(pressao?.["sensor"]),
    leitura:
      tensao === null
        ? SEM_LEITURA
        : bar !== null
          ? `${fmt(tensao, 2)} V → ${fmt(bar, 1)} bar`
          : `${fmt(tensao, 2)} V · ${abaixo || acima ? "fora da curva" : "sem calibração"}`,
    detalhe:
      tensaoPino !== null
        ? `GPIO34: ${fmt(tensaoPino, 3)} V${divisor !== null ? ` · divisor do firmware ${fmt(divisor, 3)} (supõe R11 de ${fmt(10 * (1 / divisor - 1), 1)} kΩ)` : ""}${barPlaca !== null ? ` · a placa calcula ${fmt(barPlaca, 1)} bar` : ""}`
        : null,
    estado: eJ5 === "ok" && (abaixo || acima) ? "aguardando" : eJ5,
    motivo:
      eJ5 === "confirmando"
        ? `tensão fora de ${fmt(FAIXA_FIRMWARE_SEN0257.min, 2)}–${fmt(FAIXA_FIRMWARE_SEN0257.max, 2)} V: ${MOTIVO_CONFIRMANDO}`
        : abaixo
          ? "abaixo do início da curva (0,5 V = 0 bar): a placa aceita, mas o servidor não converte em bar — sensor sem pressão aplicada ou J5 sem 5 V"
          : acima
            ? "acima do fim da curva (4,5 V = 16 bar): a placa aceita, mas o servidor não converte em bar"
            : null,
    temLeitura: bar !== null,
  };

  /* ---- J7 · CAN J1939 (can_reader.cpp) ---- */
  const diagCan = obj(can?.["diagnostics"]);
  const driverCan = bool(can?.["driver_ready"]);
  const barramento = bool(can?.["online"]);
  const recuperando = bool(can?.["recovering"]) === true;
  const rpm = num(can?.["engine_rpm"]);
  const vel = num(can?.["vehicle_speed_kmh"]);
  const horas = num(can?.["engine_hours"]);
  const quadros = num(can?.["frames_received"]);
  const errosBarramento = num(diagCan?.["bus_errors"]) ?? 0;
  const busOff = num(diagCan?.["bus_off"]) ?? 0;
  const protocolo = texto(can?.["protocol"]);
  const taxa = num(can?.["bitrate_kbps"]);
  const detalheCan =
    quadros !== null
      ? `${fmt(quadros, 0)} quadros${horas !== null ? ` · ${fmt(horas, 1)} h de motor` : ""}${errosBarramento ? ` · ${fmt(errosBarramento, 0)} erros de barramento` : ""}${busOff ? ` · ${fmt(busOff, 0)} bus-off` : ""}`
      : null;
  const sensorCan = protocolo
    ? `${protocolo}${taxa !== null ? ` · ${fmt(taxa, 0)} kbit/s` : ""}`
    : null;
  let j7: Rascunho;
  if (driverCan === false) {
    j7 = {
      sensor: sensorCan,
      leitura: "transceptor parado",
      detalhe: detalheCan,
      estado: "falha",
      motivo: "driver TWAI não iniciou (U4 SN65HVD230)",
      temLeitura: false,
    };
  } else if (recuperando) {
    j7 = {
      sensor: sensorCan,
      leitura: "bus-off",
      detalhe: detalheCan,
      estado: "falha",
      motivo:
        "o controlador parou por excesso de erros e está se recuperando: terminação de 120 Ω, CANH/CANL invertidos ou bitrate diferente",
      temLeitura: false,
    };
  } else if (barramento === false) {
    j7 = {
      sensor: sensorCan,
      leitura: "sem quadros",
      detalhe: detalheCan,
      estado: "aguardando",
      motivo: "barramento sem tráfego há mais de 3 s: ECU desligada, CANH/CANL ou terminação",
      temLeitura: false,
    };
  } else if (barramento === true) {
    j7 = {
      sensor: sensorCan,
      leitura:
        rpm !== null
          ? `${fmt(rpm, 0)} rpm${vel !== null ? ` · ${fmt(vel, 1)} km/h` : ""}`
          : "online · sem RPM",
      detalhe: detalheCan,
      estado: "ok",
      motivo: null,
      temLeitura: rpm !== null,
    };
  } else {
    j7 = {
      sensor: sensorCan,
      leitura: SEM_LEITURA,
      detalhe: null,
      estado: "sem_dado",
      motivo: null,
      temLeitura: false,
    };
  }

  /* ---- Wi-Fi e fila (network.cpp) ---- */
  const conectado = bool(rede?.["wifi_connected"]);
  // A placa manda RSSI 0 quando está sem Wi-Fi. 0 dBm seria o sinal mais forte
  // possível, então nesse caso não há sinal a mostrar.
  const rssi = conectado === false ? null : (num(rede?.["wifi_rssi"]) ?? linha.rssi_wifi);
  const plataforma = obj(rede?.["platform"]);
  const fila = num(plataforma?.["queued_packets"]);
  const descartados = num(plataforma?.["dropped_packets"]);
  const ultimoOk = bool(plataforma?.["last_ok"]);
  const codigoHttp = num(plataforma?.["last_http_code"]);
  const filaTexto = fila !== null ? fmt(fila, 0) : null;
  const filaCheia = fila !== null && fila >= FILA_DA_PLACA - 5;
  const sinalFraco = rssi !== null && rssi <= -80;
  const nomeCodigo = codigoHttp !== null ? CODIGO_HTTP_DA_PLACA[codigoHttp] : undefined;
  // A RC4 mede a cada 1 s e envia 1 amostra a cada 5 s. A sequência salta no
  // banco sem nada ter sido descartado, e sem esta linha o salto se parece com
  // perda de pacote — o problema que a RC4 justamente foi corrigir.
  const cadencia =
    regras.envioMs > INTERVALO_DE_MEDIDA_MS
      ? `${regras.rotulo ?? "este firmware"} envia 1 amostra a cada ${regras.envioMs / 1000} s (mede a cada ${INTERVALO_DE_MEDIDA_MS / 1000} s)`
      : null;
  const envio =
    ultimoOk !== null || codigoHttp !== null
      ? `último envio ${ultimoOk ? "confirmado" : "sem confirmação"}${codigoHttp !== null ? ` (HTTP ${codigoHttp}${nomeCodigo ? `: ${nomeCodigo}` : ""})` : ""}${descartados !== null ? ` · ${fmt(descartados, 0)} descartados desde que ligou` : ""}`
      : null;
  const wifi: Rascunho = {
    sensor: null,
    leitura:
      conectado === false
        ? "sem Wi-Fi ao medir"
        : `conectado${rssi !== null ? ` · ${fmt(rssi, 0)} dBm` : ""}${filaTexto !== null ? ` · fila ${filaTexto}` : ""}`,
    detalhe: [envio, cadencia].filter((p) => p !== null).join(" · ") || null,
    estado: conectado === false || filaCheia || sinalFraco ? "atencao" : "ok",
    motivo:
      conectado === false
        ? "a placa estava sem Wi-Fi quando mediu; este pacote chegou depois, pela fila"
        : filaCheia
          ? `fila de envio quase cheia (${filaTexto}/${FILA_DA_PLACA}): o dado chega atrasado e os mais antigos são descartados`
          : sinalFraco
            ? "sinal Wi-Fi fraco (≤ −80 dBm)"
            : null,
    temLeitura: false,
  };

  return { j1, j2, j3, j4, j5, j7, wifi };
}

/** Firmware anterior à REV11: só as colunas do banco, sem alarme por sensor. */
function dasColunas(
  linha: LinhaPlaca,
  drivers: readonly Driver[],
  politicas: Politicas,
): SaudePlaca {
  const saude = (ok: boolean | null): EstadoNaPlaca =>
    ok === false ? "falha" : ok === true ? "ok" : "sem_dado";
  const t = linha.temperatura_motor_c;
  const incl = linha.inclinacao_graus;
  const tAr = linha.temperatura_ambiente_c;
  const ativo = linha.alerta_dispositivo === true;
  const vazio = { sensor: null, detalhe: null };
  const rascunhos: Record<IdComponente, Rascunho> = {
    j1: {
      ...vazio,
      leitura: t !== null ? `${fmt(t, 1)} °C` : SEM_LEITURA,
      estado: saude(linha.ds18b20_ok),
      motivo: linha.ds18b20_ok === false ? "DS18B20 sem leitura válida" : null,
      temLeitura: t !== null,
    },
    j2: {
      ...vazio,
      leitura:
        incl !== null
          ? `${fmt(incl, 1)}°${linha.vibracao_g !== null ? ` · ${fmt(linha.vibracao_g, 2)} g` : ""}`
          : SEM_LEITURA,
      estado: saude(linha.mpu6050_ok),
      motivo: linha.mpu6050_ok === false ? "MPU6050 sem leitura válida" : null,
      temLeitura: incl !== null,
    },
    j3: {
      ...vazio,
      leitura:
        tAr !== null
          ? `${fmt(tAr, 1)} °C${linha.umidade_ar_pct !== null ? ` · ${fmt(linha.umidade_ar_pct, 0)} %` : ""}`
          : SEM_LEITURA,
      estado: saude(linha.dht22_ok),
      motivo: linha.dht22_ok === false ? "DHT22 sem leitura válida" : null,
      temLeitura: tAr !== null,
    },
    j4: linha.fix_valido
      ? {
          ...vazio,
          leitura: `${linha.satelites ?? "?"} sat`,
          estado: "ok",
          motivo: null,
          temLeitura: true,
        }
      : {
          ...vazio,
          leitura: linha.satelites === null ? "sem GPS neste firmware" : "sem fix",
          estado: linha.satelites === null ? "sem_dado" : "aguardando",
          motivo: null,
          temLeitura: false,
        },
    j5: {
      ...vazio,
      leitura:
        linha.pressao_bar !== null
          ? `${linha.pressao_entrada_v !== null ? `${fmt(linha.pressao_entrada_v, 2)} V → ` : ""}${fmt(linha.pressao_bar, 1)} bar`
          : linha.pressao_entrada_v !== null
            ? `${fmt(linha.pressao_entrada_v, 2)} V · sem conversão em bar`
            : SEM_LEITURA,
      estado: linha.pressao_entrada_v !== null || linha.pressao_bar !== null ? "ok" : "sem_dado",
      motivo: null,
      temLeitura: linha.pressao_bar !== null,
    },
    j7:
      linha.rpm_motor !== null
        ? {
            ...vazio,
            leitura: `${fmt(linha.rpm_motor, 0)} rpm`,
            estado: "ok",
            motivo: null,
            temLeitura: true,
          }
        : {
            ...vazio,
            leitura: "sem CAN neste firmware",
            estado: "sem_dado",
            motivo: null,
            temLeitura: false,
          },
    wifi: {
      ...vazio,
      leitura: `conectado${linha.rssi_wifi !== null ? ` · ${fmt(linha.rssi_wifi, 0)} dBm` : ""}`,
      estado: "ok",
      motivo: null,
      temLeitura: false,
    },
  };
  return {
    fonte: "colunas",
    buzzer: {
      apitando: ativo,
      bipes: 0,
      nivel: ativo ? "atencao" : "normal",
      codigo: null,
      explicacao: ativo
        ? "a placa acusa alerta, mas este firmware não diz por qual sensor"
        : "em silêncio",
      observacao: null,
    },
    leds: {
      sistema: "pisca_1s",
      sensor: "aceso",
      comunicacao: "aceso",
      alerta: ativo ? "pisca_1s" : "apagado",
    },
    componentes: montarComponentes(rascunhos, drivers, politicas, new Set()),
    // Sem pacote não há `firmware_version`: os textos ficam sem citar limiar.
    regras: regrasDoFirmware(null),
    pacote: null,
  };
}
