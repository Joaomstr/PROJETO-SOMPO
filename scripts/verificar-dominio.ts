/**
 * Verificação do núcleo de domínio — roda com `bun run verificar`.
 *
 * Cobre as duas coisas que não podem quebrar em silêncio:
 *   1. a tradução do payload da SAM-001 REV J (se ela errar, o dado de campo
 *      entra torto no banco e ninguém percebe até o teste físico);
 *   2. a calibração do modelo de risco (se ela errar, o score mente).
 *
 * Sem framework de propósito: o projeto não tem runner configurado, e um
 * arquivo executável direto é mais fácil de rodar no meio de um teste de campo
 * do que instalar infraestrutura de teste.
 */
import { ehPacoteRevJ, normalizarRevJ, pressaoEmBar, type PacoteRevJ } from "../src/dominio/rev-j";
import {
  avaliar,
  calcularScoreMecanico,
  combinarScores,
  MECANICAS_NEUTRAS,
} from "../src/dominio/risco";
import type { Features, FeaturesMecanicas, Politicas } from "../src/dominio/tipos";
import {
  SENSORES_INICIAIS,
  avancarSensores,
  diagnosticar,
  montarPacoteRevJ,
  PERFIL_SIMULADOR,
  type EstadoSensores,
  type EstadoTrator,
} from "../src/dominio/campo3d/sensores";
import {
  SEDE,
  ENCOSTA,
  LAGO,
  alturaEm,
  distanciaAguaM,
  inclinacaoGrausEm,
  zonaEm,
} from "../src/dominio/campo3d/terreno";

let falhas = 0;
const ok = (nome: string, condicao: boolean) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "  ok  " : " FALHA"} | ${nome}`);
};
const secao = (t: string) => console.log(`\n── ${t} ${"─".repeat(Math.max(0, 58 - t.length))}`);

const SEM_CAL = { vMin: null, vMax: null, barMin: null, barMax: null };
/** Sensor 0–10 bar com saída 0,5–4,5 V: o caso de referência do projeto. */
const CAL = { vMin: 0.5, vMax: 4.5, barMin: 0, barMax: 10 };

/** Payload idêntico ao que `buildJson()` do sketch.ino REV J monta. */
const PACOTE: PacoteRevJ = {
  device: "SAM-001",
  uptime_ms: 123456,
  profile: "physical",
  wifi_rssi_dbm: -62,
  alert: false,
  sensors: { ds18b20_ok: true, dht22_ok: true, mpu6050_ok: true },
  temperature: { ds18b20_c: 41.2, dht22_c: 31.0 },
  humidity_percent: 55.0,
  imu: { ax_g: 0.01, ay_g: 0.02, az_g: 0.99, tilt_deg: 1.7, vibration_g: 0.012 },
  pressure: {
    adc: 2048,
    gpio34_v: 1.65,
    sensor_input_v_est: 3.3,
    engineering_unit: "REQUIRES_SENSOR_CALIBRATION",
  },
};

secao("SAM-001 REV J · reconhecimento do formato");
ok("reconhece o pacote nativo", ehPacoteRevJ(PACOTE));
ok("não confunde com o contrato plano", !ehPacoteRevJ({ id: "X", tmotor: "90" }));
ok("não quebra com entrada inválida", !ehPacoteRevJ(null) && !ehPacoteRevJ("texto"));

secao("SAM-001 REV J · mapeamento de campos");
const n = normalizarRevJ(PACOTE, SEM_CAL);
ok("device → id", n.contrato["id"] === "SAM-001");
ok("temperature.ds18b20_c → tmotor", n.contrato["tmotor"] === "41.2");
ok("temperature.dht22_c → tamb", n.contrato["tamb"] === "31");
ok("humidity_percent → umid", n.contrato["umid"] === "55");
ok("imu.tilt_deg → incl", n.contrato["incl"] === "1.7");
ok("imu.vibration_g → vibg", n.contrato["vibg"] === "0.012");
ok("wifi_rssi_dbm → rssi", n.contrato["rssi"] === "-62");
ok("preserva os eixos crus do acelerômetro", n.extras.accelZg === 0.99);
ok("preserva uptime e perfil", n.extras.uptimeMs === 123456 && n.extras.perfil === "physical");

secao("SAM-001 REV J · honestidade do dado");
ok("perfil physical conta como campo", n.simulado === false);
const wokwi = normalizarRevJ({ ...PACOTE, profile: "wokwi" }, SEM_CAL);
ok("perfil wokwi é marcado como simulado", wokwi.simulado === true);
ok(
  "e o motivo fica explícito",
  wokwi.avisos.some((a) => a.includes("Wokwi")),
);
ok(
  "perfil do simulador 3D é simulado",
  normalizarRevJ({ ...PACOTE, profile: "simulador-3d" }, SEM_CAL).simulado === true,
);
ok(
  "perfil desconhecido cai como simulado (falha para o lado seguro)",
  normalizarRevJ({ ...PACOTE, profile: "qualquer-coisa" }, SEM_CAL).simulado === true,
);
ok(
  "pacote sem perfil também é simulado",
  normalizarRevJ({ ...PACOTE, profile: undefined }, SEM_CAL).simulado === true,
);

const caido = normalizarRevJ(
  {
    device: "SAM-001",
    profile: "physical",
    sensors: { ds18b20_ok: false, dht22_ok: true, mpu6050_ok: false },
    temperature: { dht22_c: 30 },
    humidity_percent: 50,
  },
  SEM_CAL,
);
ok(
  "sensor com falha não vira valor inventado",
  caido.contrato["tmotor"] === undefined && caido.contrato["incl"] === undefined,
);
ok(
  "falha do DS18B20 é reportada",
  caido.avisos.some((a) => a.includes("DS18B20")),
);
ok(
  "falha do MPU6050 é reportada",
  caido.avisos.some((a) => a.includes("MPU6050")),
);
ok("o que funcionou continua chegando", caido.contrato["tamb"] === "30");

secao("Pressão · conversão só com calibração");
ok("0,5 V → 0 bar", pressaoEmBar(0.5, CAL) === 0);
ok("2,5 V → 5 bar", pressaoEmBar(2.5, CAL) === 5);
ok("4,5 V → 10 bar", pressaoEmBar(4.5, CAL) === 10);
ok("0,25 V (fio partido, limiar do firmware) → sem leitura", pressaoEmBar(0.25, CAL) === null);
ok("4,75 V (curto, limiar do firmware) → sem leitura", pressaoEmBar(4.75, CAL) === null);
ok("0,45 V (ruído de ADC na ponta) → aceita", pressaoEmBar(0.45, CAL) !== null);
ok("sem calibração → sem leitura", pressaoEmBar(2.5, SEM_CAL) === null);
ok(
  "calibração degenerada não divide por zero",
  pressaoEmBar(2.5, { vMin: 1, vMax: 1, barMin: 0, barMax: 10 }) === null,
);
ok(
  "sem calibração o score não recebe pressão",
  normalizarRevJ(PACOTE, SEM_CAL).contrato["pressao"] === undefined,
);
ok("com calibração a pressão entra", normalizarRevJ(PACOTE, CAL).contrato["pressao"] === "7");

secao("Modelo de risco · calibração dos eixos");
const POL: Politicas = {
  limiarModerado: 35,
  limiarAlto: 60,
  limiarCritico: 80,
  distanciaAguaCriticaM: 60,
  precipitacaoAlertaMm: 12,
  impactoAlertaG: 3.5,
  minutosOffline: 15,
  agruparAlertas: true,
  silenciarDegradado: false,
};
const AMBIENTE_CALMO: Features = {
  distanciaAguaM: 999,
  precipitacao1hMm: 0,
  precipitacao24hMm: 0,
  umidadeSoloPct: 30,
  declividadePct: 2,
  ventoKmh: 5,
  picoImpactoG: 1,
  velocidadeKmh: 6,
  horasOperacaoContinua: 2,
};
const faixaDe = (mec?: FeaturesMecanicas) =>
  avaliar({
    equipamentoId: "eq-0001",
    nomeEquipamento: "Trator 0001",
    features: AMBIENTE_CALMO,
    ...(mec ? { featuresMecanicas: mec } : {}),
    fontes: [],
    politicas: POL,
    origem: "real",
    degradado: false,
  });

ok("sensores ausentes não inflam o score", calcularScoreMecanico(MECANICAS_NEUTRAS) === 0);
ok("sem bloco embarcado o resultado é o ambiental puro", faixaDe().faixa === "baixo");
ok(
  "motor a 108 °C sozinho → moderado",
  faixaDe({ ...MECANICAS_NEUTRAS, temperaturaMotorC: 108 }).faixa === "moderado",
);
ok(
  "motor quente COM óleo baixo → crítico (interação)",
  faixaDe({ ...MECANICAS_NEUTRAS, temperaturaMotorC: 108, pressaoOleoBar: 1.2 }).faixa ===
    "critico",
);
ok(
  "inclinação de tombamento → crítico",
  faixaDe({ ...MECANICAS_NEUTRAS, inclinacaoGraus: 24, vibracaoG: 1.1 }).faixa === "critico",
);
ok(
  "recomendação de tombamento não manda esterçar",
  faixaDe({
    ...MECANICAS_NEUTRAS,
    inclinacaoGraus: 24,
    vibracaoG: 1.1,
  }).recomendacao.narrativaCondutor.includes("NÃO vire"),
);
ok(
  "noisy-or: risco isolado é preservado",
  combinarScores(50, 0) === 50 && combinarScores(0, 50) === 50,
);
ok("noisy-or: riscos médios se somam", combinarScores(50, 50) === 75);
ok("noisy-or: um eixo nunca cancela o outro", combinarScores(80, 60) > 80);

secao("Campo 3D · terreno determinístico");
ok("mesma coordenada devolve sempre a mesma altura", alturaEm(37, -12) === alturaEm(37, -12));
ok(
  "a encosta é de fato inclinada",
  inclinacaoGrausEm(ENCOSTA.x - ENCOSTA.raio * 0.5, ENCOSTA.z) > 8,
);
ok("o talhão plano não é", inclinacaoGrausEm(-40, -40) < 8);
ok("dentro do lago a distância de água é zero", distanciaAguaM(LAGO.x, LAGO.z) === 0);
// Ponto a oeste, longe do lago E do córrego — o córrego cruza o campo na
// diagonal, então "longe do lago" sozinho não garante longe da água.
ok("longe de qualquer água a distância é grande", distanciaAguaM(-180, -60) > 100);
ok("a sede é reconhecida como zona segura", zonaEm(SEDE.x, SEDE.z) === "sede");

secao("Campo 3D · física dos sensores");
/** Roda a simulação por N segundos com o trator numa condição fixa. */
function simular(
  trator: EstadoTrator,
  segundos: number,
  falha: Parameters<typeof avancarSensores>[3] = "nenhuma",
  chuva = 0,
) {
  let e: EstadoSensores = { ...SENSORES_INICIAIS };
  const clima = { chuva, temperaturaAmbienteC: 31 - chuva * 3 };
  for (let t = 0; t < segundos * 20; t++) e = avancarSensores(e, trator, clima, falha, 0.05);
  return e;
}
const NO_TALHAO: EstadoTrator = { x: -40, z: -40, rumo: 0, velocidadeKmh: 14 };
const PARADO: EstadoTrator = { x: -40, z: -40, rumo: 0, velocidadeKmh: 0 };
const NA_ENCOSTA: EstadoTrator = {
  x: ENCOSTA.x - ENCOSTA.raio * 0.5,
  z: ENCOSTA.z,
  rumo: 0,
  velocidadeKmh: 18,
};

const parado = simular(PARADO, 120);
ok(
  `marcha lenta fica na faixa de trabalho (${parado.temperaturaMotorC} °C)`,
  parado.temperaturaMotorC > 72 && parado.temperaturaMotorC < 88,
);
const campo = simular(NO_TALHAO, 120);
ok(
  `trabalho no talhão não superaquece (${campo.temperaturaMotorC} °C)`,
  campo.temperaturaMotorC > 80 && campo.temperaturaMotorC < 95,
);
const encosta = simular(NA_ENCOSTA, 180, "nenhuma", 0.8);
ok(
  `encosta com chuva aquece o motor (${encosta.temperaturaMotorC} °C)`,
  encosta.temperaturaMotorC > campo.temperaturaMotorC + 8,
);
ok("parado não vibra", simular(PARADO, 10).vibracaoG < 0.05);
ok("em movimento vibra", campo.vibracaoG > parado.vibracaoG);
ok("vazamento derruba a pressão", simular(NO_TALHAO, 30, "vazamento_hidraulico").pressaoBar < 1.5);
ok(
  "superaquecimento injetado passa de 120 °C",
  simular(NO_TALHAO, 200, "superaquecimento").temperaturaMotorC > 120,
);

secao("Campo 3D · pacote gerado");
const pacoteSim = montarPacoteRevJ("SAM-001", campo, NO_TALHAO, "nenhuma", 5000, -58);
ok("declara o perfil do simulador", pacoteSim.profile === PERFIL_SIMULADOR);
ok("o perfil do simulador NÃO é physical", pacoteSim.profile !== "physical");
ok("é reconhecido como pacote REV J", ehPacoteRevJ(pacoteSim));
ok("e o servidor o trata como simulado", normalizarRevJ(pacoteSim, SEM_CAL).simulado === true);
const comMpuMudo = montarPacoteRevJ("SAM-001", campo, NO_TALHAO, "sensor_mpu6050", 5000, -58);
ok(
  "sensor mudo não vai no pacote",
  comMpuMudo.imu === undefined && comMpuMudo.sensors?.mpu6050_ok === false,
);
ok(
  "dentro da água o diagnóstico é crítico",
  diagnosticar(
    campo,
    { x: LAGO.x, z: LAGO.z, rumo: 0, velocidadeKmh: 5 },
    "nenhuma",
  ).ocorrencias.some((o) => o.severidade === "critico"),
);

console.log(
  falhas === 0
    ? `\n✓ Núcleo de domínio verificado — todos os casos passaram.\n`
    : `\n✗ ${falhas} caso(s) falharam.\n`,
);
process.exit(falhas === 0 ? 0 : 1);
