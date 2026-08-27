/**
 * Banco de provas da física do simulador — roda sem navegador.
 *
 * Verifica os comportamentos que o projeto depende de serem REAIS, não
 * animados: sustentar o próprio peso, acelerar, frear, patinar na lama,
 * acompanhar o relevo e transferir carga na curva.
 *
 * A diferença para a versão anterior é de onde vem a física. Antes havia um
 * integrador próprio em `veiculo.ts` e este arquivo o chamava direto. Agora a
 * física é do motor portado do Sketchbook, que só existe montado dentro de um
 * mundo — então os ensaios passam pela `bancada`, que monta o mesmo mundo, a
 * mesma fazenda e a mesma máquina que a tela monta, sem navegador. O que este
 * arquivo mede é o simulador de produção, não uma cópia dele.
 *
 * Sem framework de propósito: o projeto não tem runner configurado, e um
 * arquivo executável direto é mais fácil de rodar no meio de um teste de campo
 * do que instalar infraestrutura de teste.
 */
import { criarBancada, PASSO_S } from "./bancada";
import {
  cargaMotor,
  inclinacaoGraus,
  nomeMarcha,
  velocidadeKmh,
  vibracaoG,
} from "../src/dominio/campo3d/veiculo";
import {
  ENCOSTA,
  LAGO,
  PARTIDA,
  alturaEm,
  atritoEm,
  rolamentoEm,
  zonaEm,
} from "../src/dominio/campo3d/terreno";

const G = 9.80665;
/** Massa do trator de referência, para conferir o peso sustentado. */
const MASSA_TRATOR_KG = 3400;
const PESO_TRATOR_N = MASSA_TRATOR_KG * G;

let falhas = 0;
function checar(nome: string, condicao: boolean, detalhe: string) {
  const marca = condicao ? "OK  " : "FALHA";
  if (!condicao) falhas++;
  console.log(`${marca} | ${nome}: ${detalhe}`);
}
const secao = (t: string) => console.log(`\n=== ${t} ===`);

secao("1. Assentamento da suspensão (10 s parado na sede)");
{
  const b = await criarBancada();
  b.rodar(10);
  const e = b.estado;
  const carga = e.rodas.reduce((a, r) => a + r.cargaN, 0);
  checar(
    "peso sustentado",
    Math.abs(carga - PESO_TRATOR_N) / PESO_TRATOR_N < 0.12,
    `soma das cargas ${(carga / 1000).toFixed(1)} kN vs peso ${(PESO_TRATOR_N / 1000).toFixed(1)} kN`,
  );
  checar(
    "as quatro rodas no chão",
    e.rodas.every((r) => r.noChao),
    `${e.rodas.filter((r) => r.noChao).length}/4`,
  );
  checar("máquina parada", Math.abs(velocidadeKmh(e)) < 0.6, `${velocidadeKmh(e).toFixed(2)} km/h`);
  checar("nivelada na sede", inclinacaoGraus(e) < 6, `${inclinacaoGraus(e).toFixed(1)}°`);
  // Parada e nivelada, o MPU6050 tem que ler exatamente a gravidade. Se ler
  // mais, alguma força ficou sem oposição no somatório e toda a telemetria de
  // vibração sai envenenada na origem.
  checar(
    "acelerômetro lê 1 g parado",
    vibracaoG(e) < 0.05,
    `|a| = ${(Math.hypot(e.acelLocalX, e.acelLocalY, e.acelLocalZ) / G).toFixed(3)} g → vibração ${vibracaoG(e).toFixed(3)} g`,
  );
  b.descartar();
}

secao("2. Arrasto de rolamento do solo");
{
  const b = await criarBancada();
  b.rodar(6);
  const infos = b.maquina.rayCastVehicle.wheelInfos;
  const e = b.estado;
  // O arrasto é um teto de impulso por roda; a força que ele representa é o
  // impulso dividido pelo passo.
  const arrastoN = infos.reduce((a, i) => a + i.brake, 0) / PASSO_S;
  const esperadoN = infos.reduce((a, i) => a + rolamentoEm(e.x, e.z) * i.suspensionForce, 0);
  checar(
    "arrasto acompanha a carga do momento",
    Math.abs(arrastoN - esperadoN) / Math.max(1, esperadoN) < 0.35,
    `${(arrastoN / 1000).toFixed(2)} kN aplicado vs ${(esperadoN / 1000).toFixed(2)} kN que o solo cobra agora`,
  );
  checar(
    "arrasto é uma fração do peso, não um freio",
    arrastoN < PESO_TRATOR_N * 0.12,
    `${(arrastoN / 1000).toFixed(2)} kN contra um peso de ${(PESO_TRATOR_N / 1000).toFixed(1)} kN`,
  );
  b.descartar();
}

secao("3. Aceleração a fundo em piso firme (30 s)");
{
  const b = await criarBancada();
  let subidas = 0;
  let descidas = 0;
  let marchaAnterior = b.maquina.gear;
  b.comandar("acelerar", true);
  for (let i = 0; i < 30 * 60; i++) {
    b.rodar(PASSO_S);
    if (b.maquina.gear > marchaAnterior) subidas++;
    if (b.maquina.gear < marchaAnterior) descidas++;
    marchaAnterior = b.maquina.gear;
  }
  const e = b.estado;
  const kmh = velocidadeKmh(e);
  const topo = Math.max(...Object.values(b.maquina.gearsMaxSpeeds)) * 3.6;
  checar("andou para frente", kmh > 3, `${kmh.toFixed(1)} km/h em ${nomeMarcha(e.marcha)}`);
  checar(
    "chega perto da velocidade de transporte",
    kmh > topo * 0.5,
    `${kmh.toFixed(1)} km/h, sendo ${topo.toFixed(0)} km/h o topo da última marcha`,
  );
  checar("velocidade plausível de trator", kmh < 50, `${kmh.toFixed(1)} km/h`);
  checar("motor em rotação de trabalho", e.rpm > 900 && e.rpm <= 2600, `${e.rpm.toFixed(0)} rpm`);
  checar("carga do motor > 0", cargaMotor(e) > 0.1, `${(cargaMotor(e) * 100).toFixed(0)} %`);
  // Acelerando em linha reta num piso firme o câmbio só sobe. Se ele desce, a
  // máquina está perdendo velocidade dentro da própria marcha — e cada troca
  // custa 0,2 s de força zero, que realimenta a perda.
  checar(
    "câmbio não fica caçando marcha",
    descidas === 0,
    `${subidas} subida(s) e ${descidas} descida(s) de marcha em 30 s`,
  );
  b.descartar();
}

secao("4. Frenagem");
{
  const b = await criarBancada();
  b.comandar("acelerar", true);
  b.rodar(20);
  const antes = Math.abs(velocidadeKmh(b.estado));
  b.comandar("acelerar", false);
  b.comandar("frear", true);
  b.rodar(0.2);
  const chegouNasRodas = b.maquina.rayCastVehicle.wheelInfos.every((i) => i.brake > 1e4);
  b.rodar(4.8);
  const depois = Math.abs(velocidadeKmh(b.estado));
  // O freio da tela publica `freio: 1` na telemetria. Se ele não chegar às
  // rodas, o pacote REV J mente sobre o que a máquina fez.
  checar(
    "o comando de freio chega às rodas",
    chegouNasRodas,
    `teto de impulso por roda [${b.maquina.rayCastVehicle.wheelInfos.map((i) => i.brake.toFixed(0)).join(", ")}]`,
  );
  checar(
    "freio reduz a velocidade",
    depois < antes * 0.35,
    `${antes.toFixed(1)} → ${depois.toFixed(1)} km/h em 5 s`,
  );
  b.descartar();
}

secao("5. Atrito do terreno");
{
  const seco = atritoEm(PARTIDA.x, PARTIDA.z);
  const lama = atritoEm(LAGO.x + LAGO.raio + 12, LAGO.z);
  checar("solo firme segura bem", seco > 0.8, `atrito ${seco.toFixed(2)} na sede`);
  checar("várzea segura pouco", lama < 0.5, `atrito ${lama.toFixed(2)} na margem do lago`);
  checar("lama é bem pior que seco", lama < seco * 0.6, `${lama.toFixed(2)} vs ${seco.toFixed(2)}`);
}

secao("6. Patinagem na lama (10 s a fundo na várzea)");
{
  const bx = LAGO.x + LAGO.raio + 14;
  const bz = LAGO.z;
  const b = await criarBancada({ x: bx, z: bz });
  const partidaX = b.estado.x;
  const partidaZ = b.estado.z;
  b.comandar("acelerar", true);
  b.rodar(10);
  const e = b.estado;
  const avanco = Math.hypot(e.x - partidaX, e.z - partidaZ);
  checar(
    "rodas patinam na lama",
    e.patinagem > 0.25,
    `patinagem ${(e.patinagem * 100).toFixed(0)} %`,
  );
  console.log(`     (avanço em 10 s de lama: ${avanco.toFixed(1)} m · zona ${zonaEm(e.x, e.z)})`);
  b.descartar();
}

secao("7. Encosta: inclinação real do chassi");
{
  const ex = ENCOSTA.x - ENCOSTA.raio * 0.75;
  const ez = ENCOSTA.z;
  const b = await criarBancada({ x: ex, z: ez, assentarS: 6 });
  const e = b.estado;
  const inc = inclinacaoGraus(e);
  const hAqui = alturaEm(ex, ez);
  const hLa = alturaEm(ex + 25, ez);
  checar(
    "terreno realmente sobe",
    hLa > hAqui + 2,
    `${hAqui.toFixed(1)} m → ${hLa.toFixed(1)} m em 25 m`,
  );
  checar("chassi acompanha o relevo", inc > 5 && inc < 35, `inclinação ${inc.toFixed(1)}°`);
  checar("não tombou sozinha", !e.tombado, `tombado = ${e.tombado}`);
  b.descartar();
}

secao("8. Transferência de carga na curva");
{
  const b = await criarBancada();
  b.comandar("acelerar", true);
  b.rodar(15);
  b.comandar("direita", true);
  b.rodar(3);
  const e = b.estado;
  const esq = (e.rodas[0]!.cargaN + e.rodas[2]!.cargaN) / 1000;
  const dir = (e.rodas[1]!.cargaN + e.rodas[3]!.cargaN) / 1000;
  checar(
    "curva transfere carga entre os lados",
    Math.abs(esq - dir) > 0.8,
    `esquerda ${esq.toFixed(1)} kN vs direita ${dir.toFixed(1)} kN`,
  );
  checar("guinada acontece", Math.abs(e.velGuinada) > 0.02, `${e.velGuinada.toFixed(3)} rad/s`);
  b.descartar();
}

secao("9. Determinismo");
{
  // Não há mais nenhuma fonte de acaso no caminho da física: o `Math.random`
  // que existe no cenário é só das gotas de chuva, que não tocam a máquina.
  // Então duas execuções têm que ser idênticas, não apenas parecidas — se
  // divergirem, alguma coisa entrou lendo relógio ou sorteio.
  const rodada = async () => {
    const b = await criarBancada();
    b.comandar("acelerar", true);
    b.rodar(8);
    const { x, z } = b.estado;
    b.descartar();
    return { x, z };
  };
  const a = await rodada();
  const c = await rodada();
  checar(
    "duas execuções dão o mesmo resultado",
    a.x === c.x && a.z === c.z,
    `Δx ${Math.abs(a.x - c.x).toExponential(2)} m · Δz ${Math.abs(a.z - c.z).toExponential(2)} m`,
  );
}

console.log(`\n${falhas === 0 ? "TODOS OS TESTES PASSARAM" : `${falhas} TESTE(S) FALHARAM`}`);
process.exit(falhas === 0 ? 0 : 1);
