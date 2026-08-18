/**
 * Simulador de telemetria fiel ao pacote enviado pelo ESP32 (protocolo OsmAnd/Traccar).
 *
 * A plataforma web não executa firmware embarcado. Portanto este módulo emula o
 * comportamento do dispositivo descrito em firmware/config.h: ciclo de deep sleep,
 * timeout de fix, fallback de última posição válida por poucos ciclos, atributos
 * extras (IMU, satélites, RSSI, firmware) e flag de simulação.
 */
import { criarRandom, GEOFENCES, POLITICAS_PADRAO } from "./seed";
import { distanciaPoligono } from "./risco";
import type { CenarioId, Dispositivo, Equipamento, Fazenda, Telemetria } from "./tipos";

export interface EstadoSimulado {
  equipamentoId: string;
  cenario: CenarioId;
  lat: number;
  lon: number;
  rumo: number;
  ultimaPosicaoValida: [number, number];
  ciclosFallback: number;
  horasOperacao: number;
  offlineDesde?: string;
  pacotesPerdidos: number;
  atrasoMs: number;
}

export const CENARIOS: Array<{ id: CenarioId; nome: string; descricao: string }> = [
  {
    id: "operacao_normal",
    nome: "Operação normal",
    descricao: "Trabalho de campo em piso firme, longe de corpos d'água.",
  },
  {
    id: "aproximacao_agua",
    nome: "Aproximação de água",
    descricao: "Trajetória convergindo para a margem do corpo d'água mapeado.",
  },
  {
    id: "chuva_forte",
    nome: "Chuva intensa",
    descricao: "Precipitação elevada, solo saturado e visibilidade reduzida.",
  },
  {
    id: "operacao_critica",
    nome: "Operação crítica",
    descricao: "Margem encharcada + declive + velocidade acima da faixa segura.",
  },
  {
    id: "impacto_anomalo",
    nome: "Impacto anômalo",
    descricao: "Pico de aceleração acima de 4 g registrado pelo IMU.",
  },
  {
    id: "dispositivo_offline",
    nome: "Dispositivo offline",
    descricao: "Sem Wi-Fi: ciclos sem entrega ao Traccar.",
  },
  {
    id: "perda_gps",
    nome: "Perda de GPS",
    descricao: "Fix inválido, poucos satélites e HDOP alto.",
  },
  {
    id: "fallback_posicao",
    nome: "Fallback de posição",
    descricao: "Reutilizando última posição válida — sempre marcado como fallback.",
  },
  {
    id: "telemetria_atrasada",
    nome: "Telemetria atrasada",
    descricao: "Pacotes chegando com latência acima de um ciclo.",
  },
  {
    id: "transporte",
    nome: "Transporte em via",
    descricao: "Deslocamento entre talhões em velocidade de transporte.",
  },
];

export function criarEstadoInicial(
  equipamentos: Equipamento[],
  fazendas: Fazenda[],
  seed = 42,
): EstadoSimulado[] {
  const rnd = criarRandom(seed);
  return equipamentos.map((eq, i) => {
    const faz = fazendas.find((f) => f.id === eq.fazendaId)!;
    const lat = faz.lat + (rnd() - 0.5) * 0.02;
    const lon = faz.lon + (rnd() - 0.5) * 0.02;
    const cenario: CenarioId =
      i % 11 === 0
        ? "aproximacao_agua"
        : i % 11 === 3
          ? "chuva_forte"
          : i % 11 === 5
            ? "operacao_critica"
            : i % 11 === 7
              ? "dispositivo_offline"
              : i % 11 === 8
                ? "perda_gps"
                : i % 11 === 9
                  ? "transporte"
                  : "operacao_normal";
    return {
      equipamentoId: eq.id,
      cenario,
      lat,
      lon,
      rumo: rnd() * 360,
      ultimaPosicaoValida: [lat, lon],
      ciclosFallback: 0,
      horasOperacao: Number((rnd() * 8).toFixed(1)),
      pacotesPerdidos: 0,
      atrasoMs: 0,
    };
  });
}

/** Distância ao corpo d'água mais próximo da fazenda (m). */
export function distanciaAgua(lat: number, lon: number, fazendaId: string) {
  const relevantes = GEOFENCES.filter((g) => g.fazendaId === fazendaId && g.tipo !== "declive");
  if (!relevantes.length) return 999;
  return Math.min(...relevantes.map((g) => distanciaPoligono([lat, lon], g.pontos)));
}

export function declividade(lat: number, lon: number, fazendaId: string) {
  const decl = GEOFENCES.filter((g) => g.fazendaId === fazendaId && g.tipo === "declive");
  if (!decl.length) return 2 + ((Math.abs(Math.sin(lat * 1000 + lon * 700)) * 6) % 6);
  const d = Math.min(...decl.map((g) => distanciaPoligono([lat, lon], g.pontos)));
  return d === 0 ? 18 + Math.abs(Math.cos(lat * 900)) * 8 : Math.max(2, 16 - d / 60);
}

let contador = 0;

/** Avança um ciclo do dispositivo e devolve o pacote de telemetria. */
export function proximoCiclo(
  estado: EstadoSimulado,
  eq: Equipamento,
  disp: Dispositivo,
  faz: Fazenda,
  rnd: () => number,
): { estado: EstadoSimulado; telemetria: Telemetria | null } {
  const e = { ...estado };
  const c = e.cenario;
  const passo = c === "transporte" ? 0.0016 : c === "operacao_critica" ? 0.0007 : 0.0004;

  // Direção: cenários de água convergem para a geofence mais próxima.
  if (c === "aproximacao_agua" || c === "operacao_critica") {
    const alvo = GEOFENCES.filter((g) => g.fazendaId === faz.id && g.tipo !== "declive")[0];
    if (alvo) {
      const centro: [number, number] = [
        alvo.pontos.reduce((a, p) => a + p[0], 0) / alvo.pontos.length,
        alvo.pontos.reduce((a, p) => a + p[1], 0) / alvo.pontos.length,
      ];
      e.rumo = (Math.atan2(centro[1] - e.lon, centro[0] - e.lat) * 180) / Math.PI;
    }
  } else {
    e.rumo = (e.rumo + (rnd() - 0.5) * 50 + 360) % 360;
  }

  const dLat = Math.cos((e.rumo * Math.PI) / 180) * passo;
  const dLon = Math.sin((e.rumo * Math.PI) / 180) * passo;
  const novoLat = e.lat + dLat;
  const novoLon = e.lon + dLon;
  // Mantém dentro de um raio operacional da sede.
  const dentro = Math.abs(novoLat - faz.lat) < 0.035 && Math.abs(novoLon - faz.lon) < 0.035;
  if (dentro) {
    e.lat = novoLat;
    e.lon = novoLon;
  } else {
    e.rumo = (e.rumo + 150) % 360;
  }
  e.horasOperacao = Number(Math.min(14, e.horasOperacao + 0.09).toFixed(2));

  // Dispositivo offline: nenhum pacote entregue ao Traccar neste ciclo.
  if (c === "dispositivo_offline") {
    e.pacotesPerdidos += 1;
    if (!e.offlineDesde) e.offlineDesde = new Date().toISOString();
    return { estado: e, telemetria: null };
  }
  delete e.offlineDesde;

  const perdaGps = c === "perda_gps";
  const fallback = c === "fallback_posicao" || perdaGps;
  const fixValido = !perdaGps && !(c === "fallback_posicao" && e.ciclosFallback < 3);

  let lat = e.lat;
  let lon = e.lon;
  if (fallback) {
    e.ciclosFallback = Math.min(POLITICAS_PADRAO.minutosOffline, e.ciclosFallback + 1);
    lat = e.ultimaPosicaoValida[0];
    lon = e.ultimaPosicaoValida[1];
  } else {
    e.ciclosFallback = 0;
    e.ultimaPosicaoValida = [lat, lon];
  }

  const velocidade =
    c === "transporte"
      ? 18 + rnd() * 12
      : c === "operacao_critica"
        ? 11 + rnd() * 6
        : c === "chuva_forte"
          ? 3 + rnd() * 4
          : 4 + rnd() * 5;

  const impacto =
    c === "impacto_anomalo"
      ? 4.2 + rnd() * 2.5
      : c === "operacao_critica"
        ? 2.2 + rnd() * 1.8
        : 0.9 + rnd() * 0.8;

  contador += 1;
  const tel: Telemetria = {
    id: `tel-${Date.now()}-${contador}`,
    deviceId: disp.deviceId,
    timestamp: new Date(Date.now() - (c === "telemetria_atrasada" ? 380000 : 0)).toISOString(),
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    velocidadeKmh: Number(velocidade.toFixed(1)),
    rumo: Number(e.rumo.toFixed(0)),
    altitudeM: Math.round(520 + rnd() * 60),
    satelites: perdaGps ? Math.floor(rnd() * 3) : 7 + Math.floor(rnd() * 6),
    hdop: perdaGps ? Number((4 + rnd() * 3).toFixed(1)) : Number((0.8 + rnd()).toFixed(1)),
    fixValido,
    posicaoFallback: fallback,
    ciclosFallback: e.ciclosFallback,
    picoImpactoG: Number(impacto.toFixed(2)),
    imuAccelG: [
      Number((rnd() * 0.4 - 0.2).toFixed(2)),
      Number((rnd() * 0.4 - 0.2).toFixed(2)),
      Number((1 + rnd() * 0.2).toFixed(2)),
    ],
    imuGyroDps: [
      Number((rnd() * 20 - 10).toFixed(1)),
      Number((rnd() * 20 - 10).toFixed(1)),
      Number((rnd() * 30 - 15).toFixed(1)),
    ],
    rssiWifi: Math.round(-45 - rnd() * 40),
    tensaoAlimentacaoV: Number((12.1 + rnd() * 1.6).toFixed(2)),
    firmware: disp.firmware,
    origem: "simulado",
    simulado: true,
  };
  e.atrasoMs = c === "telemetria_atrasada" ? 380000 : 0;
  return { estado: e, telemetria: tel };
}

/**
 * Serializa a telemetria exatamente como o firmware envia ao Traccar (porta 5055,
 * protocolo OsmAnd). Usado na Central de Simulação e no replay para hardware real.
 */
export function pacoteOsmAnd(t: Telemetria) {
  const p = new URLSearchParams({
    id: t.deviceId,
    lat: String(t.lat),
    lon: String(t.lon),
    timestamp: String(Math.floor(new Date(t.timestamp).getTime() / 1000)),
    speed: String((t.velocidadeKmh / 1.852).toFixed(2)),
    bearing: String(t.rumo),
    altitude: String(t.altitudeM),
    accuracy: String(t.hdop * 5),
    sat: String(t.satelites),
    hdop: String(t.hdop),
    impacto: String(t.picoImpactoG),
    accel: t.imuAccelG.join(","),
    gyro: t.imuGyroDps.join(","),
    rssi: String(t.rssiWifi),
    vbat: String(t.tensaoAlimentacaoV),
    fw: t.firmware,
    fix: t.fixValido ? "1" : "0",
    fallback: t.posicaoFallback ? "1" : "0",
    sim: t.simulado ? "1" : "0",
  });
  return `POST /?${p.toString()} HTTP/1.1  ->  TRACCAR_HOST:5055`;
}
