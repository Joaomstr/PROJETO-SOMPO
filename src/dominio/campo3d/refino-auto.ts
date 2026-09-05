/**
 * O refino por IA como REGRA, não como botão: assim que o gêmeo de uma
 * fazenda tem imagem e contorno, o Claude varre a ÁREA DO IMÓVEL (a imagem é
 * recortada à caixa do CAR antes de ir — mais detalhe por hectare, nenhuma
 * detecção do vizinho) e o que ele enxerga vira volume na cena, sem clique.
 *
 * Falha aqui NUNCA derruba o fluxo — sem chave, sem rede ou com recusa, o
 * gêmeo segue com a classificação de cor e a função devolve o motivo para a
 * tela mostrar discretamente. Cada varredura custa centavos e só roda quando
 * um gêmeo é carregado, nunca em laço.
 */
import {
  coberturaCampo,
  definirCobertura,
  recorteCarAtual,
  texturaSateliteMesmoOculta,
} from "./terreno";

export interface ResumoRefinoAuto {
  construcoes: number;
  mata: number;
  agua: number;
  totalNaCena: { construcoes: number; arvores: number };
  modelo: string;
}

let emAndamento = false;

export interface OpcoesRefinoAuto {
  /** Grava/reusa as detecções desta fazenda no banco — a IA roda UMA vez. */
  fazendaId?: string;
  /** Detecções já salvas (de `obterGradeTerreno`): aplica sem chamar a API. */
  salvas?: { deteccoes: unknown[]; modelo: string } | null;
}

export async function refinarCoberturaAutomatica(
  opcoes: OpcoesRefinoAuto = {},
): Promise<{ ok: true; resumo: ResumoRefinoAuto } | { ok: false; motivo: string }> {
  if (emAndamento) return { ok: false, motivo: "análise anterior ainda em andamento" };
  const foto = texturaSateliteMesmoOculta();
  const recorte = recorteCarAtual();
  const base = coberturaCampo();
  if (!foto || !base) return { ok: false, motivo: "sem imagem para analisar" };

  emAndamento = true;
  try {
    const { refinarCoberturaIA } = await import("./cobertura-ia.functions");
    const { aplicarDeteccoesIA } = await import("./cobertura");

    let imagemDataUrl = foto.dataUrlOriginal ?? foto.dataUrl;
    let janela: { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
    let ladoAnalisadoM = foto.ladoM;
    if (recorte) {
      const { recortarImagemParaImovel } = await import("./satelite");
      const recortada = await recortarImagemParaImovel(foto, recorte);
      imagemDataUrl = recortada.dataUrl;
      janela = recortada.janela;
      ladoAnalisadoM = Math.max(
        recortada.janela.maxX - recortada.janela.minX,
        recortada.janela.maxZ - recortada.janela.minZ,
      );
    }

    let deteccoes: import("./cobertura-ia.functions").DeteccaoIA[];
    let modelo: string;
    if (opcoes.salvas && opcoes.salvas.deteccoes.length) {
      // A fazenda já foi analisada: aplica o salvo — grátis e instantâneo.
      deteccoes = opcoes.salvas.deteccoes as import("./cobertura-ia.functions").DeteccaoIA[];
      modelo = opcoes.salvas.modelo || "análise salva";
    } else {
      const r = await refinarCoberturaIA({ data: { imagemDataUrl, ladoM: ladoAnalisadoM } });
      if (r.degradado) return { ok: false, motivo: r.detalhe ?? "refino indisponível" };
      deteccoes = r.deteccoes;
      modelo = r.modelo;
      // Persiste para as próximas aberturas não pagarem de novo — melhor
      // esforço: falhar aqui não desfaz a análise desta sessão.
      if (opcoes.fazendaId) {
        void import("./terreno.functions").then(({ salvarDeteccoesIA }) =>
          salvarDeteccoesIA({
            data: { fazendaId: opcoes.fazendaId!, deteccoes, modelo },
          }).catch(() => {}),
        );
      }
    }

    const nova = aplicarDeteccoesIA(base, deteccoes, `satélite + ${modelo}`, janela, foto.celulas);
    definirCobertura(nova);
    return {
      ok: true,
      resumo: {
        construcoes: deteccoes.filter((d) => d.classe === "construcao").length,
        mata: deteccoes.filter((d) => d.classe === "arvores").length,
        agua: deteccoes.filter((d) => d.classe === "agua").length,
        totalNaCena: { construcoes: nova.construcoes.length, arvores: nova.arvores.length },
        modelo,
      },
    };
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message : "falha no refino automático" };
  } finally {
    emAndamento = false;
  }
}
