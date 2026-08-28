/**
 * O mapa do Brasil da primeira página — visão de carteira da seguradora.
 *
 * Coroplético por UF: cada estado acende proporcionalmente à métrica escolhida
 * (equipamentos, fazendas, valor segurado ou risco médio da frota). Clicar num
 * estado filtra os números do painel para ele; clicar de novo solta o filtro.
 *
 * O desenho vem de um SVG estático com um path por UF (Simplemaps, licença de
 * uso comercial livre) embutido no bundle — nenhuma requisição externa. A cor
 * é aplicada por CSS na hora, a partir dos dados REAIS do catálogo: estado sem
 * carteira fica no cinza de fundo, sem inventar densidade nenhuma.
 */
import { useMemo, useState } from "react";
import svgBruto from "@/ativos/brasil-ufs.svg?raw";
import type { EstadoEquipamento } from "@/dominio/tipos";
import type { CatalogoReal } from "@/dominio/motor";

export type MetricaUf = "equipamentos" | "fazendas" | "valor" | "risco";

export const ROTULO_METRICA: Record<MetricaUf, string> = {
  equipamentos: "Equipamentos segurados",
  fazendas: "Fazendas seguradas",
  valor: "Valor segurado (R$)",
  risco: "Risco médio da frota",
};

interface DadosUf {
  equipamentos: number;
  fazendas: number;
  valor: number;
  somaRisco: number;
  comRisco: number;
}

function agregarPorUf(catalogo: CatalogoReal, estados: EstadoEquipamento[]) {
  const porUf = new Map<string, DadosUf>();
  const garantir = (uf: string) => {
    const chave = uf.toUpperCase();
    let d = porUf.get(chave);
    if (!d) {
      d = { equipamentos: 0, fazendas: 0, valor: 0, somaRisco: 0, comRisco: 0 };
      porUf.set(chave, d);
    }
    return d;
  };
  const ufDaFazenda = new Map(catalogo.fazendas.map((f) => [f.id, f.uf.toUpperCase()]));
  for (const f of catalogo.fazendas) {
    if (f.uf) garantir(f.uf).fazendas++;
  }
  for (const e of catalogo.equipamentos) {
    const uf = ufDaFazenda.get(e.fazendaId);
    if (!uf) continue;
    const d = garantir(uf);
    d.equipamentos++;
    d.valor += e.valorSeguradoBRL;
  }
  for (const est of estados) {
    const eq = catalogo.equipamentos.find((e) => e.id === est.equipamentoId);
    const uf = eq ? ufDaFazenda.get(eq.fazendaId) : undefined;
    if (!uf) continue;
    const d = garantir(uf);
    d.somaRisco += est.avaliacao.score;
    d.comRisco++;
  }
  return porUf;
}

function valorDaMetrica(d: DadosUf, metrica: MetricaUf): number {
  if (metrica === "equipamentos") return d.equipamentos;
  if (metrica === "fazendas") return d.fazendas;
  if (metrica === "valor") return d.valor;
  return d.comRisco ? d.somaRisco / d.comRisco : 0;
}

const REAIS = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export function formatarMetrica(valor: number, metrica: MetricaUf): string {
  if (metrica === "valor") return REAIS.format(valor);
  if (metrica === "risco") return valor.toFixed(0) + " pts";
  return String(valor);
}

export function MapaBrasil({
  catalogo,
  estados,
  metrica,
  ufSelecionada,
  aoSelecionarUf,
}: {
  catalogo: CatalogoReal;
  estados: EstadoEquipamento[];
  metrica: MetricaUf;
  ufSelecionada: string | null;
  aoSelecionarUf: (uf: string | null) => void;
}) {
  const [pairando, setPairando] = useState<string | null>(null);

  const porUf = useMemo(() => agregarPorUf(catalogo, estados), [catalogo, estados]);
  const maximo = useMemo(() => {
    let m = 0;
    for (const d of porUf.values()) m = Math.max(m, valorDaMetrica(d, metrica));
    return m;
  }, [porUf, metrica]);

  // O SVG estático ganha cor via <style> de escopo local: um seletor por UF.
  // Risco usa a rampa semântica (verde→vermelho); as demais, a azul da marca.
  const css = useMemo(() => {
    let regras = "";
    for (const [uf, d] of porUf) {
      const v = valorDaMetrica(d, metrica);
      if (v <= 0 || maximo <= 0) continue;
      const t = Math.pow(v / maximo, 0.6); // compressão: 1 trator ainda acende
      const cor =
        metrica === "risco"
          ? `color-mix(in oklab, var(--risco-critico) ${Math.round(t * 100)}%, var(--risco-baixo))`
          : `color-mix(in oklab, var(--primary) ${Math.round(20 + t * 80)}%, var(--superficie))`;
      regras += `.mapa-br [id="${uf}"]{fill:${cor};}`;
    }
    if (ufSelecionada) {
      regras += `.mapa-br [id="${ufSelecionada}"]{stroke:var(--foreground);stroke-width:2.5;}`;
    }
    return regras;
  }, [porUf, metrica, maximo, ufSelecionada]);

  const dadosPairando = pairando ? porUf.get(pairando) : undefined;

  return (
    <div className="relative">
      <style>{css}</style>
      <div
        className="mapa-br"
        role="img"
        aria-label={`Mapa do Brasil por ${ROTULO_METRICA[metrica]}`}
        dangerouslySetInnerHTML={{ __html: svgBruto }}
        onClick={(e) => {
          const alvo = (e.target as SVGElement).id;
          if (alvo && alvo.length === 2) aoSelecionarUf(alvo === ufSelecionada ? null : alvo);
        }}
        onMouseMove={(e) => {
          const alvo = (e.target as SVGElement).id;
          setPairando(alvo && alvo.length === 2 ? alvo : null);
        }}
        onMouseLeave={() => setPairando(null)}
      />
      {pairando && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-md border border-linha bg-popover px-2 py-1 text-xs shadow-flutuante">
          <p className="font-semibold">{pairando}</p>
          <p className="numero text-muted-foreground">
            {formatarMetrica(dadosPairando ? valorDaMetrica(dadosPairando, metrica) : 0, metrica)}
          </p>
        </div>
      )}
    </div>
  );
}
