import type {
  Cliente,
  Dispositivo,
  Equipamento,
  Fazenda,
  Geofence,
  Politicas,
  Usuario,
} from "./tipos";

/** PRNG determinístico (mulberry32) — garante seed reproduzível na demo. */
export function criarRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const VERSAO_MODELO = "risco-agro-mvp-0.4.0-ambiental-mecanico-sintetico";
export const VERSAO_LOGICA_IA = "ia-operacional-0.2.0";

export const POLITICAS_PADRAO: Politicas = {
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

export const CLIENTES: Cliente[] = [
  {
    id: "cli-1",
    nome: "Agropecuária Vale Verde",
    apolice: "SOM-2026-114820",
    segmento: "Cana-de-açúcar",
  },
  { id: "cli-2", nome: "Grupo Santa Marta", apolice: "SOM-2026-119043", segmento: "Grãos" },
  {
    id: "cli-3",
    nome: "Fazendas Rio Claro S/A",
    apolice: "SOM-2026-120775",
    segmento: "Cana e citros",
  },
];

export const FAZENDAS: Fazenda[] = [
  {
    id: "faz-1",
    clienteId: "cli-1",
    nome: "Unidade Boa Vista",
    municipio: "Ribeirão Preto",
    uf: "SP",
    lat: -21.1767,
    lon: -47.8208,
    areaHa: 1840,
  },
  {
    id: "faz-2",
    clienteId: "cli-1",
    nome: "Unidade Córrego Fundo",
    municipio: "Sertãozinho",
    uf: "SP",
    lat: -21.1381,
    lon: -47.9903,
    areaHa: 1215,
  },
  {
    id: "faz-3",
    clienteId: "cli-2",
    nome: "Santa Marta Sede",
    municipio: "Jaboticabal",
    uf: "SP",
    lat: -21.2551,
    lon: -48.3225,
    areaHa: 2430,
  },
  {
    id: "faz-4",
    clienteId: "cli-3",
    nome: "Rio Claro Norte",
    municipio: "Pradópolis",
    uf: "SP",
    lat: -21.3594,
    lon: -48.0672,
    areaHa: 3110,
  },
];

/** Corpos d'água e áreas críticas (eixo do MVP: proximidade de água / terreno crítico). */
export const GEOFENCES: Geofence[] = [
  {
    id: "geo-1",
    fazendaId: "faz-1",
    nome: "Córrego Boa Vista",
    tipo: "corpo_agua",
    pontos: [
      [-21.1735, -47.8265],
      [-21.1748, -47.821],
      [-21.1782, -47.8168],
      [-21.1805, -47.8175],
      [-21.177, -47.8235],
      [-21.1752, -47.8282],
    ],
  },
  {
    id: "geo-2",
    fazendaId: "faz-1",
    nome: "Várzea alagável leste",
    tipo: "area_alagavel",
    pontos: [
      [-21.17, -47.812],
      [-21.169, -47.806],
      [-21.1735, -47.804],
      [-21.1755, -47.8095],
    ],
  },
  {
    id: "geo-3",
    fazendaId: "faz-2",
    nome: "Represa Córrego Fundo",
    tipo: "corpo_agua",
    pontos: [
      [-21.135, -47.995],
      [-21.133, -47.988],
      [-21.1385, -47.9845],
      [-21.1418, -47.9905],
      [-21.1388, -47.996],
    ],
  },
  {
    id: "geo-4",
    fazendaId: "faz-3",
    nome: "Ribeirão Santa Marta",
    tipo: "corpo_agua",
    pontos: [
      [-21.25, -48.329],
      [-21.2545, -48.324],
      [-21.26, -48.3185],
      [-21.2618, -48.3212],
      [-21.2552, -48.3268],
    ],
  },
  {
    id: "geo-5",
    fazendaId: "faz-3",
    nome: "Talhão de declive acentuado",
    tipo: "declive",
    pontos: [
      [-21.26, -48.332],
      [-21.257, -48.3355],
      [-21.262, -48.34],
      [-21.2655, -48.335],
    ],
  },
  {
    id: "geo-6",
    fazendaId: "faz-4",
    nome: "Lagoa Rio Claro",
    tipo: "corpo_agua",
    pontos: [
      [-21.356, -48.072],
      [-21.354, -48.0655],
      [-21.3596, -48.062],
      [-21.363, -48.0685],
      [-21.36, -48.074],
    ],
  },
];

const TIPOS: Array<Equipamento["tipo"]> = [
  "trator",
  "trator",
  "trator",
  "colheitadeira",
  "pulverizador",
  "carreta",
];
const MODELOS: Record<Equipamento["tipo"], string[]> = {
  trator: ["Massey Ferguson 275", "Valtra BM100", "John Deere 5078E", "New Holland TL75"],
  colheitadeira: ["Case IH A4000", "John Deere CH570"],
  pulverizador: ["Jacto Uniport 2030", "Montana Parruda 2800"],
  carreta: ["Reboque graneleiro 10t", "Carreta canavieira 12t"],
};
const CONDUTORES = [
  "José Nogueira",
  "Marcos Antunes",
  "Cleide Ramos",
  "Vanderlei Souza",
  "Rafael Prado",
  "Adilson Barros",
  "Cícero Lima",
  "Fernanda Duarte",
  "Pedro Onofre",
  "Sebastião Melo",
  "Ricardo Falcão",
  "Ana Célia Torres",
  "Wilson Mendes",
  "Jorge Bastos",
];

function construirFrota() {
  const rnd = criarRandom(20260804);
  const equipamentos: Equipamento[] = [];
  const dispositivos: Dispositivo[] = [];
  let n = 0;
  for (const fazenda of FAZENDAS) {
    const qtd = fazenda.id === "faz-4" ? 8 : fazenda.id === "faz-3" ? 7 : 6;
    for (let i = 0; i < qtd; i++) {
      n++;
      const tipo = TIPOS[Math.floor(rnd() * TIPOS.length)]!;
      const seq = String(n).padStart(4, "0");
      const deviceId = `TRATOR-${seq}`;
      dispositivos.push({
        id: `dev-${seq}`,
        deviceId,
        firmware: rnd() > 0.82 ? "0.0.9-beta" : "0.1.0-mvp",
        modeloHardware: "ESP32-WROOM-32E + MAX-M10S + LSM6DSO32",
        provisionadoEm: "2026-07-1" + ((n % 9) + 1) + "T09:00:00.000Z",
        intervaloReporteS: 300,
        simulado: true,
      });
      equipamentos.push({
        id: `eq-${seq}`,
        nome: `${tipo === "trator" ? "Trator" : tipo === "colheitadeira" ? "Colheitadeira" : tipo === "pulverizador" ? "Pulverizador" : "Carreta"} ${seq}`,
        tipo,
        modelo: MODELOS[tipo][Math.floor(rnd() * MODELOS[tipo].length)]!,
        ano: 1998 + Math.floor(rnd() * 20),
        fazendaId: fazenda.id,
        dispositivoId: `dev-${seq}`,
        condutor: CONDUTORES[Math.floor(rnd() * CONDUTORES.length)]!,
        valorSeguradoBRL: Math.round((120000 + rnd() * 380000) / 1000) * 1000,
      });
    }
  }
  return { equipamentos, dispositivos };
}

export const { equipamentos: EQUIPAMENTOS, dispositivos: DISPOSITIVOS } = construirFrota();

export const USUARIOS: Usuario[] = [
  {
    id: "u-1",
    nome: "Marina Alencar",
    email: "marina@valeverde.com.br",
    perfil: "gestor",
    clienteId: "cli-1",
    fazendasPermitidas: ["faz-1", "faz-2"],
    ativo: true,
  },
  {
    id: "u-2",
    nome: "José Nogueira",
    email: "jose@valeverde.com.br",
    perfil: "condutor",
    clienteId: "cli-1",
    fazendasPermitidas: ["faz-1"],
    ativo: true,
  },
  {
    id: "u-3",
    nome: "Henrique Sampaio",
    email: "henrique.sampaio@sompo.com.br",
    perfil: "analista",
    fazendasPermitidas: ["faz-1", "faz-2", "faz-3", "faz-4"],
    ativo: true,
  },
  {
    id: "u-4",
    nome: "Tiago Ferraz",
    email: "tiago.campo@sompo.com.br",
    perfil: "tecnico",
    fazendasPermitidas: ["faz-1", "faz-2", "faz-3", "faz-4"],
    ativo: true,
  },
  {
    id: "u-5",
    nome: "Administração da plataforma",
    email: "admin@plataforma.local",
    perfil: "admin",
    fazendasPermitidas: ["faz-1", "faz-2", "faz-3", "faz-4"],
    ativo: true,
  },
  {
    id: "u-6",
    nome: "Cleide Ramos",
    email: "cleide@santamarta.com.br",
    perfil: "condutor",
    clienteId: "cli-2",
    fazendasPermitidas: ["faz-3"],
    ativo: true,
  },
];

export const CREDENCIAL_DEMO = "demo1234";
