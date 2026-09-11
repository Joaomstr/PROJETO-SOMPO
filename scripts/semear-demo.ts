/**
 * Carteira de DEMONSTRAÇÃO — máquinas dentro do imóvel, com telemetria fresca.
 *
 * O que faz, nesta ordem:
 *   1. remove a semeadura anterior (tudo que tem a marca da demo — nunca o
 *      rastreador real nem os pacotes que passaram pelo endpoint);
 *   2. para cada fazenda com ZIP do CAR arquivado, lê o polígono do imóvel e
 *      sorteia posições SÓ dentro dele (uma minoria cai em APP/Reserva de
 *      propósito, para o aviso de navegabilidade ter o que mostrar);
 *   3. cria equipamento + rastreador e 10 pacotes por máquina, terminando
 *      AGORA — rode de novo antes de apresentar e a frota aparece "online".
 *
 * O score é a transcrição do eixo mecânico de `src/dominio/risco.ts` (mesmos
 * pesos, normalizações e noisy-or), a mesma usada em
 * `supabase/semear-carteira-demo.sql`. Tudo sai marcado como simulado:
 * `perfil = 'seed-sql'` na telemetria, `origem = 'simulado'` nos alertas e na
 * auditoria, `dados_sinteticos = true`.
 *
 * Por que escrever direto no banco e não pelo endpoint público: 600 pacotes
 * pelo endpoint seriam 600 invocações serverless para produzir dado que já se
 * sabe simulado. O caminho real de produção continua sendo o endpoint — é por
 * ele que o rastreador SAM-001-ANG-01 entra.
 *
 *   bun scripts/semear-demo.ts            # limpa e semeia 60 máquinas
 *   bun scripts/semear-demo.ts 40         # outra quantidade
 *   bun scripts/semear-demo.ts --limpar   # só remove a demo
 */
import { readFileSync } from "node:fs";
import { lerCar, poligonosEmMetros } from "../src/dominio/campo3d/car";
import { latLonParaLocal, localParaLatLon } from "../src/dominio/campo3d/sensores";

const args = process.argv.slice(2);
const SO_LIMPAR = args.includes("--limpar");
const TOTAL = Number(args.find((a) => /^\d+$/.test(a)) ?? 60);
const PACOTES = 10;
const INTERVALO_S = 600; // 10 min entre pacotes → ~1h40 de jornada

/* ---------------- credenciais (só do servidor, nunca impressas) ---------------- */
function lerEnv(arquivo: string): Record<string, string> {
  const fora: Record<string, string> = {};
  try {
    for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m) fora[m[1]!] = m[2]!.replace(/^["']|["']$/g, "").trim();
    }
  } catch {
    /* arquivo ausente: segue com o outro */
  }
  return fora;
}
const env = { ...lerEnv(".env"), ...lerEnv(".env.local") };
const SUPA = env["SUPABASE_URL"] || env["VITE_SUPABASE_URL"];
const CHAVE = env["SUPABASE_SERVICE_ROLE_KEY"];
if (!SUPA || !CHAVE)
  throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (em .env.local) são obrigatórios.");
const CAB = { apikey: CHAVE, authorization: `Bearer ${CHAVE}`, "content-type": "application/json" };

async function rest<T = unknown>(caminho: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SUPA}/rest/v1/${caminho}`, {
    ...init,
    headers: { ...CAB, ...((init?.headers as Record<string, string>) ?? {}) },
  });
  const txt = await r.text();
  if (!r.ok)
    throw new Error(`${init?.method ?? "GET"} ${caminho} → HTTP ${r.status}: ${txt.slice(0, 300)}`);
  return (txt ? JSON.parse(txt) : null) as T;
}

async function inserirEmLotes(tabela: string, linhas: Record<string, unknown>[], extra = "") {
  for (let i = 0; i < linhas.length; i += 200) {
    await rest(`${tabela}${extra}`, {
      method: "POST",
      body: JSON.stringify(linhas.slice(i, i + 200)),
    });
  }
}

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------- sorteio determinístico ---------------- */
let semente = 20260905;
function rnd(): number {
  semente = (semente * 1103515245 + 12345) & 0x7fffffff;
  return semente / 0x7fffffff;
}
const entre = (a: number, b: number) => a + rnd() * (b - a);
const escolha = <T>(v: readonly T[]): T => v[Math.floor(rnd() * v.length)]!;

/* ---------------- geometria: dentro do imóvel ---------------- */
type Anel = Array<[number, number]>;
type Registros = Anel[][];

function dentroDoRegistro(x: number, z: number, registro: Anel[]): boolean {
  let dentro = false;
  for (const anel of registro) {
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, zi] = anel[i]!;
      const [xj, zj] = anel[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
    }
  }
  return dentro;
}
const dentroDeAlgum = (x: number, z: number, r: Registros) =>
  r.some((reg) => dentroDoRegistro(x, z, reg));

function caixa(r: Registros) {
  let xMin = Infinity,
    xMax = -Infinity,
    zMin = Infinity,
    zMax = -Infinity;
  for (const reg of r)
    for (const anel of reg)
      for (const [x, z] of anel) {
        if (x < xMin) xMin = x;
        if (x > xMax) xMax = x;
        if (z < zMin) zMin = z;
        if (z > zMax) zMax = z;
      }
  return { xMin, xMax, zMin, zMax };
}

/* ---------------- catálogo de frota plausível ---------------- */
const MODELOS = [
  ["John Deere 6110J", 780_000],
  ["New Holland T7.260", 980_000],
  ["Massey Ferguson 7719", 890_000],
  ["Valtra BH 180", 640_000],
  ["Case IH Puma 215", 1_050_000],
  ["John Deere 8R 410", 1_890_000],
  ["New Holland TL75E", 320_000],
  ["Valtra A114", 410_000],
] as const;
const NOMES = [
  "Adriano",
  "Bruno",
  "Caio",
  "Diego",
  "Edson",
  "Fábio",
  "Gilmar",
  "Hélio",
  "Ivan",
  "Jonas",
  "Kléber",
  "Lucas",
  "Marcos",
  "Nelson",
  "Otávio",
  "Paulo",
  "Rafael",
  "Sérgio",
  "Tiago",
  "Vitor",
];
const SOBRENOMES = [
  "Almeida",
  "Barbosa",
  "Cardoso",
  "Duarte",
  "Esteves",
  "Farias",
  "Gonçalves",
  "Henrique",
  "Jardim",
  "Lemos",
  "Moraes",
  "Nogueira",
  "Oliveira",
  "Pacheco",
  "Queiroz",
  "Ribeiro",
  "Souza",
  "Teixeira",
];

/* ---------------- modelo de risco (eixo mecânico, como risco.ts) ---------------- */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function scoreMecanico(tmotor: number, tilt: number, vib: number): number {
  const quente = Math.pow(clamp((tmotor - 88) / 32, 0, 1), 0.9);
  const incl = Math.pow(clamp((Math.abs(tilt) - 8) / 17, 0, 1), 0.85);
  const vibra = clamp((vib - 0.35) / 1.45, 0, 1);
  const sev = [90 * quente, 95 * incl, 55 * vibra, 60 * incl * vibra, 40 * quente * vibra];
  const sobrevive = sev.reduce((acc, s) => acc * (1 - clamp(s, 0, 100) / 100), 1);
  return Number((100 * (1 - sobrevive)).toFixed(1));
}
const combinar = (amb: number, mec: number) =>
  Number((100 * (1 - (1 - amb / 100) * (1 - mec / 100))).toFixed(1));
const faixaDe = (s: number) =>
  s >= 80 ? "critico" : s >= 60 ? "alto" : s >= 35 ? "moderado" : "baixo";

/* ---------------- 1. limpar a demo anterior ---------------- */
async function limpar() {
  const alvo = await rest<Array<{ device_id: string; equipamento_id: string }>>(
    "dispositivos_campo?select=device_id,equipamento_id&token_prefixo=eq.agr_demo",
  );
  const devices = alvo.map((d) => d.device_id);
  const equipamentos = alvo.map((d) => d.equipamento_id).filter(Boolean);
  const lista = (v: string[]) => `(${v.map((s) => `"${s}"`).join(",")})`;
  await rest("auditoria?chave=like.seed-sql:*", { method: "DELETE" });
  for (let i = 0; i < devices.length; i += 100) {
    const fatia = lista(devices.slice(i, i + 100));
    await rest(`alertas_campo?device_id=in.${fatia}`, { method: "DELETE" });
    await rest(`eventos_telemetria?device_id=in.${fatia}`, { method: "DELETE" });
    await rest(`dispositivos_campo?device_id=in.${fatia}`, { method: "DELETE" });
  }
  await rest("eventos_telemetria?perfil=eq.seed-sql", { method: "DELETE" });
  for (let i = 0; i < equipamentos.length; i += 100) {
    await rest(`equipamentos?id=in.${lista(equipamentos.slice(i, i + 100))}`, { method: "DELETE" });
  }
  console.log(
    `limpeza: ${devices.length} rastreadores, ${equipamentos.length} equipamentos e a telemetria/alertas/auditoria da demo removidos`,
  );
}

/* ---------------- 2. fazendas com CAR ---------------- */
interface Fazenda {
  id: string;
  nome: string;
  lat: number;
  lon: number;
  area_ha: number;
  car_zip_b64: string;
}

async function main() {
  await limpar();
  if (SO_LIMPAR) return;

  const fazendas = await rest<Fazenda[]>(
    "fazendas?select=id,nome,lat,lon,area_ha,car_zip_b64&ativo=eq.true",
  );
  const comCar = fazendas.filter((f) => f.car_zip_b64);
  if (!comCar.length) throw new Error("nenhuma fazenda com ZIP do CAR arquivado");

  // cota por área, mínimo 3 por unidade, total exato
  const areaTotal = comCar.reduce((s, f) => s + (f.area_ha || 1), 0);
  const cotas = comCar.map((f) => Math.max(3, Math.round((TOTAL * (f.area_ha || 1)) / areaTotal)));
  const sobra = TOTAL - cotas.reduce((a, b) => a + b, 0);
  const maior = cotas.indexOf(Math.max(...cotas));
  cotas[maior] = Math.max(3, cotas[maior]! + sobra);

  const agora = Math.floor(Date.now() / 1000);
  const equipamentos: Record<string, unknown>[] = [];
  const plano: Array<{
    f: Fazenda;
    sigla: string;
    idx: number;
    nome: string;
    centro: { lat: number; lon: number };
    contorno: Registros;
    /** APP + Reserva Legal: zona não-vai legal. */
    protegida: Registros;
    /** "Remanescente de Vegetação Nativa" da camada Cobertura do Solo do CAR: mata. */
    vegetacao: Registros;
  }> = [];

  for (const [fi, f] of comCar.entries()) {
    const bytes = Uint8Array.from(atob(f.car_zip_b64), (c) => c.charCodeAt(0));
    const { imovel } = await lerCar(bytes);
    const pol = poligonosEmMetros(imovel);
    // A mata vem do próprio CAR (camada Cobertura do Solo), na mesma projeção
    // dos outros polígonos: trator parado dentro de vegetação nativa não é
    // cenário de trabalho — é o aviso de navegabilidade que a demo mostra de
    // propósito só numa minoria.
    const vegetacao: Registros = imovel.cobertura
      .filter((c) => /vegeta/i.test(c.classe))
      .flatMap((c) =>
        c.poligonos.map((registro) =>
          registro.map((anel) =>
            anel.map(([lat, lon]) => {
              const q = latLonParaLocal(lat, lon, imovel.centro.lat, imovel.centro.lon);
              return [q.x, q.z] as [number, number];
            }),
          ),
        ),
      );
    const dLat = Math.abs(imovel.centro.lat - f.lat);
    const dLon = Math.abs(imovel.centro.lon - f.lon);
    const sigla =
      (f.nome
        .replace(/[^A-Za-zÀ-ú]/g, "")
        .slice(0, 2)
        .toUpperCase() || "FZ") +
      (fi + 1);
    console.log(
      `${f.nome}: ${cotas[fi]} máquinas · imóvel ${imovel.areaHa.toFixed(0)} ha · ` +
        `sede ${dLat < 1e-4 && dLon < 1e-4 ? "= centro do CAR" : `DIFERE do centro do CAR (${(dLat * 111320).toFixed(0)} m / ${(dLon * 111320).toFixed(0)} m)`}`,
    );
    for (let i = 1; i <= cotas[fi]!; i++) {
      const [modelo, valor] = escolha(MODELOS);
      const nome = `${sigla}-${String(i).padStart(3, "0")}`;
      equipamentos.push({
        fazenda_id: f.id,
        nome,
        tipo: "trator",
        modelo,
        ano: Math.floor(entre(2009, 2025)),
        condutor: `${escolha(NOMES)} ${escolha(SOBRENOMES)}`,
        valor_segurado_brl: Math.round(valor * entre(0.85, 1.15)),
        ativo: true,
      });
      plano.push({
        f,
        sigla,
        idx: i,
        nome,
        centro: imovel.centro,
        contorno: pol.contorno,
        protegida: [...pol.app, ...pol.reservaLegal],
        vegetacao,
      });
    }
  }

  const criados = await rest<Array<{ id: string; nome: string; fazenda_id: string }>>(
    "equipamentos?select=id,nome,fazenda_id",
    {
      method: "POST",
      headers: { prefer: "return=representation" },
      body: JSON.stringify(equipamentos),
    },
  );
  console.log(`${criados.length} equipamentos criados`);

  /* ---------------- 3. rastreadores + telemetria ---------------- */
  const dispositivos: Record<string, unknown>[] = [];
  const telemetria: Record<string, unknown>[] = [];
  const alertas: Record<string, unknown>[] = [];
  const auditoria: Record<string, unknown>[] = [];
  const porFaixa: Record<string, number> = {};

  for (const p of plano) {
    const eq = criados.find((c) => c.nome === p.nome && c.fazenda_id === p.f.id);
    if (!eq) continue;
    const deviceId = `SAM-${p.sigla}-${String(p.idx).padStart(3, "0")}`;
    dispositivos.push({
      device_id: deviceId,
      equipamento_id: eq.id,
      fazenda_id: p.f.id,
      apelido: `${p.nome} · ${p.f.nome}`,
      firmware: "REV J",
      modelo_hardware: "SAM-001 REV J (ESP32 + NEO-6M + MPU6050 + DS18B20)",
      intervalo_reporte_s: 10,
      token_hash: await sha256(`demo:${deviceId}`),
      token_prefixo: "agr_demo",
      ativo: true,
      tem_gps: true,
      tem_mecanica: true,
      ultimo_contato: new Date().toISOString(),
    });

    // Ponto de partida dentro do imóvel e em área de trabalho: fora de APP,
    // Reserva Legal e mata. 1 em 10 pode cair numa dessas de propósito — é o
    // que faz o aviso de navegabilidade aparecer na lista durante a demo.
    const cx = caixa(p.contorno);
    const podeProtegida = rnd() < 0.1;
    const areaDeTrabalho = (qx: number, qz: number) =>
      dentroDeAlgum(qx, qz, p.contorno) &&
      (podeProtegida ||
        (!dentroDeAlgum(qx, qz, p.protegida) && !dentroDeAlgum(qx, qz, p.vegetacao)));
    let x = 0,
      z = 0;
    for (let tentativa = 0; tentativa < 4000; tentativa++) {
      x = entre(cx.xMin, cx.xMax);
      z = entre(cx.zMin, cx.zMax);
      if (areaDeTrabalho(x, z)) break;
    }
    const perfilRisco = rnd();
    const rumoBase = entre(0, 360);
    let pico = { total: 0, tmotor: 0, tilt: 0, vib: 0, amb: 0, mec: 0, em: "" };

    for (let k = 0; k < PACOTES; k++) {
      // caminha 30–90 m por pacote, sempre em área de trabalho do imóvel
      if (k > 0) {
        for (let t = 0; t < 30; t++) {
          const ang = ((rumoBase + entre(-35, 35)) * Math.PI) / 180;
          const passo = entre(30, 90);
          const nx = x + Math.sin(ang) * passo,
            nz = z + Math.cos(ang) * passo;
          if (areaDeTrabalho(nx, nz)) {
            x = nx;
            z = nz;
            break;
          }
        }
      }
      const fase = k / (PACOTES - 1);
      const sino = Math.sin(fase * Math.PI);
      const tmotor = Number(
        (82 + perfilRisco * 14 + sino * (6 + perfilRisco * 34) + entre(-1.5, 1.5)).toFixed(1),
      );
      const vib = Number((0.22 + perfilRisco * sino * 1.25 + entre(-0.05, 0.05)).toFixed(2));
      const tilt = Number((1.5 + perfilRisco * sino * 15 + entre(-1, 1)).toFixed(1));
      const vel = Number(entre(3.5, 11.5).toFixed(1));
      const mec = scoreMecanico(tmotor, tilt, vib);
      const amb = Number(entre(2, 8).toFixed(1));
      const total = combinar(amb, mec);
      const faixa = faixaDe(total);
      porFaixa[faixa] = (porFaixa[faixa] ?? 0) + 1;
      const em = new Date((agora - (PACOTES - 1 - k) * INTERVALO_S) * 1000).toISOString();
      const geo = localParaLatLon(x, z, p.centro.lat, p.centro.lon);
      telemetria.push({
        device_id: deviceId,
        equipamento_id: eq.id,
        recebido_em: em,
        medido_em: em,
        lat: Number(geo.lat.toFixed(6)),
        lon: Number(geo.lon.toFixed(6)),
        velocidade_kmh: vel,
        rumo: Math.round((rumoBase + 360) % 360),
        satelites: Math.round(entre(7, 12)),
        hdop: Number(entre(0.6, 1.4).toFixed(1)),
        fix_valido: true,
        posicao_fallback: false,
        pico_impacto_g: vib,
        rssi_wifi: Math.round(entre(-78, -48)),
        firmware: "REV J",
        perfil: "seed-sql",
        temperatura_motor_c: tmotor,
        temperatura_ambiente_c: Number(entre(24, 34).toFixed(1)),
        umidade_ar_pct: Math.round(entre(42, 78)),
        vibracao_g: vib,
        inclinacao_graus: tilt,
        rpm_motor: Math.round(1350 + vel * 95),
        carga_motor_pct: Math.round(40 + (tmotor - 82) * 1.6),
        nivel_combustivel_pct: Math.round(entre(18, 95)),
        ds18b20_ok: true,
        dht22_ok: true,
        mpu6050_ok: true,
        score: total,
        faixa,
        score_ambiental: amb,
        score_mecanico: mec,
        bruto: {
          origem: "seed-sql",
          perfil: "seed-sql",
          simulado: true,
          observacao: "carteira de demonstracao — nao e telemetria de campo",
        },
      });
      auditoria.push({
        em,
        ator: `dispositivo:${deviceId}`,
        perfil: "sistema",
        tipo: "ingestao",
        entidade: "eventos_telemetria",
        entidade_id: eq.id,
        resumo: `Telemetria de demonstração recebida de ${deviceId}: score ${total} (${faixa})`,
        insumos: { tmotor_c: tmotor, vibracao_g: vib, inclinacao_graus: tilt, velocidade_kmh: vel },
        saidas: { score: total, ambiental: amb, mecanico: mec },
        origem: "simulado",
        dados_sinteticos: true,
        chave: `seed-sql:${deviceId}:${agora - (PACOTES - 1 - k) * INTERVALO_S}`,
      });
      if (total > pico.total) pico = { total, tmotor, tilt, vib, amb, mec, em };
    }

    if (pico.total >= 60) {
      const titulo =
        pico.tmotor >= 108
          ? "Temperatura do motor"
          : Math.abs(pico.tilt) >= 14
            ? "Inclinação do chassi"
            : "Vibração do chassi";
      const rec =
        pico.tmotor >= 108
          ? "Reduzir carga e monitorar temperatura do motor."
          : Math.abs(pico.tilt) >= 14
            ? "Interromper a operação em declive e reposicionar a máquina."
            : "Inspecionar folgas mecânicas e balanceamento.";
      alertas.push({
        device_id: deviceId,
        equipamento_id: eq.id,
        fazenda_id: p.f.id,
        severidade: pico.total >= 80 ? "critico" : "alto",
        titulo,
        contexto: `Score ${pico.total} (ambiental ${pico.amb} · mecânico ${pico.mec}) · motor ${pico.tmotor} °C · inclinação ${pico.tilt}° · vibração ${pico.vib} g`,
        recomendacao: rec,
        estado: "novo",
        origem: "simulado",
        degradado: true,
        criado_em: pico.em,
        atualizado_em: pico.em,
      });
    }
  }

  await inserirEmLotes("dispositivos_campo", dispositivos);
  await inserirEmLotes("eventos_telemetria", telemetria);
  await inserirEmLotes("alertas_campo", alertas);
  await inserirEmLotes("auditoria", auditoria, "?on_conflict=chave");
  console.log(
    `${dispositivos.length} rastreadores · ${telemetria.length} pacotes · ${alertas.length} alertas · ${auditoria.length} registros de auditoria`,
  );
  console.log("faixas:", porFaixa);
}

await main();
