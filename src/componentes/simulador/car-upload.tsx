import { useRef, useState } from "react";
import { FileArchive, Loader2 } from "lucide-react";
import { Botao } from "@/componentes/comuns";
import { definirGradeReal, gradeAtual, RES } from "@/dominio/campo3d/terreno";

/**
 * Upload do CAR — o caminho de UM PASSO para o gêmeo digital.
 *
 * O operador sobe o ZIP baixado da consulta pública do CAR
 * (consultapublica.car.gov.br) e tudo acontece sozinho: o contorno do imóvel
 * sai dos shapefiles, o tamanho do campo sai do contorno, e o relevo vem da
 * fonte aberta de elevação (AWS Terrain Tiles) recortada exatamente sobre o
 * imóvel. Nenhuma decisão é pedida no meio; o que foi decidido aparece DEPOIS,
 * como informação.
 *
 * O ZIP do CAR é vetor 2D — não traz uma única cota. Quem traz o relevo é a
 * server function `buscarElevacaoReal`, e ela exige sessão real do Supabase
 * (o servidor é quem fala com a fonte, porque o bucket não envia CORS). Sem
 * sessão, a mensagem diz isso com todas as letras e o campo continua no
 * procedural — a demonstração nunca quebra por falta de dado.
 */

interface ResumoAplicado {
  linhas: string[];
  avisos: string[];
}

export interface PropsCarUpload {
  /** Fazenda selecionada — usada para persistir e para o registro em auditoria. */
  fazendaId: string;
  /** Chamado depois que a grade trocou (a rota reposiciona a máquina). */
  aoAplicar: () => void;
}

export function CarUpload({ fazendaId, aoAplicar }: PropsCarUpload) {
  const arquivoRef = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [resumo, setResumo] = useState<ResumoAplicado | null>(null);

  const aoEscolher = async (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;

    setErro(null);
    setResumo(null);
    try {
      /* ---- 1. o contorno, do próprio ZIP, no navegador ---- */
      setOcupado("Lendo os shapefiles do CAR…");
      const { lerCar, poligonosEmMetros } = await import("@/dominio/campo3d/car");
      const { imovel, resumo: leitura } = await lerCar(new Uint8Array(await arquivo.arrayBuffer()));

      /* ---- 2. relevo (servidor) e imagem de satélite (navegador), juntos ---- */
      setOcupado("Buscando relevo e imagem de satélite do recorte…");
      const { buscarElevacaoReal } = await import("@/dominio/campo3d/elevacao.functions");
      const { montarTexturaSatelite } = await import("@/dominio/campo3d/satelite");
      const origem = imovel.codigo ? `CAR ${imovel.codigo.slice(0, 18)}…` : "CAR sem código";
      const pedidoElevacao = buscarElevacaoReal({
        data: {
          lat: imovel.centro.lat,
          lon: imovel.centro.lon,
          ladoM: imovel.ladoM,
          origem,
          ...(fazendaId ? { fazendaId } : {}),
        },
      });
      // A imagem é acabamento: se falhar, o gêmeo sai sem foto, nunca sem relevo.
      const pedidoImagem = montarTexturaSatelite({
        lat: imovel.centro.lat,
        lon: imovel.centro.lon,
        ladoM: imovel.ladoM,
      }).catch((e: unknown) => {
        console.warn("Imagem de satélite indisponível:", e);
        return null;
      });

      let elevacao: Awaited<typeof pedidoElevacao>;
      try {
        elevacao = await pedidoElevacao;
      } catch (e) {
        throw new Error(
          "O contorno foi lido, mas o relevo não veio do servidor" +
            (e instanceof Error ? ` (${e.message})` : "") +
            ". Tente de novo em instantes, ou suba um GeoTIFF de elevação pelo caminho manual.",
        );
      }
      if (elevacao.degradado) {
        throw new Error(
          `${elevacao.detalhe ?? "A fonte de elevação não respondeu."} ` +
            "O campo continua no procedural; o caminho manual (GeoTIFF) segue disponível.",
        );
      }
      const imagem = await pedidoImagem;

      /* ---- 3. a troca, imediata, sem reload ---- */
      const { base64ParaAlturas, PASSO_QUANTIZACAO_M } = await import("@/dominio/campo3d/mde");
      const { definirTexturaSatelite, definirCobertura } =
        await import("@/dominio/campo3d/terreno");
      const { montarCobertura, descontarCopaDaMata } = await import("@/dominio/campo3d/cobertura");
      // Camadas legais do CAR (divisa, APP, Reserva Legal) para a cena e
      // para `restricaoEm` — o dado jurídico vira geometria.
      const { definirRecorteCar } = await import("@/dominio/campo3d/terreno");
      const locais = poligonosEmMetros(imovel);
      const recorte = { codigo: imovel.codigo, ...locais };
      definirRecorteCar(recorte);
      const cobertura = imagem ? montarCobertura(imagem, origem) : null;
      definirCobertura(cobertura, false);

      // Correção bare-earth: o MDE aberto mede a COPA dentro da mata; onde a
      // imagem mostra floresta, desconta-se a altura típica de copa (mesma
      // ideia do FABDEM, com o nosso próprio mapa de mata).
      let alturas = base64ParaAlturas(elevacao.alturasB64);
      let rotulo = elevacao.rotulo;
      if (cobertura) {
        const semCopa = descontarCopaDaMata(alturas, elevacao.res, elevacao.ladoM, cobertura);
        if (semCopa.celulasDeMata > 0) {
          alturas = semCopa.alturas;
          rotulo += " · copa da mata descontada (~12 m)";
        }
      }

      // As camadas do CAR também PINTADAS no chão: a tinta acompanha o relevo.
      let texturaFinal = imagem;
      if (imagem) {
        const { pintarCamadasNaTextura } = await import("@/dominio/campo3d/satelite");
        texturaFinal = await pintarCamadasNaTextura(imagem, recorte);
      }
      definirTexturaSatelite(texturaFinal, false);
      definirGradeReal({
        fonte: "mde",
        lado: elevacao.ladoM,
        res: elevacao.res,
        alturas,
        rotulo,
      });
      aoAplicar();

      const linhas = [
        `Imóvel ${imovel.codigo ?? "(sem código)"} · ${imovel.municipio ?? "?"}/${imovel.uf ?? "?"}`,
        `Área medida ${imovel.areaHa.toFixed(2)} ha` +
          (imovel.areaDeclaradaHa != null
            ? ` · declarada ${imovel.areaDeclaradaHa.toFixed(2)} ha (${(imovel.divergenciaPct ?? 0).toFixed(1)}%)`
            : ""),
        `Campo ${Math.round(imovel.larguraM)}×${Math.round(imovel.alturaM)} m · lado ${Math.round(elevacao.ladoM)} m · ${RES}×${RES} amostras`,
        `Relevo ${elevacao.cotaMinM.toFixed(0)}–${elevacao.cotaMaxM.toFixed(0)} m · desnível ${elevacao.desnivelM.toFixed(1)} m · declive médio ${elevacao.declivePctMedio.toFixed(1)}%`,
        `${elevacao.tiles} tile(s) ${elevacao.fonte} z${elevacao.zoom} (~${elevacao.resolucaoFonteM.toFixed(1)} m/px)`,
        imagem
          ? `Imagem de satélite: ${imagem.tiles} tile(s) z${imagem.zoom} (~${imagem.resolucaoM.toFixed(1)} m/px) — ${imagem.atribuicao}`
          : "Sem imagem de satélite desta vez — o relevo vale, o chão sai pintado por zona.",
        `APP ${imovel.areaAppHa.toFixed(2)} ha · Reserva Legal ${imovel.areaReservaLegalHa.toFixed(2)} ha`,
      ];
      const avisos = [...leitura.avisos];

      /* ---- 4. persistência: passo separado, falha não desfaz a troca ---- */
      if (!fazendaId) {
        avisos.push(
          "Nenhuma fazenda selecionada: o relevo vale nesta sessão, mas não foi gravado.",
        );
      } else {
        try {
          const { salvarGradeTerreno } = await import("@/dominio/campo3d/terreno.functions");
          const emUso = gradeAtual();
          const { alturasParaBase64 } = await import("@/dominio/campo3d/mde");
          const r = await salvarGradeTerreno({
            data: {
              fazendaId,
              rotulo: emUso.rotulo,
              ladoM: emUso.lado,
              res: emUso.res,
              passoQuantizacaoM: PASSO_QUANTIZACAO_M,
              cotaMediaM: elevacao.cotaMediaM,
              amplitudeM: elevacao.desnivelM,
              alturasB64: alturasParaBase64(emUso.alturas),
              arquivoNome: arquivo.name,
              arquivoBytes: arquivo.size,
              crs: leitura.crs,
              ladoEstimado: false,
            },
          });
          if (r.degradado) avisos.push(r.detalhe ?? "O relevo não foi gravado no banco.");
        } catch (e) {
          avisos.push(
            e instanceof Error
              ? `O relevo vale nesta sessão, mas não foi gravado: ${e.message}`
              : "O relevo vale nesta sessão, mas não foi gravado.",
          );
        }
      }

      setResumo({ linhas, avisos });

      // REGRA, não botão: a IA varre a área do imóvel sozinha, em segundo
      // plano — o resultado entra na cena quando chegar (30–90 s).
      void (async () => {
        const { refinarCoberturaAutomatica } = await import("@/dominio/campo3d/refino-auto");
        const r = await refinarCoberturaAutomatica();
        setResumo((atual) =>
          atual
            ? {
                ...atual,
                linhas: [
                  ...atual.linhas,
                  r.ok
                    ? `IA (${r.resumo.modelo}): +${r.resumo.construcoes} construção(ões), ` +
                      `${r.resumo.agua} área(s) de água, ${r.resumo.mata} mancha(s) de mata — ` +
                      `cena com ${r.resumo.totalNaCena.construcoes} construções e ${r.resumo.totalNaCena.arvores} árvores`
                    : `IA não rodou: ${r.motivo}`,
                ],
              }
            : atual,
        );
      })();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível processar o ZIP do CAR.");
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div>
      <input
        ref={arquivoRef}
        type="file"
        accept=".zip,application/zip"
        onChange={(e) => void aoEscolher(e)}
        className="hidden"
        aria-label="ZIP do CAR (consulta pública)"
      />
      <Botao
        tamanho="sm"
        variante="primario"
        disabled={ocupado != null}
        onClick={() => arquivoRef.current?.click()}
        titulo="Subir o ZIP baixado de consultapublica.car.gov.br"
      >
        {ocupado ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <FileArchive className="size-3.5" aria-hidden />
        )}
        {ocupado ?? "Gerar gêmeo pelo CAR (ZIP)"}
      </Botao>

      {erro && (
        <p className="mt-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico">
          {erro}
        </p>
      )}
      {resumo && (
        <div className="numero mt-2 space-y-0.5 rounded-md border border-linha bg-superficie px-2 py-1.5 text-[11px] text-muted-foreground">
          {resumo.linhas.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {resumo.avisos.map((a) => (
            <p key={a} className="text-risco-moderado">
              {a}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
