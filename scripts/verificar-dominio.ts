/**
 * Verificação do núcleo de domínio — roda com `bun run verificar`.
 *
 * Cobre as duas coisas que não podem quebrar em silêncio:
 *   1. a tradução dos payloads da SAM-001 — REV J e REV10 (se ela errar, o dado
 *      de campo entra torto no banco e ninguém percebe até o teste físico);
 *   2. a calibração do modelo de risco (se ela errar, o score mente).
 *
 * Sem framework de propósito: o projeto não tem runner configurado, e um
 * arquivo executável direto é mais fácil de rodar no meio de um teste de campo
 * do que instalar infraestrutura de teste.
 */
import { ehPacoteRevJ, normalizarRevJ, pressaoEmBar, type PacoteRevJ } from "../src/dominio/rev-j";
import { ehPacoteRev10, normalizarRev10, type PacoteRev10 } from "../src/dominio/rev10";
import { ehPacoteRev11, normalizarRev11, type PacoteRev11 } from "../src/dominio/rev11";
import {
  CONSULTA_SEM_CANAL_MS,
  CONSULTA_VIVO_MS,
  FOLGA_CONSULTA_MS,
  TEMPO_REAL_INICIAL,
  TOLERANCIA_REALTIME_MS,
  canalFicouMudo,
  combinarStatus,
  descreverStatus,
  esperaReassinatura,
  explicarTempoReal,
  intervaloConsulta,
  marcoDeConsulta,
  mesclarPorId,
  statusDoCanal,
} from "../src/dominio/tempo-real";
import {
  decidirLuz,
  diagnosticarPlaca,
  quadrosDoCodigo,
  regrasDoFirmware,
  ultimoPacoteFisico,
  type LinhaPlaca,
} from "../src/dominio/saude-placa";
import {
  alturaDaTag,
  atritoDaSuperficie,
  rugosidadeDaSuperficie,
  atritoUrbanoEm,
  definirQuarteirao,
  dentroDePredio,
  montarQuarteirao,
  resumirQuarteirao,
  viaEm,
  ALTURA_POR_NIVEL_M,
  ALTURA_REFERENCIA_M,
} from "../src/dominio/campo3d/urbano";
import { geometriaPredio } from "../src/simulador/fazenda/cidade";
import { POLITICAS_PADRAO } from "../src/dominio/constantes";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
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
  latLonParaLocal,
  montarPacoteRevJ,
  PERFIL_SIMULADOR,
  type EstadoSensores,
} from "../src/dominio/campo3d/sensores";
import { criarBancada } from "./bancada";
import type { EstadoVeiculo } from "../src/dominio/campo3d/veiculo";
import {
  SEDE,
  ENCOSTA,
  LAGO,
  alturaEm,
  distanciaAguaM,
  inclinacaoGrausEm,
  zonaEm,
  atritoEm,
  rugosidadeEm,
  definirGradeReal,
  voltarAoProcedural,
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
// A chave é OMITIDA, não posta como `undefined`: é assim que chega o pacote de
// uma placa que não declara perfil — ela simplesmente não manda o campo.
const { profile: _perfilIgnorado, ...PACOTE_SEM_PERFIL } = PACOTE;
ok(
  "pacote sem perfil também é simulado",
  normalizarRevJ(PACOTE_SEM_PERFIL, SEM_CAL).simulado === true,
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

/* ============ SAM-001.3 REV10 ============ */

/** Payload idêntico ao que `network::toJson()` do firmware REV10 monta. */
const PACOTE_10: PacoteRev10 = {
  device_id: "SAM-001.3-01",
  firmware_version: "2.0.0-rev10",
  profile: "bancada",
  sequence: 12,
  uptime_ms: 15000,
  timestamp_unix: 1788000000,
  motor: { sensor: "MY18E20_1WIRE", valid: true, temperature_c: 23.4 },
  environment: { sensor: "DHT22_AM2302", valid: true, temperature_c: 22.9, humidity_pct: 54 },
  motion: {
    sensor: "MPU6050",
    valid: true,
    roll_deg: 2.1,
    pitch_deg: -1.3,
    tilt_deg: 2.1,
    vibration_rms_g: 0.012,
    impact_peak_g: 0.08,
    impact_detected: false,
  },
  pressure: { sensor: "DFROBOT_SEN0257", valid: true, sensor_voltage_v: 2.5, bar: 8 },
  can: { online: true, engine_rpm: 1800, vehicle_speed_kmh: 12.5, engine_hours: 1234 },
  alert: { active: false, level: "normal", code: "NONE" },
  health: { wifi_rssi: -52, all_sensors: true },
};

secao("SAM-001.3 REV10 · reconhecimento do formato");
ok("reconhece o pacote nativo", ehPacoteRev10(PACOTE_10));
ok("não confunde com o contrato plano", !ehPacoteRev10({ id: "X", tmotor: "90" }));
ok("não confunde com o pacote REV J", !ehPacoteRev10(PACOTE));
ok("não quebra com entrada inválida", !ehPacoteRev10(null) && !ehPacoteRev10("texto"));
// Esta é a razão de o endpoint testar REV10 ANTES de REV J. O detector da REV J
// aceita qualquer corpo com um objeto `pressure`, e o REV10 tem um — na ordem
// errada, o pacote da placa nova entraria pela tradução velha, não acharia campo
// nenhum e seria gravado vazio. O teste trava a ordem, não só o detector.
ok("o detector da REV J de fato engoliria o pacote REV10", ehPacoteRevJ(PACOTE_10));

secao("SAM-001.3 REV10 · mapeamento de campos");
const n10 = normalizarRev10(PACOTE_10, SEM_CAL);
ok("device_id → id", n10.contrato["id"] === "SAM-001.3-01");
ok("motor.temperature_c → tmotor", n10.contrato["tmotor"] === "23.4");
ok("environment.temperature_c → tamb", n10.contrato["tamb"] === "22.9");
ok("environment.humidity_pct → umid", n10.contrato["umid"] === "54");
ok("motion.tilt_deg → incl", n10.contrato["incl"] === "2.1");
ok("motion.vibration_rms_g → vibg", n10.contrato["vibg"] === "0.012");
ok("motion.impact_peak_g → impacto", n10.contrato["impacto"] === "0.08");
ok("can.engine_rpm → rpm", n10.contrato["rpm"] === "1800");
// km/h direto: a velocidade do PGN J1939 não passa pela conversão de nós, que é
// do pacote de GPS. Trocar os dois daria 23 km/h onde a máquina anda a 12,5.
ok("can.vehicle_speed_kmh → vel (km/h, não nós)", n10.contrato["vel"] === "12.5");
ok("can.engine_hours → hmotor", n10.contrato["hmotor"] === "1234");
ok("health.wifi_rssi → rssi", n10.contrato["rssi"] === "-52");
ok("firmware_version → fw", n10.contrato["fw"] === "2.0.0-rev10");
ok("preserva uptime", n10.extras.uptimeMs === 15000);

secao("SAM-001.3 REV10 · honestidade do dado");
ok("perfil bancada NÃO conta como campo", n10.simulado === true);
ok(
  "perfil physical conta como campo",
  normalizarRev10({ ...PACOTE_10, profile: "physical" }, SEM_CAL).simulado === false,
);
// Sem a chave, e não com a chave valendo undefined: `exactOptionalPropertyTypes`
// distingue os dois, e é a ausência que o firmware antigo produziria.
const semPerfil: PacoteRev10 = { ...PACOTE_10 };
delete semPerfil.profile;
ok("pacote sem perfil cai como bancada", normalizarRev10(semPerfil, SEM_CAL).simulado === true);
// O firmware manda `bar` calculado a bordo. Ele NÃO pode virar o bar do score:
// quem sabe qual sensor foi instalado e aferido é o cadastro do dispositivo.
ok("sem calibração cadastrada, pressão fica fora do score", n10.contrato["pressao"] === undefined);
ok("o bar calculado a bordo não vaza para o contrato", !Object.values(n10.contrato).includes("8"));
const com10 = normalizarRev10(PACOTE_10, CAL);
// 2,5 V num sensor 0,5–4,5 V é a metade da faixa: 5 bar numa curva 0–10.
ok(
  "com calibração cadastrada, a tensão vira bar pela curva do servidor",
  com10.contrato["pressao"] === "5",
);
ok(
  "sensor inválido vira aviso, não zero",
  normalizarRev10({ ...PACOTE_10, motion: { ...PACOTE_10.motion, valid: false } }, CAL).avisos.some(
    (a) => a.includes("MPU6050"),
  ),
);
ok(
  "CAN offline vira aviso",
  normalizarRev10({ ...PACOTE_10, can: { online: false } }, CAL).avisos.some((a) =>
    a.includes("CAN offline"),
  ),
);

secao("SAM-001.3 REV10 · posição e o gêmeo digital");
// Sem lat/lon o endpoint marca posicao_fallback, e frota.ts EXCLUI do terreno 3D
// justamente quem tem esse selo. Entao este bloco nao e sobre um campo a mais:
// e sobre a maquina aparecer ou nao na cena.
const COM_FIX: PacoteRev10 = {
  ...PACOTE_10,
  location: {
    enabled: true,
    fix: true,
    reason: null,
    latitude: -22.908333,
    longitude: -43.175,
    altitude_m: 12.4,
    speed_knots: 6.7,
    course_deg: 84.4,
    hdop: 0.8,
    satellites: 9,
    fix_quality: 1,
  },
};
const nFix = normalizarRev10(COM_FIX, SEM_CAL);
ok("latitude chega ao contrato", nFix.contrato["lat"] === "-22.908333");
ok("longitude chega ao contrato", nFix.contrato["lon"] === "-43.175");
ok("declara fix real", nFix.contrato["fix"] === "1");
ok("satélites e HDOP acompanham", nFix.contrato["sat"] === "9" && nFix.contrato["hdop"] === "0.8");
ok("rumo vai como bearing", nFix.contrato["bearing"] === "84.4");
ok("com fix não há aviso de posição", !nFix.avisos.some((a) => a.includes("GPS sem posição")));

// (0,0) é um ponto real no Atlântico. Se passasse como fix, a máquina apareceria
// na costa da África em vez de sumir da cena com o motivo à mostra.
const nZero = normalizarRev10(
  { ...COM_FIX, location: { ...COM_FIX.location, latitude: 0, longitude: 0 } },
  SEM_CAL,
);
ok("(0,0) não conta como posição", nZero.contrato["lat"] === undefined);

const nSemFix = normalizarRev10(
  {
    ...PACOTE_10,
    location: { enabled: true, fix: false, reason: "AGUARDANDO_PRIMEIRO_FIX", satellites: 0 },
  },
  SEM_CAL,
);
ok("sem fix não inventa coordenada", nSemFix.contrato["lat"] === undefined);
ok(
  "sem fix o motivo do firmware chega ao aviso",
  nSemFix.avisos.some((a) => a.includes("AGUARDANDO_PRIMEIRO_FIX")),
);
ok(
  "GPS desabilitado também vira aviso",
  normalizarRev10({ ...PACOTE_10, location: { enabled: false, fix: false } }, SEM_CAL).avisos.some(
    (a) => a.includes("sem GPS habilitado"),
  ),
);
// A velocidade da ECU e a do GPS convivem: `vel` (km/h) tem precedência no
// endpoint, `speed` (nós) é o reserva para quando a CAN estiver fora.
ok("velocidade do GPS vai em nós, separada da CAN", nFix.contrato["speed"] === "6.7");
ok("velocidade da CAN continua em km/h", nFix.contrato["vel"] === "12.5");

/* ============ SAM-001.3 REV11 · schema sam-telemetry-1.0 ============ */

// Fixture REAL: o exemplo canonico que acompanha o firmware RC2, 2769 bytes,
// exatamente o tamanho que a equipe da placa declara transmitir. Testar contra
// um pacote inventado por mim nao provaria nada sobre o que a placa manda.
const AQUI = dirname(fileURLToPath(import.meta.url));
const PACOTE_11 = JSON.parse(
  readFileSync(join(AQUI, "fixtures", "sam-telemetry-1.0.json"), "utf8"),
) as PacoteRev11;

secao("SAM-001.3 REV11 · reconhecimento do formato");
ok("reconhece pelo schema_version", ehPacoteRev11(PACOTE_11));
ok(
  "recusa schema desconhecido",
  !ehPacoteRev11({ ...PACOTE_11, schema_version: "sam-telemetry-9.9" }),
);
ok("recusa pacote sem schema", !ehPacoteRev11(PACOTE_10) && !ehPacoteRev11(PACOTE));
ok("nao quebra com entrada invalida", !ehPacoteRev11(null) && !ehPacoteRev11("texto"));
// A razao de o endpoint testar REV11 ANTES de REV10. O detector da REV10 casa com
// este pacote (tem device_id e os blocos motor/environment/motion), e na ordem
// errada o pacote seria ACEITO com a posicao perdida — `fix` nao existe mais,
// virou `fix_valid`. Falha que nao aparece em log nenhum, so na cena 3D vazia.
ok("o detector da REV10 de fato engoliria o pacote REV11", ehPacoteRev10(PACOTE_11 as never));
ok(
  "e, se engolisse, perderia a POSICAO",
  normalizarRev10(PACOTE_11 as never, SEM_CAL).contrato["lat"] === undefined,
);

secao("SAM-001.3 REV11 · mapeamento de campos");
const n11 = normalizarRev11(PACOTE_11, SEM_CAL);
ok("device_id → id", n11.contrato["id"] === "SAM-001.3-DEMO");
ok("motor.temperature_c → tmotor", n11.contrato["tmotor"] !== undefined);
ok("environment.humidity_pct → umid", n11.contrato["umid"] !== undefined);
ok("motion.tilt_deg → incl", n11.contrato["incl"] !== undefined);
ok("network.wifi_rssi → rssi", n11.contrato["rssi"] === "-52");
ok("firmware_version → fw", String(n11.contrato["fw"]).includes("rev11"));
ok("boot_id extraido para a idempotencia", n11.identidade.bootId === "A1B2C3D4");
ok("sequence extraido para a idempotencia", n11.identidade.sequencia === 1);
ok("perfil physical conta como campo", n11.simulado === false);

secao("SAM-001.3 REV11 · posicao vem de fix_valid");
ok("com fix_valid a latitude chega", n11.contrato["lat"] !== undefined);
ok("com fix_valid a longitude chega", n11.contrato["lon"] !== undefined);
ok("declara fix real", n11.contrato["fix"] === "1");
const semFix11 = normalizarRev11(
  { ...PACOTE_11, location: { enabled: true, receiver_online: true, fix_valid: false } },
  SEM_CAL,
);
ok("sem fix nao inventa coordenada", semFix11.contrato["lat"] === undefined);
ok(
  "sem fix o pacote continua valido, so avisa",
  semFix11.avisos.some((a) => a.includes("sem fix")),
);
ok(
  "receptor mudo tem aviso proprio",
  normalizarRev11(
    { ...PACOTE_11, location: { enabled: true, receiver_online: false, fix_valid: false } },
    SEM_CAL,
  ).avisos.some((a) => a.includes("sem comunicação")),
);
ok(
  "(0,0) nao conta como posicao",
  normalizarRev11(
    {
      ...PACOTE_11,
      location: { ...PACOTE_11.location, fix_valid: true, latitude: 0, longitude: 0 },
    },
    SEM_CAL,
  ).contrato["lat"] === undefined,
);

secao("SAM-001.3 REV11 · tolerancia exigida pelo contrato");
// Sensor invalido NAO pode derrubar o pacote: o resto das medicoes continua valendo.
const tudoNulo = normalizarRev11(
  {
    schema_version: "sam-telemetry-1.0",
    device_id: "SAM-001.3-01",
    profile: "physical",
    boot_id: "9DB2C9A8",
    sequence: 77,
    timestamp_unix: null,
    motor: { valid: false, temperature_c: null },
    environment: { valid: false, temperature_c: null, humidity_pct: null },
    motion: { valid: false, tilt_deg: null },
    pressure: { valid: false, adc_voltage_v: null, sensor_voltage_v: null, bar: null },
    location: { enabled: true, receiver_online: false, fix_valid: false, latitude: null },
    can: { online: false, engine_rpm: null },
    network: { wifi_rssi: null },
  },
  CAL,
);
ok("pacote com tudo nulo continua sendo pacote", tudoNulo.identidade.sequencia === 77);
ok("null nao vira zero", tudoNulo.contrato["tmotor"] === undefined);
ok("timestamp_unix null e aceito", tudoNulo.contrato["timestamp"] === undefined);
// Tensao numerica com valid:false e leitura FORA DA FAIXA, nao ausencia de leitura.
const pressaoInvalida = normalizarRev11(
  {
    ...PACOTE_11,
    pressure: { valid: false, adc_voltage_v: 0.142, sensor_voltage_v: 0.312, bar: null },
  },
  CAL,
);
ok(
  "pressao invalida com tensoes numericas nao derruba o pacote",
  pressaoInvalida.contrato["id"] !== undefined,
);
ok("mas a pressao fica fora do score", pressaoInvalida.contrato["pressao"] === undefined);
ok("e a tensao crua e preservada", pressaoInvalida.extras.pressaoGpioV === 0.142);
// O RC2 tem erro de nomenclatura: manda MY18E20_1WIRE onde o sensor e DS18B20.
ok(
  "aceita MY18E20_1WIRE e DS18B20_1WIRE sem distincao",
  normalizarRev11(
    { ...PACOTE_11, motor: { sensor: "DS18B20_1WIRE", valid: true, temperature_c: 26.5 } },
    SEM_CAL,
  ).contrato["tmotor"] === "26.5",
);
// Campos extras de diagnostico nao podem derrubar nada.
ok(
  "campos adicionais sao ignorados, nao rejeitados",
  normalizarRev11(
    {
      ...PACOTE_11,
      health: { inventado: true },
      network: { wifi_rssi: -41, coisa_nova: 1 },
    } as never,
    SEM_CAL,
  ).contrato["rssi"] === "-41",
);
// A velocidade da ECU manda; a do GPS e reserva.
ok(
  "velocidade da CAN tem precedencia sobre a do GPS",
  normalizarRev11(
    {
      ...PACOTE_11,
      can: { online: true, vehicle_speed_kmh: 12.5 },
      location: { ...PACOTE_11.location, fix_valid: true, speed_kmh: 99 },
    },
    SEM_CAL,
  ).contrato["vel"] === "12.5",
);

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
/**
 * Roda a simulação por N segundos DIRIGINDO a máquina de verdade.
 *
 * Antes bastava declarar "o trator está a 14 km/h" e alimentar os sensores com
 * esse número. Isso deixou de ser possível — e de ser honesto — quando a
 * física passou a ser a do motor do Sketchbook: velocidade, inclinação e
 * aceleração são consequência de marcha, torque e terreno, e é justamente essa
 * consequência que o MPU6050 mede. Então o cenário descreve o que o operador
 * faz (onde está e se pisou no acelerador) e o resto emerge.
 *
 * Os sensores são amostrados a 20 Hz, como na tela; a física roda a 60 Hz
 * embaixo, três passos por amostra.
 */
const AMOSTRA_S = 0.05;
async function simular(
  cenario: { x: number; z: number; acelerando: boolean },
  segundos: number,
  falha: Parameters<typeof avancarSensores>[3] = "nenhuma",
  chuva = 0,
): Promise<{ sensores: EstadoSensores; veiculo: EstadoVeiculo }> {
  const b = await criarBancada({ x: cenario.x, z: cenario.z });
  if (cenario.acelerando) b.comandar("acelerar", true);
  let e: EstadoSensores = { ...SENSORES_INICIAIS };
  const clima = { chuva, temperaturaAmbienteC: 31 - chuva * 3 };
  for (let t = 0; t < segundos / AMOSTRA_S; t++) {
    b.rodar(AMOSTRA_S);
    e = avancarSensores(e, b.estado, clima, falha, AMOSTRA_S);
  }
  // A máquina reescreve `rodas` a cada quadro; o retrato precisa ser próprio.
  const veiculo: EstadoVeiculo = { ...b.estado, rodas: b.estado.rodas.map((r) => ({ ...r })) };
  b.descartar();
  return { sensores: e, veiculo };
}
const NO_TALHAO = { x: -40, z: -40, acelerando: true };
const PARADO = { x: -40, z: -40, acelerando: false };
const NA_ENCOSTA = {
  x: ENCOSTA.x - ENCOSTA.raio * 0.75,
  z: ENCOSTA.z,
  acelerando: true,
};

const parado = (await simular(PARADO, 120)).sensores;
ok(
  `marcha lenta fica na faixa de trabalho (${parado.temperaturaMotorC} °C)`,
  parado.temperaturaMotorC > 65 && parado.temperaturaMotorC < 90,
);
const emCampo = await simular(NO_TALHAO, 120);
const campo = emCampo.sensores;
ok(
  `o trator realmente anda no talhão (${Math.abs(emCampo.veiculo.velocidadeFrenteMs * 3.6).toFixed(1)} km/h)`,
  Math.abs(emCampo.veiculo.velocidadeFrenteMs) > 0.5,
);
ok(
  `trabalho no talhão aquece mais que a marcha lenta (${campo.temperaturaMotorC} °C)`,
  campo.temperaturaMotorC > parado.temperaturaMotorC,
);
// O piso de 126 °C é o que a falha injetada de superaquecimento força. Se o
// trabalho normal encostar nele, a injeção deixa de ser distinguível do uso.
ok("trabalho normal fica abaixo do superaquecimento injetado", campo.temperaturaMotorC < 126);
console.log(
  `       ↑ carga do motor em regime: ${(campo.carga * 100).toFixed(0)} % — o modelo térmico\n` +
    `         equilibra em 70 + carga×48 °C, então acelerador pisado tende à faixa de alerta.`,
);
const encosta = (await simular(NA_ENCOSTA, 180, "nenhuma", 0.8)).sensores;
// Na encosta os dois cenários já saturaram a carga, então comparar temperatura
// não diria nada. O que a encosta tem de próprio é a POSTURA — o eixo de risco
// de tombamento — e a chuva, que é o que o DHT22 enxerga.
ok(
  `encosta: a inclinação real do chassi chega à telemetria (${encosta.inclinacaoGraus}°)`,
  encosta.inclinacaoGraus > 5,
);
ok(`chuva forte satura o ar (${encosta.umidadePct} %)`, encosta.umidadePct > 80);
ok("parado não vibra", (await simular(PARADO, 10)).sensores.vibracaoG < 0.05);
ok("em movimento vibra", campo.vibracaoG > parado.vibracaoG);
ok(
  "vazamento derruba a pressão",
  (await simular(NO_TALHAO, 30, "vazamento_hidraulico")).sensores.pressaoBar < 1.5,
);
ok(
  "superaquecimento injetado passa de 120 °C",
  (await simular(NO_TALHAO, 200, "superaquecimento")).sensores.temperaturaMotorC > 120,
);

secao("Campo 3D · pacote gerado");
const pacoteSim = montarPacoteRevJ("SAM-001", campo, emCampo.veiculo, "nenhuma", 5000, -58);
ok("declara o perfil do simulador", pacoteSim.profile === PERFIL_SIMULADOR);
ok("o perfil do simulador NÃO é physical", pacoteSim.profile !== "physical");
ok("é reconhecido como pacote REV J", ehPacoteRevJ(pacoteSim));
ok("e o servidor o trata como simulado", normalizarRevJ(pacoteSim, SEM_CAL).simulado === true);
const comMpuMudo = montarPacoteRevJ("SAM-001", campo, emCampo.veiculo, "sensor_mpu6050", 5000, -58);
ok(
  "sensor mudo não vai no pacote",
  comMpuMudo.imu === undefined && comMpuMudo.sensors?.mpu6050_ok === false,
);
const dentroDoLago = (await simular({ x: LAGO.x, z: LAGO.z, acelerando: false }, 6)).veiculo;
ok(
  "dentro da água o diagnóstico é crítico",
  diagnosticar(campo, dentroDoLago, "nenhuma").ocorrencias.some((o) => o.severidade === "critico"),
);

secao("Tempo real do site");
{
  const t0 = Date.parse("2026-09-15T18:00:00.000Z");
  const em = (ms: number) => new Date(t0 + ms).toISOString();
  type Linha = { id: string; em: string };
  const tempo = (l: Linha) => l.em;

  const r1 = mesclarPorId<Linha>(
    [{ id: "a", em: em(0) }],
    [
      { id: "b", em: em(2000) },
      { id: "a", em: em(0) },
    ],
    tempo,
    10,
  );
  ok("a mesma linha pelo canal e pela consulta entra uma vez só", r1.lista.length === 2);
  ok("a mais nova fica primeiro, como o motor espera", r1.lista[0]?.id === "b");
  ok("só é nova a linha que a tela não tinha", r1.novas.length === 1 && r1.novas[0]?.id === "b");
  const r2 = mesclarPorId<Linha>([{ id: "a", em: em(0) }], [{ id: "a", em: em(5000) }], tempo, 10);
  ok(
    "alerta atualizado substitui o antigo sem virar alerta novo",
    r2.lista[0]?.em === em(5000) && r2.alteradas.length === 1 && r2.novas.length === 0,
  );
  ok(
    "respeita o limite de linhas",
    mesclarPorId<Linha>(
      [],
      [0, 1, 2, 3, 4].map((i) => ({ id: String(i), em: em(i) })),
      tempo,
      3,
    ).lista.length === 3,
  );

  ok(
    "canal vivo: consulta rara, só para flagrar canal mudo",
    intervaloConsulta("conectado") === CONSULTA_VIVO_MS,
  );
  ok(
    "canal caído ou mudo: a consulta vira a fonte da tela",
    intervaloConsulta("caido") === CONSULTA_SEM_CANAL_MS &&
      intervaloConsulta("mudo") === CONSULTA_SEM_CANAL_MS,
  );
  ok(
    "reassinatura espera 1 s, 2 s, 4 s e para em 30 s",
    esperaReassinatura(0) === 1000 &&
      esperaReassinatura(1) === 2000 &&
      esperaReassinatura(2) === 4000 &&
      esperaReassinatura(10) === 30000,
  );
  ok(
    "SUBSCRIBED é conectado; TIMED_OUT, CHANNEL_ERROR e CLOSED são caído",
    statusDoCanal("SUBSCRIBED") === "conectado" &&
      statusDoCanal("TIMED_OUT") === "caido" &&
      statusDoCanal("CHANNEL_ERROR") === "caido" &&
      statusDoCanal("CLOSED") === "caido",
  );
  ok(
    "o pior canal manda no selo",
    combinarStatus("conectado", "caido") === "caido" &&
      combinarStatus("mudo", "conectando") === "mudo",
  );

  // O caso de 15/09/2026: canal "conectado" e pacote gravado que nunca chegou à tela.
  const conectadoEm = t0;
  ok(
    "pacote gravado depois de conectar e não entregue no prazo = canal mudo",
    canalFicouMudo(
      "conectado",
      [{ id: "p", em: em(1000) }],
      tempo,
      t0 + 1000 + TOLERANCIA_REALTIME_MS + 1,
      conectadoEm,
    ),
  );
  ok(
    "pacote ainda dentro do prazo não acusa o canal",
    !canalFicouMudo("conectado", [{ id: "p", em: em(1000) }], tempo, t0 + 1500, conectadoEm),
  );
  ok(
    "pacote gravado antes de o canal conectar não acusa o canal",
    !canalFicouMudo("conectado", [{ id: "p", em: em(-60000) }], tempo, t0 + 30000, conectadoEm),
  );
  ok(
    "canal já caído não é declarado mudo — ele já está sendo tratado",
    !canalFicouMudo("caido", [{ id: "p", em: em(1000) }], tempo, t0 + 60000, conectadoEm),
  );

  ok(
    "a consulta volta a folga, para não pular commit fora de ordem",
    marcoDeConsulta<Linha>(
      [
        { id: "x", em: em(20000) },
        { id: "y", em: em(10000) },
      ],
      tempo,
      FOLGA_CONSULTA_MS,
    ) === em(20000 - FOLGA_CONSULTA_MS),
  );
  ok(
    "sem linha nenhuma, a consulta não filtra",
    marcoDeConsulta<Linha>([], tempo, FOLGA_CONSULTA_MS) === null,
  );
  ok(
    "canal vivo não gera texto de problema",
    descreverStatus("conectado", "telemetria", null) === null,
  );
  ok(
    "canal caído diz o motivo e que a tela está consultando",
    (descreverStatus("caido", "telemetria", "CHANNEL_ERROR: sem permissão") ?? "").includes(
      "CHANNEL_ERROR: sem permissão",
    ),
  );
  ok(
    "o selo mostra o atraso medido no último pacote",
    explicarTempoReal({
      ...TEMPO_REAL_INICIAL,
      status: "conectado",
      via: "realtime",
      atrasoGravacaoMs: 600,
      atrasoMedicaoMs: 2600,
    }).includes("0,6 s"),
  );
}

secao("Saúde da placa física");
{
  type Fator = Parameters<typeof diagnosticarPlaca>[1][number];
  const base = JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "fixtures", "sam-telemetry-1.0.json"),
      "utf8",
    ),
  ) as Record<string, Record<string, unknown>>;
  const linha = (rev11: unknown, extra: Partial<LinhaPlaca> = {}): LinhaPlaca => ({
    bruto: { rev11 } as LinhaPlaca["bruto"],
    ds18b20_ok: true,
    dht22_ok: true,
    mpu6050_ok: true,
    temperatura_motor_c: 23.4,
    temperatura_ambiente_c: 22.9,
    umidade_ar_pct: 54,
    inclinacao_graus: 2.1,
    vibracao_g: 0.012,
    pressao_bar: 0,
    pressao_entrada_v: 0.5,
    fix_valido: true,
    satelites: 9,
    hdop: 1.1,
    rpm_motor: 1800,
    velocidade_kmh: 12.5,
    rssi_wifi: -52,
    alerta_dispositivo: false,
    ...extra,
  });
  /** O pacote canônico com blocos alterados — cada caso muda só o que testa. */
  const com = (blocos: Record<string, Record<string, unknown>>) => {
    const pacote: Record<string, unknown> = { ...base };
    for (const [nome, campos] of Object.entries(blocos))
      pacote[nome] = { ...base[nome], ...campos };
    return pacote;
  };
  const P = POLITICAS_PADRAO;
  const de = (s: ReturnType<typeof diagnosticarPlaca>, id: string) =>
    s.componentes.find((c) => c.id === id);

  /* ---- placa sã ---- */
  const sa = diagnosticarPlaca(linha(base), [], P);
  ok("pacote REV11 é lido pelo alarme e pela máscara, não pelas colunas", sa.fonte === "pacote");
  ok(
    "placa sã: todo componente verde e buzzer em silêncio",
    sa.componentes.every((c) => c.luz === "verde") && !sa.buzzer.apitando,
  );
  ok(
    "placa sã: LED3 aceso, LED4 aceso com envio confirmado, LED5 apagado",
    sa.leds.sensor === "aceso" && sa.leds.comunicacao === "aceso" && sa.leds.alerta === "apagado",
  );
  ok(
    "o nome do sensor vem do pacote, como o firmware declara",
    de(sa, "j1")?.sensor === "MY18E20_1WIRE",
  );
  ok(
    "o CAN mostra protocolo e bitrate do pacote",
    de(sa, "j7")?.sensor === "J1939_DEMO · 250 kbit/s",
  );
  ok("o pacote bruto fica disponível para conferência", sa.pacote !== null);

  /* ---- alarme por código ---- */
  const quente = diagnosticarPlaca(
    linha(
      com({ alert: { active: true, level: "warning", code: "MOTOR_TEMP_HIGH", pulse_code: 2 } }),
    ),
    [],
    P,
  );
  ok(
    "MOTOR_TEMP_HIGH aponta o J1, com 2 bipes a cada 3 s",
    de(quente, "j1")?.apitando === true &&
      quente.buzzer.explicacao.startsWith("2 bipes a cada 3 s"),
  );
  ok(
    "o J1 pisca amarelo: atenção da placa, não falha",
    de(quente, "j1")?.luz === "amarelo" && de(quente, "j1")?.piscando === true,
  );
  ok(
    "LED3 repete o código e LED5 pisca a cada 1 s em atenção",
    quente.leds.sensor === "codigo" && quente.leds.alerta === "pisca_1s",
  );
  ok("os outros componentes não levam a culpa", de(quente, "j5")?.apitando === false);
  ok(
    "o buzzer avisa que só soa com o P1 alimentado",
    (quente.buzzer.observacao ?? "").includes("P1"),
  );

  ok(
    "o motivo cita os 40 °C da RC4, com a revisão nomeada junto do número",
    (de(quente, "j1")?.placa.motivo ?? "").includes(
      "a RC4 liga em 40 °C e só desliga abaixo de 37 °C",
    ),
  );
  ok(
    "a fixture declara RC2: a tela fala em RC4 e diz que a placa está em outra",
    quente.regras.rotulo === "RC4" && quente.regras.gravada === "RC2",
  );
  ok(
    "a linha do Wi-Fi avisa o envio a cada 5 s: salto de sequência não é descarte",
    (de(quente, "wifi")?.detalhe ?? "").includes("1 amostra a cada 5 s"),
  );

  /* ---- a revisão declarada no pacote ---- */
  const comVersao = (versao: string) =>
    diagnosticarPlaca(
      linha({
        ...com({
          alert: { active: true, level: "warning", code: "MOTOR_TEMP_HIGH", pulse_code: 2 },
        }),
        firmware_version: versao,
      }),
      [],
      P,
    );
  ok(
    "pacote da própria RC4 não tem o que declarar",
    comVersao("2.1.0-rev11-rc4-api-fix").regras.gravada === null,
  );
  ok(
    "pacote da RC3 diz RC3, sem mudar os números da tela",
    comVersao("2.1.0-rev11-rc3-bench").regras.gravada === "RC3" &&
      comVersao("2.1.0-rev11-rc3-bench").regras.cicloCodigoMs === 3000,
  );
  ok(
    "firmware que não declara revisão não recebe rótulo inventado",
    comVersao("2.1.0-rev11").regras.gravada === null,
  );
  ok(
    "os limiares de referência são os do config.h da RC4",
    regrasDoFirmware("2.1.0-rev11-rc4-api-fix").motorLigaC === 40 &&
      regrasDoFirmware("2.1.0-rev11-rc4-api-fix").motorDesligaC === 37 &&
      regrasDoFirmware("2.1.0-rev11-rc4-api-fix").ambienteLigaC === 35 &&
      regrasDoFirmware("2.1.0-rev11-rc4-api-fix").ambienteDesligaC === 33 &&
      regrasDoFirmware("2.1.0-rev11-rc4-api-fix").cicloCodigoMs === 3000 &&
      regrasDoFirmware("2.1.0-rev11-rc4-api-fix").envioMs === 5000,
  );
  ok(
    "sem pacote REV11, os limiares continuam valendo e nada é afirmado da placa",
    diagnosticarPlaca(linha(null), [], P).regras.gravada === null &&
      diagnosticarPlaca(linha(null), [], P).regras.motorLigaC === 40,
  );

  /* ---- falha: leitura inválida x falha confirmada ---- */
  const invalida = diagnosticarPlaca(
    linha(com({ motor: { valid: false, temperature_c: null } }), { temperatura_motor_c: null }),
    [],
    P,
  );
  ok(
    "leitura inválida sem bit na máscara fica amarelo fixo: a placa ainda não acusou",
    de(invalida, "j1")?.luz === "amarelo" &&
      de(invalida, "j1")?.piscando === false &&
      de(invalida, "j1")?.placa.estado === "confirmando",
  );
  ok("e mostra 'sem leitura', nunca zero", de(invalida, "j1")?.leitura === "sem leitura");

  const confirmada = diagnosticarPlaca(
    linha(
      com({
        motor: { valid: false, temperature_c: null },
        alert: {
          active: true,
          level: "warning",
          code: "MOTOR_TEMP_SENSOR_FAULT",
          pulse_code: 2,
          sensor_fault_mask: 1,
        },
      }),
      { temperatura_motor_c: null },
    ),
    [],
    P,
  );
  ok(
    "bit 1 na máscara: falha confirmada, J1 vermelho e apitando",
    de(confirmada, "j1")?.luz === "vermelho" && de(confirmada, "j1")?.apitando === true,
  );

  const escondida = diagnosticarPlaca(
    linha(
      com({
        pressure: { valid: false, sensor_voltage_v: 0.1 },
        alert: {
          active: true,
          level: "critical",
          code: "IMPACT_DETECTED",
          pulse_code: 3,
          sensor_fault_mask: 8,
        },
      }),
      { pressao_bar: null },
    ),
    [],
    P,
  );
  ok(
    "falha confirmada atrás de um alarme maior fica vermelha, mas quem apita é o J2",
    de(escondida, "j5")?.luz === "vermelho" &&
      de(escondida, "j5")?.apitando === false &&
      de(escondida, "j2")?.apitando === true,
  );
  ok("e o LED5 pisca rápido no crítico", escondida.leds.alerta === "pisca_300ms");

  const duas = diagnosticarPlaca(
    linha(
      com({
        alert: {
          active: true,
          level: "critical",
          code: "MULTIPLE_SENSOR_FAULT",
          pulse_code: 6,
          sensor_fault_mask: 1 | 8,
        },
      }),
    ),
    [],
    P,
  );
  ok(
    "falha múltipla: J1 e J5 vermelhos e apitando, J2 verde",
    de(duas, "j1")?.apitando === true &&
      de(duas, "j5")?.luz === "vermelho" &&
      de(duas, "j2")?.luz === "verde",
  );

  /* ---- J5 ---- */
  const foraDaCurva = diagnosticarPlaca(
    linha(com({ pressure: { valid: true, sensor_voltage_v: 0.31 } }), { pressao_bar: null }),
    [],
    P,
  );
  ok(
    "0,31 V: a placa aceita (faixa 0,30–4,70 V), o servidor não converte — 'fora da curva'",
    (de(foraDaCurva, "j5")?.leitura ?? "").includes("fora da curva") &&
      (de(foraDaCurva, "j5")?.placa.motivo ?? "").includes("0,5 V"),
  );
  ok(
    "e fica amarelo fixo: sem bar, mas sem falha elétrica",
    de(foraDaCurva, "j5")?.luz === "amarelo" && de(foraDaCurva, "j5")?.piscando === false,
  );
  ok(
    "o J5 mostra o divisor que o firmware supõe — não é medida do R11",
    (de(sa, "j5")?.detalhe ?? "").includes("divisor do firmware 0,454 (supõe R11 de 12,0 kΩ)"),
  );

  const fator: Fator = {
    feature: "pressaoOleoBar",
    rotulo: "Pressão do óleo",
    valor: 0,
    unidade: "bar",
    contribuicao: P.limiarCritico,
    direcao: "agrava",
    explicacao: "",
  };
  const pressao = diagnosticarPlaca(linha(base), [fator], P);
  ok(
    "risco crítico da plataforma acende o J5 em vermelho",
    de(pressao, "j5")?.luz === "vermelho" && de(pressao, "j5")?.plataforma?.faixa === "critico",
  );
  ok(
    "sem fingir que a placa apita por ele",
    de(pressao, "j5")?.apitando === false && de(pressao, "j5")?.placa.estado === "ok",
  );
  ok(
    "o motivo da plataforma leva acento",
    (de(pressao, "j5")?.plataforma?.motivo ?? "").includes("crítico"),
  );

  /* ---- J4 ---- */
  const semFix = diagnosticarPlaca(
    linha(com({ location: { fix_valid: false, latitude: null, longitude: null } }), {
      fix_valido: false,
    }),
    [],
    P,
  );
  ok(
    "GPS sem fix fica amarelo fixo: aguardando, não falha",
    de(semFix, "j4")?.luz === "amarelo" && de(semFix, "j4")?.piscando === false,
  );
  const semUart = diagnosticarPlaca(
    linha(
      com({
        location: {
          receiver_online: false,
          fix_valid: false,
          diagnostics: { chars_processed: 0, checksum_failed: 0, sentences_with_fix: 0 },
        },
      }),
      { fix_valido: false },
    ),
    [],
    P,
  );
  ok(
    "UART sem nenhum byte aponta fio TX/RX ou alimentação, como o guia da placa",
    (de(semUart, "j4")?.placa.motivo ?? "").includes("TX/RX"),
  );
  const baud = diagnosticarPlaca(
    linha(
      com({
        location: {
          fix_valid: false,
          diagnostics: { chars_processed: 5000, checksum_failed: 40, sentences_with_fix: 0 },
        },
      }),
      { fix_valido: false },
    ),
    [],
    P,
  );
  ok(
    "bytes com falha de checksum e nenhum fix apontam o baud",
    (de(baud, "j4")?.placa.motivo ?? "").includes("baud"),
  );

  /* ---- J7 ---- */
  const busOff = diagnosticarPlaca(linha(com({ can: { recovering: true, online: false } })), [], P);
  ok(
    "CAN em recuperação de bus-off fica vermelho",
    de(busOff, "j7")?.luz === "vermelho" && de(busOff, "j7")?.leitura === "bus-off",
  );
  const semQuadros = diagnosticarPlaca(linha(com({ can: { online: false } })), [], P);
  ok(
    "CAN sem quadros fica amarelo fixo",
    de(semQuadros, "j7")?.luz === "amarelo" && de(semQuadros, "j7")?.piscando === false,
  );

  /* ---- Wi-Fi e LED4 ---- */
  const semWifi = diagnosticarPlaca(
    linha(com({ network: { wifi_connected: false, wifi_rssi: 0 } }), { rssi_wifi: 0 }),
    [],
    P,
  );
  ok(
    "sem Wi-Fi a placa manda RSSI 0, e a tela não mostra '0 dBm'",
    !(de(semWifi, "wifi")?.leitura ?? "").includes("dBm") && de(semWifi, "wifi")?.luz === "amarelo",
  );
  ok("e o LED4 pisca rápido, como na placa sem Wi-Fi", semWifi.leds.comunicacao === "pisca_300ms");
  const semConfirmacao = diagnosticarPlaca(
    linha(
      com({
        network: {
          local_api: { configured: false },
          platform: {
            configured: true,
            last_ok: false,
            last_http_code: -11,
            queued_packets: 1,
            dropped_packets: 3,
          },
        },
      }),
    ),
    [],
    P,
  );
  ok(
    "envio sem confirmação: LED4 em pulso duplo e o código HTTP da placa explicado",
    semConfirmacao.leds.comunicacao === "pulso_duplo" &&
      (de(semConfirmacao, "wifi")?.detalhe ?? "").includes(
        "HTTP -11: resposta não chegou no prazo",
      ),
  );
  const fila = diagnosticarPlaca(
    linha(com({ network: { platform: { configured: true, last_ok: true, queued_packets: 30 } } })),
    [],
    P,
  );
  ok(
    "fila da placa cheia acende o Wi-Fi: o atraso da RC2 aparece na tela",
    de(fila, "wifi")?.luz === "amarelo" && (de(fila, "wifi")?.placa.motivo ?? "").includes("fila"),
  );

  /* ---- firmware antigo e ritmos ---- */
  const antigo = diagnosticarPlaca(linha(null, { ds18b20_ok: false }), [], P);
  ok(
    "firmware sem alarme por sensor cai nas colunas e ainda acusa o sensor",
    antigo.fonte === "colunas" && de(antigo, "j1")?.luz === "vermelho",
  );
  const q = quadrosDoCodigo(2, 3000);
  ok(
    "2 bipes: pulsos de 150 ms separados por 180 ms, no ciclo de 3 s da RC4",
    q?.keyTimes === "0.0000;0.0500;0.1100;0.1600" && q.values === "1;0;1;0",
  );
  const q6 = quadrosDoCodigo(2, 6000);
  ok(
    "no ciclo de 6 s da RC2 os mesmos pulsos ocupam metade da volta",
    q6?.keyTimes === "0.0000;0.0250;0.0550;0.0800" && q6.values === "1;0;1;0",
  );
  ok("sem código, sem quadros", quadrosDoCodigo(0, 3000) === null);
  ok(
    "risco moderado da plataforma é amarelo fixo",
    decidirLuz("ok", "moderado").luz === "amarelo" && !decidirLuz("ok", "moderado").piscando,
  );
}

secao("Placa · so pacote physical acende o diagnostico");

/**
 * As consultas de telemetria entregam do mais novo para o mais velho, e e nessa
 * ordem que a regra tem de valer: ligar o simulador nao pode apagar nem
 * substituir a leitura da placa.
 */
const P = (perfil: string | null, id: string) => ({ perfil, id });

ok(
  "pacote do simulador na frente nao rouba o lugar da placa",
  ultimoPacoteFisico([P(PERFIL_SIMULADOR, "sim"), P("physical", "placa")])?.id === "placa",
);
ok(
  "com varios physical, vale o mais recente",
  ultimoPacoteFisico([P("physical", "novo"), P("physical", "velho")])?.id === "novo",
);
ok("bancada wokwi nao conta como placa", ultimoPacoteFisico([P("wokwi", "b")]) === null);
ok("perfil ausente nao conta como placa", ultimoPacoteFisico([P(null, "x")]) === null);
ok(
  "perfil novo que ninguem previu tambem nao conta",
  ultimoPacoteFisico([P("perfil-que-alguem-inventar-amanha", "y")]) === null,
);
ok("sem nenhuma linha, nao ha placa", ultimoPacoteFisico([]) === null);

secao("Recorte urbano · OSM vira quarteirao");

ok("altura em metros simples", alturaDaTag("12") === 12);
ok("altura com unidade", alturaDaTag("12 m") === 12);
ok("altura com virgula decimal brasileira", alturaDaTag("12,5") === 12.5);
// Converter pes errado poe o predio na altura errada e ninguem percebe: melhor
// admitir que nao sabe ler e cair no caminho de "altura nao medida".
ok("altura em pes e recusada, nao convertida torto", alturaDaTag("40'") === null);
ok("lixo nao vira altura", alturaDaTag("mais ou menos alto") === null);
ok("altura ausente e null", alturaDaTag(undefined) === null);

ok(
  "asfalto segura mais que paralelepipedo",
  atritoDaSuperficie("asphalt")! > atritoDaSuperficie("cobblestone")!,
);
ok(
  "paralelepipedo segura mais que terra",
  atritoDaSuperficie("cobblestone")! > atritoDaSuperficie("ground")!,
);
ok("terra segura mais que lama", atritoDaSuperficie("ground")! > atritoDaSuperficie("mud")!);
ok("superficie desconhecida NAO vira numero", atritoDaSuperficie("pavimento_lunar") === null);
ok("sem tag surface tambem nao", atritoDaSuperficie(undefined) === null);

/** Centro ficticio; a projecao e a mesma do resto do projeto. */
const CENTRO = { lat: -23.5614, lon: -46.656 };
/** ~0,00009 grau de latitude = ~10 m. Quadrado de 10 m de lado ao norte do centro. */
const ANEL = [
  { lat: -23.5614, lon: -46.656 },
  { lat: -23.5614, lon: -46.65591 },
  { lat: -23.56131, lon: -46.65591 },
  { lat: -23.56131, lon: -46.656 },
];

const q = montarQuarteirao(
  {
    predios: [
      { tags: { building: "yes", height: "42", name: "Com altura medida" }, geometry: ANEL },
      { tags: { building: "yes", "building:levels": "5" }, geometry: ANEL },
      { tags: { building: "yes" }, geometry: ANEL },
      // Menos de 3 pontos nao vira poligono: dado incompleto se declarando.
      { tags: { building: "yes" }, geometry: ANEL.slice(0, 2) },
    ],
    vias: [
      {
        tags: { highway: "primary", lanes: "4", surface: "asphalt", name: "Avenida" },
        geometry: [
          { lat: -23.5618, lon: -46.657 },
          { lat: -23.5618, lon: -46.655 },
        ],
      },
      {
        tags: { highway: "footway", surface: "paving_stones", name: "Calcada" },
        geometry: [
          { lat: -23.5618, lon: -46.657 },
          { lat: -23.5618, lon: -46.655 },
        ],
      },
      { tags: { highway: "residential" }, geometry: [{ lat: -23.5618, lon: -46.657 }] },
      // Sem classe conhecida nao entra: inventar tipo daria largura inventada.
      {
        tags: { highway: "proposed" },
        geometry: [
          { lat: -23.562, lon: -46.657 },
          { lat: -23.562, lon: -46.655 },
        ],
      },
    ],
  },
  CENTRO,
  600,
  latLonParaLocal,
);

ok("predio sem 3 pontos e descartado", q.predios.length === 3);
ok("via sem 2 pontos e descartada, e classe desconhecida tambem", q.vias.length === 2);
ok("height vira altura medida", q.predios[0]!.alturaMedida && q.predios[0]!.alturaM === 42);
ok(
  "building:levels vira altura derivada, marcada como nao medida",
  !q.predios[1]!.alturaMedida &&
    q.predios[1]!.origemAltura === "building:levels" &&
    q.predios[1]!.alturaM === 5 * ALTURA_POR_NIVEL_M,
);
ok(
  "sem nenhuma das duas, entra na referencia e se declara",
  q.predios[2]!.origemAltura === "referencia" &&
    q.predios[2]!.alturaM === ALTURA_REFERENCIA_M &&
    !q.predios[2]!.alturaMedida,
);
ok(
  "lanes vira largura, marcada como nao medida",
  !q.vias[0]!.larguraMedida && q.vias[0]!.larguraM === 4 * 3.2,
);

const r = resumirQuarteirao(q);
ok(
  "resumo separa medido de derivado",
  r.predios === 3 && r.prediosComAlturaMedida === 1 && r.maisAltoM === 42,
);
ok("resumo conta so via dirigivel", r.viasDirigiveis === 1 && r.vias === 2);

definirQuarteirao(q);
// A calcada (2,5 m) e a avenida (12,8 m) correm sobre o MESMO eixo no fixture.
// Sobre o eixo os dois cobrem o ponto, e quem manda no atrito e a mais estreita:
// e nela que o pneu esta pisando.
ok("no cruzamento, a via mais estreita manda", viaEm(0, -44.5)?.nome === "Calcada");
// Afastar em x nao sai da via: o eixo dela corre em x. Quem separa as duas e a
// distancia PERPENDICULAR ao eixo — a 3 m dele a calcada (meia largura 1,25 m)
// ja acabou e a avenida (6,4 m) ainda cobre o ponto.
ok("fora da calcada, a avenida volta a mandar", viaEm(0, -41.5)?.nome === "Avenida");
ok("longe de tudo nao ha via", viaEm(300, 300) === null);
ok(
  "atrito urbano sai da superficie mapeada",
  atritoUrbanoEm(0, -41.5) === atritoDaSuperficie("asphalt"),
);
ok("fora de via o terreno decide, nao este modulo", atritoUrbanoEm(300, 300) === null);
ok("ponto dentro da projecao do predio", dentroDePredio(2, 5));
ok("ponto fora de qualquer predio", !dentroDePredio(300, 300));

definirQuarteirao(null);
ok(
  "limpar o recorte devolve o controle ao terreno",
  viaEm(0, -44.5) === null && !dentroDePredio(2, 5),
);

secao("Recorte urbano · pavimento manda na fisica");

/**
 * Grade MDE plana de 400 m. Precisa ser MDE e nao procedural: e no ramo do
 * relevo real que o recorte urbano entra — no procedural a estrada continua
 * sendo a faixa desenhada de sempre.
 */
definirGradeReal({
  fonte: "mde",
  lado: 400,
  res: 64,
  alturas: new Float32Array(64 * 64),
  rotulo: "plano para teste urbano",
});

/**
 * Atrito dos mesmos pontos ANTES de qualquer recorte urbano.
 *
 * Comparar ponto contra ponto nao serve: a grade "plana" nao e perfeitamente
 * plana (o MDE aplica feicoes ao carregar), entao (0, 50) e (0, -100) tem
 * atrito de solo ligeiramente diferente por direito. A pergunta certa e se o
 * MESMO ponto muda — e so muda quando ha pavimento conhecido nele.
 */
const SOLO_EM = { z0: atritoEm(0, 0), zMenos100: atritoEm(0, -100) };

/** Duas vias paralelas e afastadas: asfalto em z=0, paralelepipedo em z=100. */
const EIXO_ASFALTO: Array<[number, number]> = [
  [-150, 0],
  [150, 0],
];
const EIXO_PEDRA: Array<[number, number]> = [
  [-150, 100],
  [150, 100],
];
definirQuarteirao({
  predios: [],
  arvores: [],
  vias: [
    {
      eixo: EIXO_ASFALTO,
      larguraM: 8,
      larguraMedida: true,
      tipo: "local",
      superficie: "asphalt",
      atrito: atritoDaSuperficie("asphalt"),
      nome: "Asfalto",
    },
    {
      eixo: EIXO_PEDRA,
      larguraM: 8,
      larguraMedida: true,
      tipo: "local",
      superficie: "cobblestone",
      atrito: atritoDaSuperficie("cobblestone"),
      nome: "Paralelepipedo",
    },
    {
      eixo: [
        [-150, -100],
        [150, -100],
      ],
      larguraM: 8,
      larguraMedida: true,
      tipo: "local",
      superficie: null,
      atrito: null,
      nome: "Sem superficie mapeada",
    },
  ],
  centro: { lat: 0, lon: 0 },
  ladoM: 400,
  fonte: "teste",
  coletadoEm: new Date().toISOString(),
});

ok("via mapeada vira zona estrada, nao declive", zonaEm(0, 0) === "estrada");
ok("fora da via a zona volta a ser do relevo", zonaEm(0, 50) !== "estrada");
ok("asfalto entrega o atrito da tabela", Math.abs(atritoEm(0, 0) - 1.05) < 0.01);
// O ponto do teste: os dois pavimentos seguram parecido e sacodem MUITO
// diferente. E a sacudida que o MPU6050 mede.
ok("paralelepipedo segura quase tanto quanto asfalto", atritoEm(0, 100) > 0.7);
ok(
  "e sacode varias vezes mais — o sinal que o rastreador existe para ver",
  rugosidadeEm(0, 100) > rugosidadeEm(0, 0) * 5,
);
ok("asfalto e liso", Math.abs(rugosidadeEm(0, 0) - rugosidadeDaSuperficie("asphalt")!) < 1e-6);
// A via sem `surface` e via para todos os efeitos (a zona vira estrada), mas o
// atrito dela continua sendo o do solo: pavimento desconhecido nao vira asfalto
// por conveniencia.
ok("via sem surface mapeada continua sendo via", zonaEm(0, -100) === "estrada");
// A base de comparacao e um ponto FORA de via, medido no mesmo instante: com
// quarteirao carregado a maquete aplaina o chao (alturaEm devolve zero), entao
// o atrito de solo muda para todo mundo — o que se testa aqui e que a via sem
// pavimento fica igual ao solo ao lado dela, e nao igual ao asfalto.
ok(
  "e ainda assim NAO vira asfalto: tem o mesmo atrito do solo ao lado",
  Math.abs(atritoEm(0, -100) - atritoEm(0, 50)) < 1e-9 && Math.abs(atritoEm(0, -100) - 1.05) > 0.05,
);
ok("na maquete o chao e plano", alturaEm(0, 50) === 0 && alturaEm(123, -77) === 0);

definirQuarteirao(null);
ok(
  "limpar o recorte devolve o ponto ao atrito de solo que ele tinha",
  Math.abs(atritoEm(0, 0) - SOLO_EM.z0) < 1e-9 && zonaEm(0, 0) !== "estrada",
);
voltarAoProcedural();

secao("Recorte urbano · predio nasce no lugar certo");

/**
 * Quadrado de 10 m com x de 2 a 12 e z de 5 a 15, 30 m de altura, base em 100.
 * Assimetrico de proposito: com um quadrado centrado na origem, espelhar o z
 * daria exatamente o mesmo resultado e o teste passaria com o bug dentro.
 */
const GEO = geometriaPredio(
  {
    anel: [
      [2, 5],
      [12, 5],
      [12, 15],
      [2, 15],
    ],
    alturaM: 30,
    alturaMedida: true,
    origemAltura: "height",
    nome: null,
  },
  100,
);
GEO.computeBoundingBox();
const CAIXA = GEO.boundingBox!;
const perto = (a: number, b: number) => Math.abs(a - b) < 1e-3;

ok("o contorno chega em x sem deformar", perto(CAIXA.min.x, 2) && perto(CAIXA.max.x, 12));
// O que este caso existe para pegar: girar o Shape com o sinal errado nega o z
// e espelha o quarteirao inteiro norte-sul. Nao lanca excecao, nao quebra o
// build, e na tela parece so "os predios estao do lado errado da rua".
ok("e em z TAMBEM, sem espelhar", perto(CAIXA.min.z, 5) && perto(CAIXA.max.z, 15));
ok(
  "a base assenta no terreno e a altura sobe dali",
  perto(CAIXA.min.y, 100) && perto(CAIXA.max.y, 130),
);

secao("Recorte urbano · arvores");

/**
 * Praca quadrada de 60 m (3600 m^2). Na densidade de 180 m^2 por tronco, cabem
 * 20 arvores. O centro esta longe do (0,0) de proposito: arvore espalhada fora
 * do poligono seria um erro que um quadrado centrado esconderia.
 */
const PRACA = {
  tags: { leisure: "park" },
  geometry: [
    { lat: -23.5604, lon: -46.6553 },
    { lat: -23.5604, lon: -46.65471 },
    { lat: -23.56094, lon: -46.65471 },
    { lat: -23.56094, lon: -46.6553 },
  ],
};
const COM_VERDE = montarQuarteirao(
  {
    predios: [],
    vias: [],
    arvores: [{ tags: { natural: "tree" }, lat: -23.5614, lon: -46.656 }],
    matas: [PRACA],
  },
  CENTRO,
  600,
  latLonParaLocal,
);

const mapeadas = COM_VERDE.arvores.filter((a) => a.medida);
const espalhadas = COM_VERDE.arvores.filter((a) => !a.medida);
ok("arvore de no vira arvore mapeada", mapeadas.length === 1);
ok(
  "no centro do recorte, ela cai na origem",
  Math.abs(mapeadas[0]!.x) < 0.5 && Math.abs(mapeadas[0]!.z) < 0.5,
);
ok("praca vira um bosque espalhado", espalhadas.length > 5 && espalhadas.length <= 25);
// O sorteio e semeado pela geometria do proprio poligono: duas montagens da
// mesma cena tem de dar a mesma arvore no mesmo lugar, senao o gemeo deixa de
// ser comparavel consigo mesmo entre um teste e outro.
const DE_NOVO = montarQuarteirao(
  { predios: [], vias: [], arvores: [], matas: [PRACA] },
  CENTRO,
  600,
  latLonParaLocal,
);
ok(
  "e o espalhamento e deterministico",
  DE_NOVO.arvores.length === espalhadas.length &&
    DE_NOVO.arvores.every((a, i) => Math.abs(a.x - espalhadas[i]!.x) < 1e-9),
);
// Os limites saem do PROPRIO poligono projetado, e nao de numeros chutados: a
// praca do fixture fica a leste e ao norte do centro, e escrever a caixa na mao
// so testaria se eu sei fazer a conta de cabeca.
const CANTOS = PRACA.geometry.map((g) => latLonParaLocal(g.lat, g.lon, CENTRO.lat, CENTRO.lon));
const LIM = {
  minX: Math.min(...CANTOS.map((c) => c.x)),
  maxX: Math.max(...CANTOS.map((c) => c.x)),
  minZ: Math.min(...CANTOS.map((c) => c.z)),
  maxZ: Math.max(...CANTOS.map((c) => c.z)),
};
ok(
  "nenhuma arvore da praca escapa do poligono",
  espalhadas.every((a) => a.x >= LIM.minX && a.x <= LIM.maxX && a.z >= LIM.minZ && a.z <= LIM.maxZ),
);
const RES_VERDE = resumirQuarteirao(COM_VERDE);
ok(
  "o resumo separa mapeada de espalhada",
  RES_VERDE.arvoresMapeadas === 1 && RES_VERDE.arvores === COM_VERDE.arvores.length,
);

/* ------------------------------------------------------------------ */
/* Credencial da IA: /configuracoes manda, ambiente cobre               */
/* ------------------------------------------------------------------ */
secao("Credencial da IA generativa");
{
  const { resolverCredencialIA } = await import("../src/dominio/ia-credencial.server");
  const soAmbiente = resolverCredencialIA({}, { ANTHROPIC_API_KEY: "sk-ant-x" });
  ok(
    "sem provedor no banco, a chave do ambiente liga a Anthropic",
    soAmbiente.provedor === "anthropic" &&
      soAmbiente.chaveApi === "sk-ant-x" &&
      soAmbiente.origem === "ambiente",
  );
  const nada = resolverCredencialIA({ provedor: "determinístico" }, {});
  ok(
    "sem nada, fica deterministico e sem chave",
    nada.provedor === "determinístico" && nada.chaveApi === null,
  );
  const banco = resolverCredencialIA(
    { provedor: "anthropic", chaveApi: " sk-banco " },
    { ANTHROPIC_API_KEY: "sk-ambiente" },
  );
  ok(
    "a chave de /configuracoes manda sobre a do ambiente (e sai sem espacos)",
    banco.chaveApi === "sk-banco" && banco.origem === "configuracoes",
  );
  const semChave = resolverCredencialIA(
    { provedor: "openai", chaveApi: "" },
    { OPENAI_API_KEY: "sk-oa" },
  );
  ok(
    "provedor escolhido sem chave no banco pega a variavel do proprio provedor",
    semChave.provedor === "openai" &&
      semChave.chaveApi === "sk-oa" &&
      semChave.variavel === "OPENAI_API_KEY",
  );
  const { descreverChave } = await import("../src/dominio/ia-credencial.server");
  ok(
    "token de sessao do Claude Code e reconhecido como tal, sem revelar a chave",
    descreverChave("sk-ant-oat01-segredo", "anthropic").includes("token de sessão") &&
      !descreverChave("sk-ant-oat01-segredo", "anthropic").includes("segredo"),
  );
  ok(
    "chave da OpenAI no provedor Anthropic e apontada como de outro provedor",
    descreverChave("sk-proj-abc", "anthropic").includes("outro provedor"),
  );
  ok(
    "chave da Anthropic no provedor OpenAI pede para trocar o provedor",
    descreverChave("sk-ant-api03-abc", "openai").includes("Troque o provedor"),
  );
  ok(
    "chave sem formato conhecido informa o tamanho e pede para conferir a colagem",
    descreverChave("abc", "anthropic").includes("3 caracteres"),
  );
  const cruzado = resolverCredencialIA({ provedor: "openai" }, { ANTHROPIC_API_KEY: "sk-ant" });
  ok(
    "chave de outro provedor no ambiente nao serve: OpenAI fica sem chave",
    cruzado.provedor === "openai" && cruzado.chaveApi === null && cruzado.origem === null,
  );
}

/* ------------------------------------------------------------------ */
/* Bloqueio remoto: o log vira comandos, os comandos viram situacao      */
/* ------------------------------------------------------------------ */
secao("Bloqueio remoto da máquina");
{
  const { lerRegistro, reduzirComandos, situacaoDe, comandoEmCurso, operacaoDe } =
    await import("../src/dominio/bloqueio");
  const base = { equipamentoId: "eq-1", deviceId: "DEV-1", fazendaId: "fz-1" };
  const reg = (comandoId: string, tipo: "desligar" | "ligar", estado: string, em: string) =>
    lerRegistro({ ...base, comandoId, tipo, estado, em, ator: "u1" })!;

  ok("registro estranho na auditoria e ignorado", lerRegistro({ qualquer: 1 }) === null);
  ok("registro valido e lido", reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z") !== null);

  ok(
    "sem comando, a maquina esta liberada",
    situacaoDe(reduzirComandos([])).situacao === "liberada",
  );

  const pedido = reduzirComandos([reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z")]);
  ok(
    "desligar pedido e 'a caminho', nunca 'bloqueada'",
    situacaoDe(pedido).situacao === "desligamento_pendente" &&
      comandoEmCurso(pedido)?.comandoId === "c1",
  );

  // O log chega do mais novo para o mais velho; a ordem nao pode importar.
  const entregue = reduzirComandos([
    reg("c1", "desligar", "entregue", "2026-09-16T10:01:00Z"),
    reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z"),
  ]);
  ok(
    "entregue ainda e 'a caminho', com a hora de entrega guardada",
    situacaoDe(entregue).situacao === "desligamento_pendente" &&
      entregue[0]!.estado === "entregue" &&
      entregue[0]!.entregueEm === "2026-09-16T10:01:00Z" &&
      entregue[0]!.criadoEm === "2026-09-16T10:00:00Z",
  );

  const confirmado = reduzirComandos([
    reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z"),
    reg("c1", "desligar", "confirmado", "2026-09-16T10:02:00Z"),
    reg("c1", "desligar", "entregue", "2026-09-16T10:01:00Z"),
  ]);
  ok(
    "so a confirmacao do rastreador torna a maquina bloqueada",
    situacaoDe(confirmado).situacao === "bloqueada" && comandoEmCurso(confirmado) === null,
  );

  const religando = reduzirComandos([
    reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z"),
    reg("c1", "desligar", "confirmado", "2026-09-16T10:02:00Z"),
    reg("c2", "ligar", "pendente", "2026-09-16T10:05:00Z"),
  ]);
  ok(
    "ligar pedido depois do bloqueio e 'religamento a caminho' e e o comando em curso",
    situacaoDe(religando).situacao === "religamento_pendente" &&
      comandoEmCurso(religando)?.comandoId === "c2",
  );

  const cancelado = reduzirComandos([
    reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z"),
    reg("c1", "desligar", "cancelado", "2026-09-16T10:01:00Z"),
  ]);
  ok(
    "comando cancelado nao conta: a maquina segue liberada",
    situacaoDe(cancelado).situacao === "liberada" && comandoEmCurso(cancelado) === null,
  );

  const foraDeOrdem = reduzirComandos([
    reg("c1", "desligar", "cancelado", "2026-09-16T10:01:00Z"),
    reg("c1", "desligar", "pendente", "2026-09-16T10:00:00Z"),
  ]);
  ok(
    "a transicao mais avancada vale, chegue na ordem que chegar",
    foraDeOrdem[0]!.estado === "cancelado",
  );

  ok(
    "operacao: andando e em funcionamento, parada e parada, offline e sem contato",
    operacaoDe({ online: true, velocidadeKmh: 4 }) === "em_funcionamento" &&
      operacaoDe({ online: true, velocidadeKmh: 0, rpm: 900 }) === "em_funcionamento" &&
      operacaoDe({ online: true, velocidadeKmh: 0 }) === "parada" &&
      operacaoDe({ online: false, velocidadeKmh: 9 }) === "sem_contato",
  );
}

/* ------------------------------------------------------------------ */
/* A umidade do solo saiu do produto: modelo, telas e alertas antigos   */
/* ------------------------------------------------------------------ */
secao("Umidade do solo fora do produto");
{
  const { umidadesParaTela, contextoParaTela, ROTULO_UMIDADE_AR } =
    await import("../src/dominio/alertas-texto");
  const { DEFINICOES, DEFINICOES_MECANICAS, NOMES_FEATURES, calcularDrivers } =
    await import("../src/dominio/risco");
  ok(
    "o modelo nao tem mais a variavel de umidade do solo, e a do ar e a unica umidade",
    !("umidadeSoloPct" in DEFINICOES) &&
      !NOMES_FEATURES.some((n: string) => /solo/i.test(n)) &&
      DEFINICOES_MECANICAS.umidadeArPct.rotulo === ROTULO_UMIDADE_AR,
  );
  ok(
    "nenhum driver ambiental fala de umidade",
    !calcularDrivers(AMBIENTE_CALMO).some((d) => /umidade/i.test(d.rotulo)),
  );
  const antigo = umidadesParaTela(
    "TR-01 em risco alto · Umidade do solo",
    "Score 72 (ambiental 72) · Umidade do solo 47.3 % · solo 47.3%",
  );
  ok(
    "alerta antigo cujo driver era a umidade do solo perde o driver e o 'solo N%'",
    antigo.titulo === "TR-01 em risco alto" && antigo.contexto === "Score 72 (ambiental 72)",
  );
  const ambiguo = umidadesParaTela(
    "TR-01 em risco alto · Umidade do ar",
    "Score 72 (ambiental 72) · Umidade do ar 47.3 % · solo 47.3%",
  );
  ok(
    "no dia em que as duas se chamaram 'do ar', valor igual ao do solo denuncia a do solo",
    ambiguo.titulo === "TR-01 em risco alto" && !/midade/.test(ambiguo.contexto),
  );
  const estimada = umidadesParaTela(
    "TR-01 em risco alto · Umidade do solo estimada",
    "Score 70 (ambiental 70) · Umidade do solo estimada 50 % · solo 50%",
  );
  ok("a variante 'estimada' tambem some", estimada.titulo === "TR-01 em risco alto");
  const daPlaca = umidadesParaTela(
    "TR-01 em risco alto · Umidade do ar (placa)",
    "Score 66 (ambiental 20 · mecânico 66) · Umidade do ar (placa) 93 % · solo 31.2%",
  );
  ok(
    "umidade do ar medida pela placa fica 'Umidade do ar', sem marca e sem 'solo N%'",
    daPlaca.titulo === "TR-01 em risco alto · Umidade do ar" &&
      daPlaca.contexto === "Score 66 (ambiental 20 · mecânico 66) · Umidade do ar 93 %",
  );
  const deNovo = umidadesParaTela(daPlaca.titulo, daPlaca.contexto);
  ok(
    "aplicar duas vezes nao muda nada",
    deNovo.titulo === daPlaca.titulo && deNovo.contexto === daPlaca.contexto,
  );
  const outro = umidadesParaTela(
    "TR-01 em risco crítico · Pressão do óleo",
    "Score 90 · Pressão do óleo 0.2 bar · solo 30%",
  );
  ok(
    "alerta de outro driver so perde o 'solo N%'",
    outro.titulo === "TR-01 em risco crítico · Pressão do óleo" &&
      outro.contexto === "Score 90 · Pressão do óleo 0.2 bar",
  );
  ok(
    "contextoParaTela tira agua e solo",
    contextoParaTela("Score 80 · Vento 40 km/h · solo 22% · água 999 m") ===
      "Score 80 · Vento 40 km/h",
  );
}

console.log(
  falhas === 0
    ? `\n✓ Núcleo de domínio verificado — todos os casos passaram.\n`
    : `\n✗ ${falhas} caso(s) falharam.\n`,
);
process.exit(falhas === 0 ? 0 : 1);
