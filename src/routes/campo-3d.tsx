import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CloudRain,
  Database,
  KeyRound,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sun,
  SunDim,
  Tractor,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { useCatalogo } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Campo } from "@/componentes/comuns";
import { PainelESP32 } from "@/componentes/simulador/painel-esp32";
import { CarUpload } from "@/componentes/simulador/car-upload";
import { Minimapa } from "@/componentes/simulador/minimapa";
import { HUD } from "@/componentes/simulador/hud";
import {
  PERFIL_SIMULADOR,
  SENSORES_INICIAIS,
  avancarSensores,
  diagnosticar,
  extrasContratoPlano,
  localParaLatLon,
  montarPacoteRevJ,
  type Clima,
  type EstadoSensores,
  type FalhaInjetada,
} from "@/dominio/campo3d/sensores";
import { criarEstadoVeiculo, type EstadoVeiculo } from "@/dominio/campo3d/veiculo";
import {
  ajustarCampoAArea,
  aoTrocarGrade,
  definirAguaReal,
  definirGradeReal,
  gradeAtual,
  ladoDaArea,
  temAguaConhecida,
  voltarAoProcedural,
  definirExageroRelevo,
  exageroRelevo,
  definirFotoVisivel,
  fotoVisivel,
  temTexturaSatelite,
  texturaSateliteMesmoOculta,
  coberturaCampo,
  definirCobertura,
  recorteCarAtual,
  definirTexturaSatelite,
} from "@/dominio/campo3d/terreno";
import {
  obterGradeTerreno,
  removerGradeTerreno,
  salvarGradeTerreno,
} from "@/dominio/campo3d/terreno.functions";
import { CATALOGO_MAQUINAS, type ModoCamera } from "@/simulador/simulador";

// O three.js não roda no SSR e é pesado: carrega só no cliente, sob demanda.
const TelaSimulador = lazy(() =>
  import("@/componentes/simulador/tela").then((m) => ({ default: m.TelaSimulador })),
);

export const Route = createFileRoute("/campo-3d")({
  head: () => ({
    meta: [
      { title: "Campo 3D · Simulador da SAM-001" },
      {
        name: "description",
        content:
          "Simulador de máquinas agrícolas com física de veículo real — suspensão por roda, atrito lido do terreno e transmissão — que exercita a SAM-001 de ponta a ponta e envia telemetria pelo pipeline da plataforma.",
      },
      { property: "og:title", content: "Campo 3D · Simulador da SAM-001" },
      {
        property: "og:description",
        content: "Simulação 3D dirigível que gera telemetria real no pipeline da plataforma.",
      },
    ],
  }),
  component: Campo3D,
});

const CHAVE_CREDENCIAL = "sompo.campo3d.dispositivo.v1";

const FALHAS: Array<{ id: FalhaInjetada; rotulo: string; descricao: string }> = [
  { id: "nenhuma", rotulo: "Sem falha", descricao: "Todos os sensores respondendo." },
  {
    id: "superaquecimento",
    rotulo: "Superaquecimento",
    descricao: "Arrefecimento comprometido: o motor passa de 120 °C.",
  },
  {
    id: "vazamento_hidraulico",
    rotulo: "Vazamento hidráulico",
    descricao: "Pressão despenca para menos de 1 bar.",
  },
  {
    id: "sensor_ds18b20",
    rotulo: "DS18B20 mudo",
    descricao: "Sem temperatura do motor — avaliação degradada.",
  },
  { id: "sensor_dht22", rotulo: "DHT22 mudo", descricao: "Sem condição ambiente." },
  { id: "sensor_mpu6050", rotulo: "MPU6050 mudo", descricao: "Sem inclinação nem vibração." },
  {
    id: "perda_wifi",
    rotulo: "Perda de Wi-Fi",
    descricao: "A placa mede e alerta, mas nada chega ao servidor.",
  },
];

const CAMERAS: Array<{ id: ModoCamera; rotulo: string }> = [
  { id: "perseguicao", rotulo: "Perseguição" },
  { id: "cabine", rotulo: "Cabine" },
  { id: "orbital", rotulo: "Orbital" },
  { id: "cinematica", rotulo: "Cinemática" },
];

const ROTEIRO = [
  {
    titulo: "Encosta a leste",
    texto:
      "Suba o morro à direita: a inclinação passa de 30° e, se curvar rápido, uma roda perde o contato — o começo real de um tombamento.",
  },
  {
    titulo: "Margem do lago",
    texto:
      "Aproxime-se da água a noroeste. Na várzea o atrito cai a menos de 20%: acelerar faz patinar e afundar, não andar.",
  },
  {
    titulo: "Trecho pedregoso",
    texto: "Atravesse a mancha cinza a sudoeste em velocidade: a vibração passa de 0,80 g.",
  },
  {
    titulo: "Máquina alta",
    texto:
      "Troque para o pulverizador e refaça a encosta: com o centro de gravidade a 1,95 m ele tomba antes do trator.",
  },
  {
    titulo: "Falhas injetadas",
    texto: "Derrube um sensor e veja a avaliação sair degradada em vez de otimista.",
  },
];

/** Uma linha do monitor serial, no formato que o firmware REV J imprime. */
function linhaSerial(s: EstadoSensores, enviado: boolean): string {
  const carimbo = new Date().toLocaleTimeString("pt-BR", { hour12: false });
  return (
    `[${carimbo}] T=${s.temperaturaMotorC.toFixed(1)}C ` +
    `AR=${s.temperaturaArC.toFixed(1)}C/${s.umidadePct.toFixed(0)}% ` +
    `TILT=${s.inclinacaoGraus.toFixed(1)}deg VIB=${s.vibracaoG.toFixed(2)}g ` +
    `P=${s.pressaoEntradaV.toFixed(2)}V RPM=${s.rpm.toFixed(0)} ` +
    (enviado ? "-> POST /api/public/telemetria" : "-> buffer")
  );
}

function Campo3D() {
  const catalogo = useCatalogo();

  /* ---------------- estado da cena ---------------- */
  const [maquina, setMaquina] = useState<string>("trator");
  const [modoCamera, setModoCamera] = useState<ModoCamera>("perseguicao");
  const [falha, setFalha] = useState<FalhaInjetada>("nenhuma");
  const [chuva, setChuva] = useState(0);
  const [horaDoDia, setHoraDoDia] = useState(14);
  const [brilho, setBrilho] = useState(1);
  const [implemento, setImplemento] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [reiniciarEm, setReiniciarEm] = useState(0);

  /* ---------------- gêmeo digital do terreno ---------------- */
  const [fazendaGemeo, setFazendaGemeo] = useState("");
  /** Muda a cada troca de grade — é o que faz a tela reler `gradeAtual()`. */
  const [versaoGrade, setVersaoGrade] = useState(0);
  const [mdeOcupado, setMdeOcupado] = useState(false);
  const [mdeErro, setMdeErro] = useState<string | null>(null);
  const [mdeAviso, setMdeAviso] = useState<string | null>(null);
  const [mdeInfo, setMdeInfo] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const [iaOcupado, setIaOcupado] = useState(false);
  const [iaInfo, setIaInfo] = useState<string | null>(null);
  const [iaErro, setIaErro] = useState<string | null>(null);

  const ortoRef = useRef<HTMLInputElement>(null);

  /**
   * Ortofoto do drone: centímetros de chão dentro do imóvel, satélite de
   * contexto fora. Exige o contorno do CAR carregado — é ele que diz ONDE a
   * imagem se encaixa (norte para cima, cobrindo o imóvel, como o WebODM e
   * o Pix4D exportam).
   */
  const aoEscolherOrtofoto = async (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    setIaErro(null);
    setIaInfo(null);
    try {
      const recorte = recorteCarAtual();
      if (!recorte) {
        setIaErro("Suba primeiro o ZIP do CAR: é o contorno dele que posiciona a ortofoto.");
        return;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const registro of recorte.contorno)
        for (const anel of registro)
          for (const [x, z] of anel) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (z < minZ) minZ = z;
            if (z > maxZ) maxZ = z;
          }
      const { aplicarOrtofoto } = await import("@/dominio/campo3d/satelite");
      const { montarCobertura } = await import("@/dominio/campo3d/cobertura");
      const foto = await aplicarOrtofoto({
        arquivo,
        base: texturaSateliteMesmoOculta(),
        ladoM: gradeAtual().lado,
        retangulo: { minX, maxX, minZ, maxZ },
      });
      definirCobertura(montarCobertura(foto, "ortofoto"), false);
      definirTexturaSatelite(foto);
      setReiniciarEm(Date.now());
      setIaInfo(
        `Ortofoto aplicada: ${(foto.resolucaoM * 100).toFixed(0)} cm/px dentro do imóvel — ` +
          "árvores e construções reclassificadas pela imagem nova.",
      );
    } catch (e) {
      setIaErro(e instanceof Error ? e.message : "Não foi possível aplicar a ortofoto.");
    }
  };

  /** Claude olha a imagem de satélite e acrescenta o que a cor não pegou. */
  const refinarComIA = async () => {
    const foto = texturaSateliteMesmoOculta();
    if (!foto) return;
    setIaOcupado(true);
    setIaErro(null);
    setIaInfo(null);
    try {
      const { refinarCoberturaIA } = await import("@/dominio/campo3d/cobertura-ia.functions");
      const r = await refinarCoberturaIA({
        data: { imagemDataUrl: foto.dataUrl, ladoM: foto.ladoM },
      });
      if (r.degradado) {
        setIaErro(r.detalhe ?? "O refino por IA não respondeu.");
        return;
      }
      const { montarCobertura, aplicarDeteccoesIA } = await import("@/dominio/campo3d/cobertura");
      const base = coberturaCampo() ?? montarCobertura(foto, "satélite");
      if (!base) {
        setIaErro("A imagem não trouxe a amostra de classificação — refaça o upload.");
        return;
      }
      const nova = aplicarDeteccoesIA(base, r.deteccoes, `satélite + ${r.modelo}`);
      definirCobertura(nova);
      setReiniciarEm(Date.now());
      const c = r.deteccoes.filter((d) => d.classe === "construcao").length;
      const m = r.deteccoes.filter((d) => d.classe === "arvores").length;
      const a = r.deteccoes.filter((d) => d.classe === "agua").length;
      setIaInfo(
        `${r.modelo}: ${r.deteccoes.length} detecção(ões) — ${c} construção(ões), ` +
          `${m} mancha(s) de mata, ${a} de água. Cena: ${nova.construcoes.length} construções, ` +
          `${nova.arvores.length} árvores.`,
      );
    } catch (e) {
      setIaErro(e instanceof Error ? e.message : "Falha no refino por IA.");
    } finally {
      setIaOcupado(false);
    }
  };

  const [veiculo, setVeiculo] = useState<EstadoVeiculo>(() => criarEstadoVeiculo());
  const [sensores, setSensores] = useState<EstadoSensores>(SENSORES_INICIAIS);
  const [diagnostico, setDiagnostico] = useState<ReturnType<typeof diagnosticar> | null>(null);

  /* ---------------- ingestão no banco ---------------- */
  const [deviceId, setDeviceId] = useState("");
  const [token, setToken] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [intervaloS, setIntervaloS] = useState(10);
  const [ultimaResposta, setUltimaResposta] = useState<Record<string, unknown> | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [pacotes, setPacotes] = useState(0);
  const [transmitindo, setTransmitindo] = useState(false);
  const [linhasSerial, setLinhasSerial] = useState<string[]>([]);

  const amostraRef = useRef<{ veiculo: EstadoVeiculo; sensores: EstadoSensores } | null>(null);
  const sensoresRef = useRef<EstadoSensores>(SENSORES_INICIAIS);
  const climaRef = useRef<Clima>({ chuva: 0, temperaturaAmbienteC: 31 });
  const falhaRef = useRef<FalhaInjetada>("nenhuma");
  const ultimoQuadro = useRef(0);
  const inicio = useRef(Date.now());

  const clima: Clima = useMemo(
    () => ({
      chuva,
      temperaturaAmbienteC: 31 - chuva * 3 - (horaDoDia < 7 || horaDoDia > 19 ? 6 : 0),
    }),
    [chuva, horaDoDia],
  );
  climaRef.current = clima;
  falhaRef.current = falha;

  const especificacao = useMemo(
    () => CATALOGO_MAQUINAS.find((m) => m.id === maquina) ?? CATALOGO_MAQUINAS[0],
    [maquina],
  );

  /**
   * Fazenda que o campo 3D representa.
   *
   * Por padrão é a do dispositivo informado; o operador pode escolher outra no
   * painel do gêmeo. É UMA só para as duas coisas de propósito: o relevo que
   * se dirige e a sede que ancora a telemetria em lat/lon precisam ser da
   * mesma unidade, senão a máquina andaria num morro de uma fazenda e
   * apareceria no mapa em cima de outra.
   */
  const fazendaAlvo = useMemo(() => {
    const escolhida = catalogo.FAZENDAS.find((f) => f.id === fazendaGemeo);
    if (escolhida) return escolhida;
    const disp = catalogo.DISPOSITIVOS.find((d) => d.deviceId === deviceId.trim());
    return catalogo.FAZENDAS.find((f) => f.id === disp?.fazendaId) ?? catalogo.FAZENDAS[0] ?? null;
  }, [catalogo.DISPOSITIVOS, catalogo.FAZENDAS, deviceId, fazendaGemeo]);

  /** Sede da fazenda alvo — ancora a posição local em lat/lon reais. */
  const sede = useMemo(
    () =>
      fazendaAlvo ? { lat: fazendaAlvo.lat, lon: fazendaAlvo.lon, nome: fazendaAlvo.nome } : null,
    [fazendaAlvo],
  );

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(CHAVE_CREDENCIAL);
      if (bruto) {
        const j = JSON.parse(bruto) as { deviceId?: string; token?: string };
        setDeviceId(j.deviceId ?? "");
        setToken(j.token ?? "");
      }
    } catch {
      /* credencial corrompida: o operador digita de novo */
    }
  }, []);

  /**
   * Cada amostra do motor avança a física dos sensores.
   *
   * O estado que chega é o objeto VIVO do simulador: ele é lido e copiado aqui,
   * nunca guardado por referência — senão o React estaria renderizando um
   * objeto que muda debaixo dele.
   */
  const aoAmostrar = useCallback((estado: EstadoVeiculo) => {
    const agora = performance.now();
    const dt = ultimoQuadro.current === 0 ? 1 / 12 : (agora - ultimoQuadro.current) / 1000;
    ultimoQuadro.current = agora;

    const novos = avancarSensores(
      sensoresRef.current,
      estado,
      climaRef.current,
      falhaRef.current,
      Math.min(0.5, dt),
    );
    sensoresRef.current = novos;

    const copia: EstadoVeiculo = { ...estado, rodas: estado.rodas.map((r) => ({ ...r })) };
    amostraRef.current = { veiculo: copia, sensores: novos };

    setVeiculo(copia);
    setSensores(novos);
    setDiagnostico(diagnosticar(novos, copia, falhaRef.current));
  }, []);

  /* ---------------- envio ao banco ---------------- */
  useEffect(() => {
    if (!enviando || !deviceId.trim() || !token.trim()) return;
    let vivo = true;

    const enviar = async () => {
      const a = amostraRef.current;
      if (!a || !vivo) return;
      // Perda de Wi-Fi é uma falha simulada de verdade: nada sai da placa.
      if (falha === "perda_wifi") {
        setErroEnvio(
          "Wi-Fi derrubado pela falha injetada — nenhum pacote sai da placa, como em campo.",
        );
        setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, false)]);
        return;
      }
      setTransmitindo(true);
      try {
        const pacote = montarPacoteRevJ(
          deviceId.trim(),
          a.sensores,
          a.veiculo,
          falha,
          Date.now() - inicio.current,
          -58,
        );
        // Posição e CAN vão pelo contrato plano da querystring: o JSON aninhado
        // continua idêntico ao que o firmware REV J monta, sem invenção.
        const local = sede ? localParaLatLon(a.veiculo.x, a.veiculo.z, sede.lat, sede.lon) : null;
        const extras = local
          ? extrasContratoPlano(a.sensores, a.veiculo, local.lat, local.lon)
          : {};
        const qs = new URLSearchParams({
          id: deviceId.trim(),
          token: token.trim(),
          ...extras,
        });
        const r = await fetch(`/api/public/telemetria?${qs.toString()}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pacote),
        });
        const corpo = (await r.json()) as Record<string, unknown>;
        if (!vivo) return;
        setUltimaResposta(corpo);
        setLinhasSerial((l) => [...l.slice(-24), linhaSerial(a.sensores, true)]);
        if (r.ok && corpo["ok"]) {
          setPacotes((n) => n + 1);
          setErroEnvio(null);
        } else {
          setErroEnvio(String(corpo["erro"] ?? `HTTP ${r.status}`));
        }
      } catch (e) {
        if (vivo) setErroEnvio(e instanceof Error ? e.message : "Falha de rede ao enviar.");
      } finally {
        if (vivo) setTimeout(() => setTransmitindo(false), 900);
      }
    };

    void enviar();
    const t = setInterval(() => void enviar(), Math.max(3, intervaloS) * 1000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [enviando, deviceId, token, intervaloS, falha, sede]);

  const salvarCredencial = () => {
    localStorage.setItem(
      CHAVE_CREDENCIAL,
      JSON.stringify({ deviceId: deviceId.trim(), token: token.trim() }),
    );
  };

  /* ---------------- gêmeo digital: grade de elevação ---------------- */

  // Toda troca de grade (upload, carga do banco, volta ao procedural) redesenha
  // este painel. Quem reconstrói a CENA 3D é a integração, assinando o mesmo
  // `aoTrocarGrade` — aqui só a tela é atualizada.
  useEffect(() => aoTrocarGrade(() => setVersaoGrade((v) => v + 1)), []);

  const fazendaId = fazendaAlvo?.id ?? "";
  const fazendaAreaHa = fazendaAlvo?.areaHa ?? 0;
  const fazendaNome = fazendaAlvo?.nome ?? "";

  /**
   * Ao trocar de fazenda: o campo passa a ter o TAMANHO real dela e, se
   * houver relevo salvo, ele volta a valer sem o operador subir nada de novo.
   */
  useEffect(() => {
    if (!fazendaId) return;
    let vivo = true;
    ajustarCampoAArea(fazendaAreaHa);
    setMdeErro(null);
    void (async () => {
      let r: Awaited<ReturnType<typeof obterGradeTerreno>>;
      try {
        r = await obterGradeTerreno({ data: { fazendaId } });
      } catch (e) {
        // Sem sessão do Supabase (acesso local) a consulta nem sai. Isso não
        // pode derrubar a tela: o campo procedural continua valendo.
        if (vivo) {
          setMdeAviso(
            e instanceof Error
              ? `Não foi possível consultar o relevo salvo: ${e.message}`
              : "Não foi possível consultar o relevo salvo.",
          );
        }
        return;
      }
      if (!vivo) return;
      if (r.degradado) {
        setMdeAviso(r.detalhe ?? "Não foi possível consultar o relevo salvo desta fazenda.");
        return;
      }
      setMdeAviso(null);
      if (!r.grade) return;
      try {
        const { base64ParaAlturas } = await import("@/dominio/campo3d/mde");
        if (!vivo) return;
        definirGradeReal({
          fonte: "mde",
          lado: r.grade.ladoM,
          res: r.grade.res,
          alturas: base64ParaAlturas(r.grade.alturasB64),
          rotulo: r.grade.rotulo,
        });
        setMdeInfo(`Relevo real recuperado do banco (${r.grade.arquivoNome || "sem arquivo"}).`);
        setReiniciarEm(Date.now());
        // O recorte legal volta do ZIP arquivado com a fazenda: o documento
        // de origem re-parseado no navegador — nada novo para persistir.
        void (async () => {
          try {
            const { baixarCarZip } = await import("@/dominio/catalogo.functions");
            const z = await baixarCarZip({ data: { fazendaId } });
            if (!vivo || !z.b64) return;
            const { lerCar, poligonosEmMetros } = await import("@/dominio/campo3d/car");
            const bytes = Uint8Array.from(atob(z.b64), (c) => c.charCodeAt(0));
            const { imovel } = await lerCar(bytes);
            const { definirRecorteCar } = await import("@/dominio/campo3d/terreno");
            if (!vivo) return;
            definirRecorteCar({ codigo: imovel.codigo, ...poligonosEmMetros(imovel) });
          } catch (e) {
            console.warn("Recorte do CAR indisponível:", e);
          }
        })();
        // A imagem de satélite não é persistida (pesada); volta por busca ao
        // vivo, ancorada na sede — acabamento, nunca condição para o relevo.
        void (async () => {
          try {
            const { montarTexturaSatelite } = await import("@/dominio/campo3d/satelite");
            const { definirTexturaSatelite } = await import("@/dominio/campo3d/terreno");
            const alvo = fazendaAlvo;
            if (!vivo || !alvo || !r.grade) return;
            const foto = await montarTexturaSatelite({
              lat: alvo.lat,
              lon: alvo.lon,
              ladoM: r.grade.ladoM,
            });
            if (!vivo) return;
            const { montarCobertura } = await import("@/dominio/campo3d/cobertura");
            const { definirCobertura } = await import("@/dominio/campo3d/terreno");
            definirCobertura(montarCobertura(foto, "satélite"), false);
            const recorteAgora = recorteCarAtual();
            if (recorteAgora) {
              const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
              definirTexturaSatelite(await pintarCamadasNaTextura(foto, recorteAgora));
            } else {
              definirTexturaSatelite(foto);
            }
          } catch (e) {
            console.warn("Imagem de satélite indisponível:", e);
          }
        })();
      } catch (e) {
        if (vivo) setMdeAviso(e instanceof Error ? e.message : "Relevo salvo ilegível.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [fazendaId, fazendaAreaHa]);

  /**
   * Corpos d'água do modo MDE: vêm das geofences REAIS da fazenda (Overpass,
   * tela /fazendas), nunca de um lago inventado. Sem geofence o campo declara
   * que não conhece água, em vez de fingir terreno seco.
   */
  useEffect(() => {
    if (!fazendaId) {
      definirAguaReal([]);
      return;
    }
    const poligonos = catalogo.GEOFENCES.filter(
      (g) => g.fazendaId === fazendaId && (g.tipo === "corpo_agua" || g.tipo === "area_alagavel"),
    );
    if (!poligonos.length) {
      definirAguaReal([]);
      return;
    }
    let vivo = true;
    void (async () => {
      const { latLonParaLocal } = await import("@/dominio/campo3d/sensores");
      if (!vivo || !fazendaAlvo) return;
      definirAguaReal(
        poligonos.map((g) =>
          g.pontos.map(([lat, lon]) => {
            const p = latLonParaLocal(lat, lon, fazendaAlvo.lat, fazendaAlvo.lon);
            return [p.x, p.z] as [number, number];
          }),
        ),
      );
    })();
    return () => {
      vivo = false;
    };
  }, [fazendaId, fazendaAlvo, catalogo.GEOFENCES]);

  /** Sobe um MDE e troca a grade na hora — sem reload e sem deploy. */
  const aoEscolherArquivo = async (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    // Zera o input para que subir o MESMO arquivo de novo continue disparando.
    evento.target.value = "";
    if (!arquivo) return;

    setMdeOcupado(true);
    setMdeErro(null);
    setMdeInfo(null);
    setMdeAviso(null);
    try {
      const { gradeDeGeoTiff, alturasParaBase64, PASSO_QUANTIZACAO_M } =
        await import("@/dominio/campo3d/mde");
      const { grade, resumo } = await gradeDeGeoTiff(await arquivo.arrayBuffer(), {
        ladoFallbackM: ladoDaArea(fazendaAreaHa),
        nome: arquivo.name,
      });
      definirGradeReal(grade);
      setReiniciarEm(Date.now());
      setMdeInfo(
        `${resumo.largura}×${resumo.altura} px · ${resumo.compressao} · ${resumo.crs} · ` +
          `lado ${Math.round(resumo.ladoM)} m · relevo ${resumo.amplitudeM.toFixed(1)} m` +
          (resumo.semDado ? ` · ${resumo.semDado} célula(s) sem dado preenchidas` : ""),
      );
      if (resumo.ladoEstimado) {
        setMdeAviso(
          "O arquivo não trouxe georreferência: o tamanho do campo veio da área cadastrada " +
            "da fazenda, não do arquivo. O relevo é real; a escala é estimada.",
        );
      }

      // Persistência é um passo SEPARADO: se ela falhar, o relevo continua
      // valendo nesta sessão. A demonstração nunca depende do banco.
      if (!fazendaId) {
        setMdeAviso("Nenhuma fazenda cadastrada: o relevo vale nesta sessão, mas não foi gravado.");
        return;
      }
      try {
        const emUso = gradeAtual();
        const r = await salvarGradeTerreno({
          data: {
            fazendaId,
            rotulo: emUso.rotulo,
            ladoM: emUso.lado,
            res: emUso.res,
            passoQuantizacaoM: PASSO_QUANTIZACAO_M,
            cotaMediaM: resumo.cotaMediaM,
            amplitudeM: resumo.amplitudeM,
            alturasB64: alturasParaBase64(emUso.alturas),
            arquivoNome: arquivo.name,
            arquivoBytes: arquivo.size,
            crs: resumo.crs,
            ladoEstimado: resumo.ladoEstimado,
          },
        });
        if (r.degradado) setMdeAviso(r.detalhe ?? "O relevo não foi gravado no banco.");
      } catch (e) {
        setMdeAviso(
          e instanceof Error
            ? `O relevo vale nesta sessão, mas não foi gravado: ${e.message}`
            : "O relevo vale nesta sessão, mas não foi gravado.",
        );
      }
    } catch (e) {
      setMdeErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally {
      setMdeOcupado(false);
    }
  };

  const voltarProcedural = () => {
    voltarAoProcedural();
    setReiniciarEm(Date.now());
    setMdeInfo(null);
    setMdeErro(null);
  };

  const descartarSalvo = async () => {
    voltarProcedural();
    if (!fazendaId) return;
    try {
      const r = await removerGradeTerreno({ data: { fazendaId } });
      if (r.degradado) setMdeAviso(r.detalhe ?? "O relevo salvo não pôde ser descartado.");
      else setMdeAviso(null);
    } catch (e) {
      setMdeAviso(e instanceof Error ? e.message : "O relevo salvo não pôde ser descartado.");
    }
  };

  // `gradeAtual()` é estado de MÓDULO, não do React: lido direto a cada
  // render, e `versaoGrade` (mexido por `aoTrocarGrade`) é o que garante que
  // um render aconteça quando a grade troca. Sem memo de propósito — memoizar
  // estado externo por uma variável de versão é justamente o que engana o
  // exhaustive-deps, e a leitura aqui é barata (a grade já está construída).
  void versaoGrade;
  const grade = gradeAtual();
  const semAgua = !temAguaConhecida();

  return (
    <Shell>
      <Cabecalho
        titulo="Campo 3D"
        descricao="Motor de jogo de verdade (Sketchbook, three.js + Rapier) rodando uma fazenda: veículo de raycast com suspensão por roda, atrito lido do solo a cada passo e transmissão diesel. Tombar e atolar acontecem de fato — e o pacote gerado é idêntico ao do firmware REV J, percorrendo o pipeline real até o banco."
        acoes={
          <>
            <span className="selo selo-simulado">perfil {PERFIL_SIMULADOR}</span>
            <span
              className={`selo ${grade.fonte === "mde" ? "selo-ia" : "selo-neutro"}`}
              title={grade.rotulo}
            >
              {grade.fonte === "mde" ? "relevo real (MDE)" : "relevo procedural"}
            </span>
            <Botao tamanho="sm" onClick={() => setPausado((p) => !p)}>
              {pausado ? (
                <Play className="size-3.5" aria-hidden />
              ) : (
                <Pause className="size-3.5" aria-hidden />
              )}
              {pausado ? "Retomar" : "Pausar"}
            </Botao>
            <Botao tamanho="sm" onClick={() => setReiniciarEm(Date.now())}>
              <RotateCcw className="size-3.5" aria-hidden /> Voltar à sede
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------------- cena ---------------- */}
        <div className="space-y-3">
          <div className="relative h-[70vh] min-h-[480px] overflow-hidden rounded-lg border border-linha">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Carregando o motor 3D…
                </div>
              }
            >
              <TelaSimulador
                maquina={maquina}
                camera={modoCamera}
                hora={horaDoDia}
                chuva={chuva}
                brilho={brilho}
                pausado={pausado}
                implemento={implemento}
                reiniciarEm={reiniciarEm}
                aoAmostrar={aoAmostrar}
              >
                <HUD
                  veiculo={veiculo}
                  zona={diagnostico?.zona ?? "sede"}
                  distanciaAguaM={diagnostico?.distanciaAguaM ?? 999}
                  inclinacaoGraus={sensores.inclinacaoGraus}
                  temperaturaMotorC={sensores.temperaturaMotorC}
                  combustivelPct={sensores.combustivelPct}
                  nomeMaquina={especificacao.nome}
                  rpmCorte={2600}
                  rpmPotencia={2200}
                />
                <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-linha bg-painel/85 p-1.5 backdrop-blur">
                  <Minimapa x={veiculo.x} z={veiculo.z} rumo={veiculo.guinada} />
                </div>

                {/* Seletores */}
                <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                  <div className="flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur">
                    {CATALOGO_MAQUINAS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setMaquina(m.id)}
                        className={`selo ${maquina === m.id ? "selo-ia" : "selo-neutro"}`}
                      >
                        {m.nome}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-md border border-linha bg-painel/85 p-1 backdrop-blur">
                    {CAMERAS.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => setModoCamera(c.id)}
                        className={`selo ${modoCamera === c.id ? "selo-ia" : "selo-neutro"}`}
                        title="Alternar câmera de cabine com a tecla V"
                      >
                        {c.rotulo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded bg-painel/80 px-2 py-1 text-[10px] text-muted-foreground md:block">
                  clique na cena para capturar o mouse · W/S acelera e freia · A/D esterça · espaço
                  trava · V cabine · F engata o implemento · Shift+R reinicia
                </div>
              </TelaSimulador>
            </Suspense>
            {pausado && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white">
                Simulação pausada.
              </div>
            )}
          </div>

          {/* Controles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Tractor className="size-3.5" aria-hidden /> Máquina
                </span>
              }
            >
              <select
                value={maquina}
                onChange={(e) => setMaquina(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              >
                {CATALOGO_MAQUINAS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
              <label className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={implemento}
                  onChange={(e) => setImplemento(e.target.checked)}
                />
                Implemento engatado (tecla F na cena faz o mesmo)
              </label>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                O implemento cobra torque do motor: a temperatura sobe e a patinagem começa antes.
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <TriangleAlert className="size-3.5" aria-hidden /> Falha injetada
                </span>
              }
            >
              <select
                value={falha}
                onChange={(e) => setFalha(e.target.value as FalhaInjetada)}
                className="h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              >
                {FALHAS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.rotulo}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {FALHAS.find((f) => f.id === falha)?.descricao}
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <CloudRain className="size-3.5" aria-hidden /> Chuva
                </span>
              }
            >
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={chuva}
                onChange={(e) => setChuva(Number(e.target.value))}
                className="w-full"
                aria-label="Intensidade de chuva"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>seco</span>
                <span className="numero">{(chuva * 100).toFixed(0)} %</span>
                <span>forte</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                A chuva reduz o atrito disponível, encharca o solo e satura o DHT22.
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <SunDim className="size-3.5" aria-hidden /> Brilho
                </span>
              }
            >
              <input
                type="range"
                min={0.4}
                max={2}
                step={0.05}
                value={brilho}
                onChange={(e) => setBrilho(Number(e.target.value))}
                className="w-full"
                aria-label="Brilho da cena"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>escuro</span>
                <span className="numero">{brilho.toFixed(2)}×</span>
                <span>claro</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Exposição da câmera. Em 1,00× a cena fica com a iluminação do motor original.
              </p>
            </Painel>

            <Painel
              titulo={
                <span className="flex items-center gap-1.5 text-xs">
                  <Sun className="size-3.5" aria-hidden /> Hora do dia
                </span>
              }
            >
              <input
                type="range"
                min={0}
                max={24}
                step={0.25}
                value={horaDoDia}
                onChange={(e) => setHoraDoDia(Number(e.target.value))}
                className="w-full"
                aria-label="Hora do dia"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>00h</span>
                <span className="numero">
                  {String(Math.floor(horaDoDia)).padStart(2, "0")}:
                  {String(Math.round((horaDoDia % 1) * 60)).padStart(2, "0")}
                </span>
                <span>24h</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                À noite os faróis acendem sozinhos e a temperatura ambiente cai.
              </p>
            </Painel>
          </div>
        </div>

        {/* ---------------- lateral ---------------- */}
        <div className="space-y-3">
          <Painel
            titulo={
              <span className="flex items-center gap-1.5 text-xs">
                <Mountain className="size-3.5" aria-hidden /> Gêmeo digital do terreno
              </span>
            }
          >
            <div className="rounded-md border border-linha bg-superficie p-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Grade em uso
              </p>
              <p className="numero mt-0.5 text-xs text-foreground">{grade.rotulo}</p>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                <Campo rotulo="Fonte" valor={grade.fonte === "mde" ? "MDE real" : "Procedural"} />
                <Campo rotulo="Lado" valor={`${Math.round(grade.lado)} m`} mono />
                <Campo rotulo="Amostras" valor={`${grade.res}×${grade.res}`} mono />
              </div>
            </div>

            {grade.fonte === "mde" && (
              <div className="mt-2 space-y-1.5 rounded-md border border-linha bg-superficie p-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-muted-foreground">Relevo:</span>
                  {[1, 1.5, 2, 3].map((f) => (
                    <button
                      key={f}
                      onClick={() => {
                        definirExageroRelevo(f);
                        setReiniciarEm(Date.now());
                      }}
                      className={`selo ${exageroRelevo() === f ? "selo-ia" : "selo-neutro"}`}
                      title="Exagero vertical — a física acompanha: a inclinação sentida muda junto"
                    >
                      {String(f).replace(".", ",")}×
                    </button>
                  ))}
                  <span className="text-muted-foreground">
                    (o dado de ~30 m suaviza morro pequeno; o exagero devolve a leitura — e a física
                    acompanha)
                  </span>
                </div>
                {temTexturaSatelite() && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-muted-foreground">Chão:</span>
                    <button
                      onClick={() => definirFotoVisivel(true)}
                      className={`selo ${fotoVisivel() ? "selo-ia" : "selo-neutro"}`}
                    >
                      foto de satélite
                    </button>
                    <button
                      onClick={() => definirFotoVisivel(false)}
                      className={`selo ${!fotoVisivel() ? "selo-ia" : "selo-neutro"}`}
                    >
                      pintura por zonas
                    </button>
                    <button
                      onClick={() => void refinarComIA()}
                      disabled={iaOcupado}
                      className="selo selo-simulado"
                      title="Claude analisa a imagem de satélite e acrescenta o que a heurística de cor perdeu"
                    >
                      {iaOcupado ? "analisando a imagem…" : "Refinar 3D com IA (Anthropic)"}
                    </button>
                    <input
                      ref={ortoRef}
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={(e) => void aoEscolherOrtofoto(e)}
                      className="hidden"
                      aria-label="Ortofoto do drone (JPG/PNG, norte para cima)"
                    />
                    <button
                      onClick={() => ortoRef.current?.click()}
                      className="selo selo-neutro"
                      title="JPG/PNG do voo de drone, norte para cima, cobrindo o imóvel — centímetros de chão dentro da divisa"
                    >
                      Ortofoto do drone
                    </button>
                  </div>
                )}
                {iaInfo && (
                  <p className="numero rounded border border-linha bg-painel px-2 py-1 text-[10px] text-muted-foreground">
                    {iaInfo}
                  </p>
                )}
                {iaErro && <p className="text-[10px] text-risco-moderado">{iaErro}</p>}
              </div>
            )}

            {catalogo.FAZENDAS.length > 0 ? (
              <label className="mt-2 block text-[11px] text-muted-foreground">
                Fazenda representada
                <select
                  value={fazendaAlvo?.id ?? ""}
                  onChange={(e) => setFazendaGemeo(e.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                >
                  {catalogo.FAZENDAS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome} — {f.areaHa} ha
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="mt-2 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[11px] text-risco-moderado">
                Nenhuma fazenda cadastrada: o campo usa o tamanho padrão de 800 m e nada é gravado.
                Cadastre em{" "}
                <Link to="/fazendas" className="underline">
                  /fazendas
                </Link>
                .
              </p>
            )}

            <p className="mt-2 text-[11px] text-muted-foreground">
              O caminho de um passo: suba o <strong>ZIP do CAR</strong> da unidade (baixado da
              consulta pública, car.gov.br) e o portal lê o contorno real do imóvel, busca o relevo
              verdadeiro do recorte numa fonte aberta e troca o campo na hora — sem reload. As
              feições inventadas (lago, encosta, pedregulho, estrada) somem, porque um lago
              sintético sobre relevo real não é gêmeo de nada.
            </p>

            <div className="mt-2">
              <CarUpload fazendaId={fazendaId} aoAplicar={() => setReiniciarEm(Date.now())} />
            </div>

            <p className="mt-2 text-[11px] text-muted-foreground">
              Sem arquivo, o campo é o relevo <strong>procedural</strong> de sempre, já ajustado ao
              tamanho real da fazenda ({Math.round(ladoDaArea(fazendaAreaHa))} m de lado para{" "}
              {fazendaAreaHa || 64} ha). Se a fonte de elevação estiver fora do ar — ou você tiver
              um MDE melhor em mãos — o caminho manual continua valendo: um <strong>GeoTIFF</strong>{" "}
              de elevação da unidade.
            </p>

            <input
              ref={arquivoRef}
              type="file"
              accept=".tif,.tiff,image/tiff"
              onChange={aoEscolherArquivo}
              className="hidden"
              aria-label="Arquivo de elevação (GeoTIFF)"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Botao
                tamanho="sm"
                variante="primario"
                disabled={mdeOcupado}
                onClick={() => arquivoRef.current?.click()}
                titulo="Subir um GeoTIFF de elevação da fazenda"
              >
                <Upload className="size-3.5" aria-hidden />
                {mdeOcupado ? "Lendo…" : "Subir GeoTIFF de elevação"}
              </Botao>
              {grade.fonte === "mde" && (
                <Botao tamanho="sm" onClick={voltarProcedural}>
                  <RotateCcw className="size-3.5" aria-hidden /> Voltar ao procedural
                </Botao>
              )}
            </div>

            {grade.fonte === "mde" && fazendaId && (
              <button
                onClick={() => void descartarSalvo()}
                className="mt-1.5 text-[11px] text-muted-foreground underline underline-offset-2"
              >
                Descartar o relevo salvo desta fazenda
              </button>
            )}

            {mdeInfo && (
              <p className="numero mt-2 rounded-md border border-linha bg-superficie px-2 py-1.5 text-[11px] text-muted-foreground">
                {mdeInfo}
              </p>
            )}
            {mdeErro && (
              <p className="mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico">
                {mdeErro} — o campo continua no relevo procedural.
              </p>
            )}
            {mdeAviso && (
              <p className="mt-2 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1.5 text-[11px] text-risco-moderado">
                {mdeAviso}
              </p>
            )}
            {grade.fonte === "mde" && semAgua && (
              <p className="mt-2 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1.5 text-[11px] text-risco-moderado">
                Nenhum corpo d&apos;água mapeado nesta unidade: no relevo real a água vem das
                geofences da Overpass, não de um lago desenhado. Enquanto não houver geofence, a
                distância de água sai declarada como desconhecida. Mapeie em{" "}
                <Link to="/fazendas" className="underline">
                  /fazendas
                </Link>
                .
              </p>
            )}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Não tem um MDE em mãos?{" "}
              <a
                href="/exemplos/mde-fazenda-exemplo.tif"
                download
                className="text-primary underline-offset-4 hover:underline"
              >
                Baixe o GeoTIFF de exemplo
              </a>{" "}
              (18 KB, morro a noroeste e baixada a sudeste) e suba aqui. Em produção, as folhas do
              TOPODATA/INPE e do Copernicus GLO-30 entram do mesmo jeito.
            </p>
          </Painel>

          <PainelESP32
            sensores={sensores}
            ocorrencias={diagnostico?.ocorrencias ?? []}
            semWifi={falha === "perda_wifi"}
            alertaDispositivo={diagnostico?.alertaDispositivo ?? false}
            transmitindo={transmitindo}
            pacotesEnviados={pacotes}
            linhasSerial={linhasSerial}
          />

          <Painel
            titulo={
              <span className="flex items-center gap-1.5 text-xs">
                <Database className="size-3.5" aria-hidden /> Enviar ao banco
              </span>
            }
          >
            <p className="mb-2 text-[11px] text-muted-foreground">
              Use o <strong>deviceId e o token</strong> de{" "}
              <Link
                to="/provisionamento"
                className="text-primary underline-offset-4 hover:underline"
              >
                /provisionamento
              </Link>
              . Os pacotes vão pelo endpoint público, iguais aos do hardware — mas com perfil{" "}
              <code className="numero">{PERFIL_SIMULADOR}</code>, então entram marcados como
              simulados e nunca se confundem com telemetria de campo.
            </p>
            {sede ? (
              <p className="mb-2 text-[11px] text-muted-foreground">
                Posição ancorada na sede de <strong>{sede.nome}</strong> — a máquina aparece no mapa
                operacional andando de verdade.
              </p>
            ) : (
              <p className="mb-2 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[11px] text-risco-moderado">
                Nenhuma fazenda cadastrada: os pacotes vão sem posição e a avaliação sai degradada.
                Cadastre em{" "}
                <Link to="/fazendas" className="underline">
                  /fazendas
                </Link>
                .
              </p>
            )}
            <div className="space-y-2">
              <label className="block text-[11px] text-muted-foreground">
                Device ID
                <input
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="SAM-001"
                  className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                />
              </label>
              <label className="block text-[11px] text-muted-foreground">
                Token
                <input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  type="password"
                  placeholder="agr_…"
                  className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                />
              </label>
              <div className="flex items-end gap-2">
                <label className="block text-[11px] text-muted-foreground">
                  Intervalo (s)
                  <input
                    type="number"
                    min={3}
                    value={intervaloS}
                    onChange={(e) => setIntervaloS(Number(e.target.value) || 10)}
                    className="numero mt-1 h-8 w-20 rounded-md border border-input bg-superficie px-2 text-xs"
                  />
                </label>
                <Botao tamanho="sm" onClick={salvarCredencial} titulo="Guardar neste navegador">
                  <KeyRound className="size-3.5" aria-hidden /> Salvar
                </Botao>
                <Botao
                  tamanho="sm"
                  variante={enviando ? "perigo" : "primario"}
                  onClick={() => setEnviando((v) => !v)}
                  disabled={!deviceId.trim() || !token.trim()}
                >
                  <Send className="size-3.5" aria-hidden /> {enviando ? "Parar" : "Enviar"}
                </Botao>
              </div>
            </div>

            {erroEnvio && (
              <p className="mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico">
                {erroEnvio}
              </p>
            )}

            {ultimaResposta?.["ok"] === true && (
              <div className="mt-2 rounded-md border border-linha bg-superficie p-2">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Veredito do servidor
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Campo rotulo="Score" valor={String(ultimaResposta["score"] ?? "—")} mono />
                  <Campo rotulo="Faixa" valor={String(ultimaResposta["faixa"] ?? "—")} />
                  <Campo
                    rotulo="Ambiental"
                    valor={String(ultimaResposta["scoreAmbiental"] ?? "—")}
                    mono
                  />
                  <Campo
                    rotulo="Mecânico"
                    valor={String(ultimaResposta["scoreMecanico"] ?? "—")}
                    mono
                  />
                </div>
                {typeof ultimaResposta["driverDominante"] === "string" && (
                  <p className="mt-1.5 text-[11px]">
                    <span className="text-muted-foreground">Driver dominante:</span>{" "}
                    {ultimaResposta["driverDominante"]}
                  </p>
                )}
                {typeof ultimaResposta["recomendacao"] === "string" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {ultimaResposta["recomendacao"]}
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  <Link to="/dispositivos" className="selo selo-neutro">
                    Ver telemetria
                  </Link>
                  <Link to="/alertas" className="selo selo-neutro">
                    Ver alertas
                  </Link>
                </div>
              </div>
            )}
          </Painel>

          <Painel titulo="Roteiro de demonstração">
            <ol className="space-y-2">
              {ROTEIRO.map((r, i) => (
                <li key={i} className="text-[11px]">
                  <span className="font-medium text-foreground">
                    {i + 1}. {r.titulo}.
                  </span>{" "}
                  <span className="text-muted-foreground">{r.texto}</span>
                </li>
              ))}
            </ol>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
