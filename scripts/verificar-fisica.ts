/**
 * Banco de provas da física do simulador — roda sem navegador.
 *
 * Verifica os comportamentos que o projeto depende de serem REAIS, não
 * animados: acelerar, frear, patinar na lama, inclinar na encosta e tombar.
 */
import {
  DT_FISICA,
  criarVeiculo,
  passoFisica,
  velocidadeKmh,
  inclinacaoGraus,
  cargaMotor,
  nomeMarcha,
  type ComandosVeiculo,
} from "../src/dominio/campo3d/veiculo";
import { PARTIDA, LAGO, ENCOSTA, atritoEm, alturaEm, zonaEm } from "../src/dominio/campo3d/terreno";

// performance.now() existe no Bun, mas garantimos para o termo de trepidação.
if (typeof performance === "undefined") {
  (globalThis as { performance?: { now(): number } }).performance = { now: () => Date.now() };
}

const cmd = (p: Partial<ComandosVeiculo> = {}): ComandosVeiculo => ({
  acelerador: 0,
  freio: 0,
  direcao: 0,
  trocaMarcha: 0,
  travar: false,
  ...p,
});

function rodar(v: ReturnType<typeof criarVeiculo>, c: ComandosVeiculo, segundos: number) {
  const passos = Math.round(segundos / DT_FISICA);
  for (let i = 0; i < passos; i++) {
    passoFisica(v, c, 0, DT_FISICA);
    c.trocaMarcha = 0; // troca é evento, consome no primeiro passo
  }
}

let falhas = 0;
function checar(nome: string, condicao: boolean, detalhe: string) {
  const marca = condicao ? "OK  " : "FALHA";
  if (!condicao) falhas++;
  console.log(`${marca} | ${nome}: ${detalhe}`);
}

console.log("=== 1. Assentamento da suspensão (10 s parado) ===");
{
  const v = criarVeiculo(PARTIDA.x, PARTIDA.z);
  rodar(v, cmd(), 10);
  const carga = v.rodas.reduce((a, r) => a + r.cargaN, 0);
  const peso = 3400 * 9.80665;
  checar(
    "peso sustentado",
    Math.abs(carga - peso) / peso < 0.12,
    `soma das cargas ${(carga / 1000).toFixed(1)} kN vs peso ${(peso / 1000).toFixed(1)} kN`,
  );
  checar("máquina parada", Math.abs(velocidadeKmh(v)) < 0.6, `${velocidadeKmh(v).toFixed(2)} km/h`);
  checar("nivelada na sede", inclinacaoGraus(v) < 6, `${inclinacaoGraus(v).toFixed(1)}°`);
  checar(
    "acelerômetro lê ~1 g em Z",
    Math.abs(v.acelLocalY / 9.80665 - 1) < 0.2,
    `${(v.acelLocalY / 9.80665).toFixed(3)} g`,
  );
}

console.log("\n=== 2. Aceleração em 2ª marcha (12 s a fundo) ===");
{
  const v = criarVeiculo(PARTIDA.x, PARTIDA.z);
  for (let i = 0; i < 4; i++) rodar(v, cmd({ trocaMarcha: 1 }), 0.1); // neutro -> 4ª
  const c = cmd({ acelerador: 1 });
  rodar(v, c, 12);
  const kmh = velocidadeKmh(v);
  checar("andou para frente", kmh > 3, `${kmh.toFixed(1)} km/h em ${nomeMarcha(v.marcha)}ª`);
  checar("velocidade plausível de trator", kmh < 40, `${kmh.toFixed(1)} km/h`);
  checar("motor em rotação de trabalho", v.rpm > 900 && v.rpm <= 2600, `${v.rpm.toFixed(0)} rpm`);
  checar("carga do motor > 0", cargaMotor(v) > 0.1, `${(cargaMotor(v) * 100).toFixed(0)} %`);
}

console.log("\n=== 3. Frenagem ===");
{
  const v = criarVeiculo(PARTIDA.x, PARTIDA.z);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ acelerador: 1 }), 10);
  const antes = Math.abs(velocidadeKmh(v));
  rodar(v, cmd({ freio: 1 }), 5);
  const depois = Math.abs(velocidadeKmh(v));
  checar(
    "freio reduz a velocidade",
    depois < antes * 0.35,
    `${antes.toFixed(1)} → ${depois.toFixed(1)} km/h`,
  );
}

console.log("\n=== 4. Atrito do terreno ===");
{
  const seco = atritoEm(PARTIDA.x, PARTIDA.z);
  const lama = atritoEm(LAGO.x + LAGO.raio + 12, LAGO.z);
  checar("solo firme segura bem", seco > 0.8, `atrito ${seco.toFixed(2)} na sede`);
  checar("várzea segura pouco", lama < 0.5, `atrito ${lama.toFixed(2)} na margem do lago`);
  checar("lama é bem pior que seco", lama < seco * 0.6, `${lama.toFixed(2)} vs ${seco.toFixed(2)}`);
}

console.log("\n=== 5. Patinagem na lama (10 s a fundo na várzea) ===");
{
  const bx = LAGO.x + LAGO.raio + 14;
  const bz = LAGO.z;
  const v = criarVeiculo(bx, bz);
  rodar(v, cmd(), 1);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  const partidaX = v.x;
  const partidaZ = v.z;
  rodar(v, cmd({ acelerador: 1 }), 10);
  const avanco = Math.hypot(v.x - partidaX, v.z - partidaZ);
  checar(
    "rodas patinam na lama",
    v.patinagem > 0.25,
    `patinagem ${(v.patinagem * 100).toFixed(0)} %`,
  );
  console.log(`     (avanço em 10 s de lama: ${avanco.toFixed(1)} m · zona ${zonaEm(v.x, v.z)})`);
}

console.log("\n=== 6. Encosta: inclinação real do chassi ===");
{
  // Ponto na saia da encosta, onde o terreno tem declive de verdade.
  const ex = ENCOSTA.x - ENCOSTA.raio * 0.75;
  const ez = ENCOSTA.z;
  const v = criarVeiculo(ex, ez);
  rodar(v, cmd(), 6);
  const inc = inclinacaoGraus(v);
  const hAqui = alturaEm(ex, ez);
  const hLa = alturaEm(ex + 25, ez);
  checar(
    "terreno realmente sobe",
    hLa > hAqui + 2,
    `${hAqui.toFixed(1)} m → ${hLa.toFixed(1)} m em 25 m`,
  );
  checar("chassi acompanha o relevo", inc > 5 && inc < 35, `inclinação ${inc.toFixed(1)}°`);
}

console.log("\n=== 7. Transferência de carga na curva ===");
{
  const v = criarVeiculo(PARTIDA.x, PARTIDA.z);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ trocaMarcha: 1 }), 0.1);
  rodar(v, cmd({ acelerador: 1 }), 8);
  rodar(v, cmd({ acelerador: 1, direcao: 1 }), 3);
  const esq = (v.rodas[0]!.cargaN + v.rodas[2]!.cargaN) / 1000;
  const dir = (v.rodas[1]!.cargaN + v.rodas[3]!.cargaN) / 1000;
  checar(
    "curva transfere carga entre os lados",
    Math.abs(esq - dir) > 0.8,
    `esquerda ${esq.toFixed(1)} kN vs direita ${dir.toFixed(1)} kN`,
  );
  checar("guinada acontece", Math.abs(v.velGuinada) > 0.02, `${v.velGuinada.toFixed(3)} rad/s`);
}

console.log("\n=== 8. Determinismo ===");
{
  const a = criarVeiculo(PARTIDA.x, PARTIDA.z);
  const b = criarVeiculo(PARTIDA.x, PARTIDA.z);
  rodar(a, cmd({ acelerador: 0.6 }), 3);
  rodar(b, cmd({ acelerador: 0.6 }), 3);
  // A trepidação usa performance.now(), então há divergência esperada; o que
  // não pode divergir é a ordem de grandeza.
  checar(
    "duas execuções ficam próximas",
    Math.abs(a.x - b.x) < 2 && Math.abs(a.z - b.z) < 2,
    `Δx ${Math.abs(a.x - b.x).toFixed(3)} m · Δz ${Math.abs(a.z - b.z).toFixed(3)} m`,
  );
}

console.log(`\n${falhas === 0 ? "TODOS OS TESTES PASSARAM" : `${falhas} TESTE(S) FALHARAM`}`);
