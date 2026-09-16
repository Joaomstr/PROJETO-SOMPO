/**
 * O cenário de uma unidade no estado global do terreno: relevo, foto de
 * satélite, recorte do CAR, cena pré-montada, clima e o ajuste do relevo pelas
 * medições da máquina.
 *
 * POR QUE É UM HOOK COM ESTADO DE MÓDULO
 * O terreno (`terreno.ts`) é um só para o portal inteiro. Duas telas o
 * carregam para a mesma unidade — o /gemeo com a frota e a ficha do
 * equipamento com a janela que segue a máquina — e ir de uma para a outra não
 * pode baixar tudo de novo: a grade do banco, o ZIP do CAR e a foto de
 * satélite levam segundos, e o operador acabou de ver esse chão. Então o
 * carregador mora aqui, fora de qualquer componente, e sabe qual unidade já
 * está no terreno. Quem monta a cena só assina `aoTrocarGrade`, como sempre.
 *
 * COMO O CACHE SABE QUE O TERRENO AINDA É O DELE
 * Pela identidade do buffer de alturas (`gradeAtual().alturas`): cada troca de
 * grade cria um buffer novo. Se outra tela (o /campo-3d, o "Regerar terreno"
 * do cadastro) mexeu no terreno, o buffer não é mais o que este carregador
 * pôs, e a unidade é carregada de novo. Os acabamentos assíncronos (foto,
 * CAR, IA) fazem a mesma checagem antes de aplicar: acabamento só cai sobre a
 * grade que eles mesmos vieram enfeitar.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useCatalogo, useEstado } from "@/app/estado";
import { aoTrocarGrade, gradeAtual, type VisibilidadeCamadas } from "@/dominio/campo3d/terreno";
import { definirClimaCena } from "@/dominio/campo3d/solo";
import { obterClima } from "@/dominio/ambiente.functions";
import type { Quarteirao } from "@/dominio/campo3d/urbano";

export interface CenaProntaResumo {
  nome: string;
  centro: { lat: number; lon: number };
  quarteirao: Quarteirao;
  desvioM: number;
}

export interface CenarioUnidade {
  /** Unidade cujo cenário está no terreno agora (ou a caminho). */
  fazendaId: string | null;
  /** Cena pré-montada em uso nesta unidade (`cena-pronta.ts`), ou null. */
  cenaPronta: CenaProntaResumo | null;
  /** "Relevo ajustado por N medições da máquina" — o selo do gêmeo fiel. */
  ajusteRelevo: string | null;
  refinoIA: string | null;
}

/* ------------------------------------------------------------------ */
/* Estado do carregador (um só, como o terreno)                        */
/* ------------------------------------------------------------------ */

let cenario: CenarioUnidade = {
  fazendaId: null,
  cenaPronta: null,
  ajusteRelevo: null,
  refinoIA: null,
};
const ouvintes = new Set<() => void>();

function mudar(parcial: Partial<CenarioUnidade>): void {
  cenario = { ...cenario, ...parcial };
  for (const f of ouvintes) f();
}

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

/** Sobe a cada carga pedida: a carga anterior, se ainda em voo, cala. */
let geracao = 0;
/** Área com que a unidade corrente foi carregada — muda o lado do campo. */
let areaCarregadaHa = -1;
/** O buffer de alturas que ESTE carregador deixou no terreno. */
let marcador: Float32Array | null = null;
/** A grade CRUA do banco: o refino por medições parte sempre dela. */
let baseRelevo: {
  alturas: Float32Array;
  res: number;
  ladoM: number;
  cotaMediaM: number;
  rotulo: string;
} | null = null;
let medicoesUsadas = 0;
/** A unidade anterior usava cena pré-montada? Aí o quarteirão dela sai antes da próxima entrar. */
let cenaAplicada = false;

/**
 * O terreno ainda é o que este carregador pôs para a unidade corrente?
 * Síncrono de propósito: entre trocar a grade e marcá-la não pode haver
 * uma volta ao laço de eventos, senão um acabamento que chegasse nesse
 * instante seria descartado como se fosse de outra unidade.
 */
function terrenoAindaMeu(): boolean {
  return marcador !== null && gradeAtual().alturas === marcador;
}

function marcar(): void {
  marcador = gradeAtual().alturas;
}

/**
 * Carrega o cenário da unidade — mesmo contrato do /campo-3d. O campo ganha
 * o tamanho real dela; se houver relevo salvo (upload do CAR ou de MDE feito
 * em qualquer tela), ele volta a valer — e a imagem de satélite vem por cima,
 * buscada ao vivo. `aoTrocarGrade` reconstrói as cenas sozinho.
 */
async function carregar(fazenda: { id: string; lat: number; lon: number }, areaHa: number) {
  const terreno = await import("@/dominio/campo3d/terreno");
  const jaEstava =
    cenario.fazendaId === fazenda.id && areaCarregadaHa === areaHa && terrenoAindaMeu();
  if (jaEstava) return;

  const minha = ++geracao;
  const viva = () => minha === geracao && terrenoAindaMeu();

  // Fazenda nova, mundo limpo — a divisa/cobertura da anterior não pode
  // sobrar em cima do mapa novo (estado do terreno é global).
  terreno.voltarAoProcedural();
  baseRelevo = null;
  medicoesUsadas = 0;
  areaCarregadaHa = areaHa;
  mudar({ fazendaId: fazenda.id, cenaPronta: null, ajusteRelevo: null, refinoIA: null });
  terreno.ajustarCampoAArea(areaHa);
  // Unidade com cena pré-montada (bairro de demonstração): grade, textura e
  // quarteirão vêm prontos de /public/cenas — sem banco, sem Esri, sem
  // Overpass e sem IA. Ver cena-pronta.ts para o porquê.
  if (cenaAplicada) {
    const { definirQuarteirao } = await import("@/dominio/campo3d/urbano");
    definirQuarteirao(null);
    cenaAplicada = false;
  }
  marcar();

  try {
    const cp = await import("@/dominio/campo3d/cena-pronta");
    const achada = await cp.procurarCenaPronta(fazenda.lat, fazenda.lon);
    if (!viva()) return;
    if (achada) {
      const cena = await cp.carregarCenaPronta(achada.entrada.pasta);
      if (!viva()) return;
      cp.aplicarCenaPronta(cena, achada.entrada.pasta);
      cenaAplicada = true;
      marcar();
      mudar({
        cenaPronta: {
          nome: cena.nome,
          centro: cena.centro,
          quarteirao: cena.quarteirao,
          desvioM: achada.desvioM,
        },
      });
      return;
    }
  } catch (e) {
    console.warn("Cena pré-montada indisponível:", e);
  }

  try {
    const { obterGradeTerreno } = await import("@/dominio/campo3d/terreno.functions");
    const r = await obterGradeTerreno({ data: { fazendaId: fazenda.id } });
    if (!viva() || r.degradado || !r.grade) return;
    const { base64ParaAlturas } = await import("@/dominio/campo3d/mde");
    const grade = r.grade;
    const alturasBanco = base64ParaAlturas(grade.alturasB64);
    baseRelevo = {
      alturas: alturasBanco,
      res: grade.res,
      ladoM: grade.ladoM,
      cotaMediaM: grade.cotaMediaM,
      rotulo: grade.rotulo,
    };
    medicoesUsadas = 0;
    terreno.definirGradeReal({
      fonte: "mde",
      lado: grade.ladoM,
      res: grade.res,
      alturas: alturasBanco,
      rotulo: grade.rotulo,
    });
    marcar();
    void (async () => {
      try {
        const { baixarCarZip } = await import("@/dominio/catalogo.functions");
        const z = await baixarCarZip({ data: { fazendaId: fazenda.id } });
        if (!viva() || !z.b64) return;
        const { lerCar, poligonosEmMetros } = await import("@/dominio/campo3d/car");
        const bytes = Uint8Array.from(atob(z.b64), (c) => c.charCodeAt(0));
        const { imovel } = await lerCar(bytes);
        if (!viva()) return;
        terreno.definirRecorteCar({ codigo: imovel.codigo, ...poligonosEmMetros(imovel) });
      } catch (e) {
        console.warn("Recorte do CAR indisponível:", e);
      }
    })();
    try {
      const { montarTexturaSatelite } = await import("@/dominio/campo3d/satelite");
      const foto = await montarTexturaSatelite({
        lat: fazenda.lat,
        lon: fazenda.lon,
        ladoM: grade.ladoM,
      });
      if (!viva()) return;
      const { montarCobertura } = await import("@/dominio/campo3d/cobertura");
      terreno.definirCobertura(montarCobertura(foto, "satélite"), false);
      // O ZIP re-parseado em paralelo geralmente já definiu o recorte —
      // se sim, as camadas vão pintadas no chão também.
      const recorteAgora = terreno.recorteCarAtual();
      if (recorteAgora) {
        const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
        terreno.definirTexturaSatelite(await pintarCamadasNaTextura(foto, recorteAgora));
      } else {
        terreno.definirTexturaSatelite(foto);
      }
      // Automático E correto: portão de cor transforma o retângulo da IA
      // em forma — só pinta onde a foto concorda.
      void (async () => {
        const { refinarCoberturaAutomatica } = await import("@/dominio/campo3d/refino-auto");
        const r = await refinarCoberturaAutomatica({
          fazendaId: fazenda.id,
          salvas: grade.deteccoesIA.length
            ? { deteccoes: grade.deteccoesIA, modelo: grade.modeloIA }
            : null,
        });
        if (!viva() || !r.ok) return;
        mudar({
          refinoIA: `IA: ${r.resumo.construcoes} construção(ões), ${r.resumo.agua} água(s), ${r.resumo.mata} mata(s)`,
        });
      })();
    } catch (e) {
      console.warn("Imagem de satélite indisponível:", e);
    }
  } catch {
    // Sem servidor (ou sem tabela): o campo procedural no tamanho real basta.
  }
}

/* ------------------------------------------------------------------ */
/* O hook                                                              */
/* ------------------------------------------------------------------ */

export function useCenarioDaUnidade(fazendaId: string): CenarioUnidade & {
  /** Sobe a cada troca de grade — para quem cita `LADO` ou lê camadas. */
  versaoCamadas: number;
  /** Alterna uma camada: guarda a escolha, repinta o chão e avisa a cena. */
  alternarCamada: (chave: keyof VisibilidadeCamadas, visivel: boolean) => Promise<void>;
} {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const atual = useSyncExternalStore(
    assinar,
    () => cenario,
    () => cenario,
  );
  const versaoCamadas = useSyncExternalStore(
    assinarGrade,
    () => versaoGrade,
    () => versaoGrade,
  );

  const fazenda = catalogo.FAZENDAS.find((f) => f.id === fazendaId);
  const areaHa = fazenda?.areaHa ?? 0;

  useEffect(() => {
    if (!fazenda) return;
    void carregar({ id: fazenda.id, lat: fazenda.lat, lon: fazenda.lon }, areaHa);
    // Só a identidade da unidade e a área mexem no terreno; as demais
    // propriedades da fazenda não.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fazenda?.id, fazenda?.lat, fazenda?.lon, areaHa]);

  /**
   * Clima da cena: o MESMO que a ingestão usa. O motor carrega o clima da sede
   * de cada fazenda (Open-Meteo) junto com a telemetria — é dele que saem as
   * features de chuva e umidade de cada pacote. A cena lê daí; só se o motor
   * não tiver clima desta unidade ela busca direto. Não é controle do
   * operador: é dado, e a tela diz de onde veio.
   */
  const ambiente = fazendaId ? estado.ambientes[fazendaId] : undefined;
  useEffect(() => {
    if (ambiente) {
      definirClimaCena({
        chuva24hMm: ambiente.precipitacao24hMm,
        chuva1hMm: ambiente.precipitacao1hMm,
        umidadeSoloPct: ambiente.umidadeSoloPct,
        fonte: "open-meteo",
        coletadoEm: new Date().toISOString(),
      });
      return;
    }
    if (!fazenda) return;
    let vivo = true;
    void obterClima({ data: { lat: fazenda.lat, lon: fazenda.lon } })
      .then((c) => {
        if (!vivo) return;
        definirClimaCena({
          chuva24hMm: c.precipitacao24hMm,
          chuva1hMm: c.precipitacao1hMm,
          umidadeSoloPct: c.umidadeSoloPct,
          fonte: "open-meteo",
          coletadoEm: new Date().toISOString(),
        });
      })
      .catch(() => {
        if (vivo) definirClimaCena({ fonte: "indisponivel" });
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambiente, fazenda?.lat, fazenda?.lon]);

  /**
   * RELEVO MEDIDO PELA MÁQUINA — a ideia do operador virou laço: cada pacote
   * REAL traz a altitude do GPS, e por onde o trator passa o relevo do gêmeo
   * é corrigido para o que a máquina mediu (viés de GPS removido pela
   * mediana, picos descartados, correção morrendo longe do rastro —
   * `relevo-medido.ts`). Reprocessa a cada 10 medições novas, sempre a
   * partir da grade crua do banco.
   */
  useEffect(() => {
    const base = baseRelevo;
    if (!base || !fazenda || atual.fazendaId !== fazenda.id) return;
    const dispositivosDaFazenda = new Set(
      catalogo.DISPOSITIVOS.filter((d) => d.fazendaId === fazendaId).map((d) => d.deviceId),
    );
    if (!dispositivosDaFazenda.size) return;
    const reais = estado.telemetriaRecente.filter(
      (t) =>
        dispositivosDaFazenda.has(t.deviceId) &&
        !t.simulado &&
        t.fixValido &&
        !t.posicaoFallback &&
        Number.isFinite(t.altitudeM) &&
        t.altitudeM !== 0,
    );
    if (reais.length < 8 || reais.length < medicoesUsadas + 10) return;
    const minha = geracao;
    void (async () => {
      const { latLonParaLocal } = await import("@/dominio/campo3d/sensores");
      const { refinarGradePorMedicoes } = await import("@/dominio/campo3d/relevo-medido");
      const terreno = await import("@/dominio/campo3d/terreno");
      if (minha !== geracao || !terrenoAindaMeu()) return;
      const medicoes = reais.map((t) => {
        const pLocal = latLonParaLocal(t.lat, t.lon, fazenda.lat, fazenda.lon);
        return { x: pLocal.x, z: pLocal.z, altitudeM: t.altitudeM };
      });
      const r = refinarGradePorMedicoes(
        base.alturas,
        base.res,
        base.ladoM,
        base.cotaMediaM,
        medicoes,
      );
      if (!r) return;
      medicoesUsadas = reais.length;
      terreno.definirGradeReal({
        fonte: "mde",
        lado: base.ladoM,
        res: base.res,
        alturas: r.alturas,
        rotulo: base.rotulo + ` · ajustado por ${r.pontosUsados} medições da máquina`,
      });
      marcar();
      mudar({
        ajusteRelevo: `relevo ajustado por ${r.pontosUsados} medições (até ${r.maiorAjusteM.toFixed(1)} m)`,
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.telemetriaRecente, fazendaId, fazenda, atual.fazendaId]);

  const alternarCamada = useCallback(async (chave: keyof VisibilidadeCamadas, visivel: boolean) => {
    const terreno = await import("@/dominio/campo3d/terreno");
    terreno.definirCamadaVisivel(chave, visivel);
    const foto = terreno.texturaSateliteMesmoOculta();
    const recorte = terreno.recorteCarAtual();
    if (foto && recorte) {
      const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
      terreno.definirTexturaSatelite(await pintarCamadasNaTextura(foto, recorte));
    } else {
      terreno.notificarCamadas();
    }
  }, []);

  // O cenário publicado é o desta unidade; enquanto outra ainda está no
  // terreno (a carga acabou de ser pedida), a tela vê "nada carregado" em vez
  // do quarteirão ou dos selos da unidade anterior.
  const daUnidade = atual.fazendaId === fazendaId;
  return {
    fazendaId: daUnidade ? atual.fazendaId : null,
    cenaPronta: daUnidade ? atual.cenaPronta : null,
    ajusteRelevo: daUnidade ? atual.ajusteRelevo : null,
    refinoIA: daUnidade ? atual.refinoIA : null,
    versaoCamadas,
    alternarCamada,
  };
}

/* ---- contador de trocas de grade, compartilhado por todos os hooks ---- */
let versaoGrade = 0;
const ouvintesGrade = new Set<() => void>();
let cancelarGrade: (() => void) | null = null;
function assinarGrade(f: () => void): () => void {
  ouvintesGrade.add(f);
  if (!cancelarGrade) {
    cancelarGrade = aoTrocarGrade(() => {
      versaoGrade++;
      for (const g of ouvintesGrade) g();
    });
  }
  return () => {
    ouvintesGrade.delete(f);
    if (!ouvintesGrade.size && cancelarGrade) {
      cancelarGrade();
      cancelarGrade = null;
    }
  };
}
