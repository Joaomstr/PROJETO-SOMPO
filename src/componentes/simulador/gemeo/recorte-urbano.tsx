/**
 * Painel de recorte urbano: escolhe um pedaço de rua e traz o 3D dela.
 *
 * POR QUE PONTO MAIS LADO, E NÃO RETÂNGULO ARRASTADO NO MAPA
 * O que a busca precisa é de um centro e um tamanho — é literalmente o que a
 * Overpass recebe. Arrastar um retângulo produz a mesma coisa com um
 * componente de desenho a mais no mapa compartilhado, que hoje não tem seleção
 * e é usado por outras quatro telas. O ganho é de conforto; o custo cai numa
 * peça que não é desta frente.
 *
 * O CENTRO PADRÃO É A SEDE DA UNIDADE
 * A sede já é a âncora que converte latitude/longitude em metros do campo em
 * todo o resto do gêmeo. Usar outro centro aqui colocaria o quarteirão
 * deslocado do relevo sem ninguém ver o porquê.
 *
 * O RESUMO NÃO É ENFEITE
 * Ele mostra quantos prédios têm altura MEDIDA contra derivada, e quantas vias
 * têm pavimento mapeado. É o que permite olhar a cena e saber o que ali é dado
 * e o que é estimativa — antes de tirar conclusão de um teste de campo.
 */
import { useState } from "react";
import { Boxes, Download, Trash2 } from "lucide-react";
import { Painel, Botao } from "@/componentes/comuns";
import { latLonParaLocal } from "@/dominio/campo3d/sensores";
import { buscarRecorteUrbano, LADO_MAXIMO_M } from "@/dominio/campo3d/urbano.functions";
import {
  definirQuarteirao,
  montarQuarteirao,
  resumirQuarteirao,
  quarteiraoAtual,
  type ResumoQuarteirao,
} from "@/dominio/campo3d/urbano";

/** Tamanhos oferecidos. Acima do teto a Overpass recusa — ver LADO_MAXIMO_M. */
const LADOS = [300, 600, 900, 1200];

export function RecorteUrbano({ sede }: { sede: { lat: number; lon: number } | null }) {
  const [lat, setLat] = useState(sede ? String(sede.lat) : "");
  const [lon, setLon] = useState(sede ? String(sede.lon) : "");
  const [ladoM, setLadoM] = useState(600);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resumo, setResumo] = useState<ResumoQuarteirao | null>(() => {
    const q = quarteiraoAtual();
    return q ? resumirQuarteirao(q) : null;
  });

  const importar = async () => {
    const la = Number(lat.replace(",", "."));
    const lo = Number(lon.replace(",", "."));
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      setErro("Latitude e longitude precisam ser números. Use ponto ou vírgula decimal.");
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const r = await buscarRecorteUrbano({ data: { lat: la, lon: lo, ladoM } });
      if (r.degradado) {
        setErro(r.motivo ?? "A busca falhou sem dizer o motivo.");
        return;
      }
      // A projeção passa daqui para dentro de propósito: `urbano.ts` não importa
      // nada, e é isso que evita o ciclo com `terreno.ts`. Ver o cabeçalho de lá.
      const q = montarQuarteirao(r.bruto, r.centro, r.ladoM, latLonParaLocal, r.fonte);
      definirQuarteirao(q);
      setResumo(resumirQuarteirao(q));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao falar com o servidor.");
    } finally {
      setCarregando(false);
    }
  };

  const limpar = () => {
    definirQuarteirao(null);
    setResumo(null);
    setErro(null);
  };

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <Painel
      titulo={
        <span className="flex items-center gap-1.5">
          <Boxes className="size-3.5 text-primary" aria-hidden /> Recorte urbano
        </span>
      }
      acoes={
        resumo && (
          <Botao tamanho="sm" variante="secundario" onClick={limpar}>
            <Trash2 className="size-3.5" aria-hidden /> Limpar
          </Botao>
        )
      }
    >
      <p className="mb-2 text-[11px] text-muted-foreground">
        Traz as edificações e as vias reais do OpenStreetMap para dentro da cena. O pavimento de
        cada rua vira atrito e vibração de verdade — asfalto e paralelepípedo não se comportam igual
        debaixo da roda.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-muted-foreground">
          Latitude
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="-23.5614"
            className="numero mt-0.5 h-8 w-full rounded-md border border-linha bg-superficie-alta px-2 text-sm text-foreground"
          />
        </label>
        <label className="text-[11px] text-muted-foreground">
          Longitude
          <input
            value={lon}
            onChange={(e) => setLon(e.target.value)}
            placeholder="-46.6560"
            className="numero mt-0.5 h-8 w-full rounded-md border border-linha bg-superficie-alta px-2 text-sm text-foreground"
          />
        </label>
      </div>

      <label className="mt-2 block text-[11px] text-muted-foreground">
        Lado do recorte
        <select
          value={ladoM}
          onChange={(e) => setLadoM(Number(e.target.value))}
          className="mt-0.5 h-8 w-full rounded-md border border-linha bg-superficie-alta px-2 text-sm text-foreground"
        >
          {LADOS.map((l) => (
            <option key={l} value={l}>
              {l} m × {l} m
            </option>
          ))}
        </select>
      </label>

      <div className="mt-2 flex flex-wrap gap-2">
        <Botao tamanho="sm" onClick={() => void importar()} disabled={carregando}>
          <Download className="size-3.5" aria-hidden />
          {carregando ? "Buscando…" : "Importar quarteirão"}
        </Botao>
        {sede && (
          <Botao
            tamanho="sm"
            variante="secundario"
            onClick={() => {
              setLat(String(sede.lat));
              setLon(String(sede.lon));
            }}
          >
            Usar a sede
          </Botao>
        )}
      </div>

      {erro && (
        <p className="mt-2 rounded-md border border-risco-alto/40 bg-risco-alto-fraco px-2 py-1.5 text-[11px] text-risco-alto">
          {erro}
        </p>
      )}

      {resumo && (
        <dl className="mt-3 space-y-1 border-t border-linha pt-2 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Edificações</dt>
            <dd className="numero">{resumo.predios}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">…com altura medida</dt>
            <dd className="numero">
              {resumo.prediosComAlturaMedida} ({pct(resumo.prediosComAlturaMedida, resumo.predios)})
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Mais alto</dt>
            <dd className="numero">{resumo.maisAltoM.toFixed(0)} m</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Vias dirigíveis</dt>
            <dd className="numero">
              {resumo.viasDirigiveis} de {resumo.vias}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">…com pavimento mapeado</dt>
            <dd className="numero">
              {resumo.viasComSuperficie} ({pct(resumo.viasComSuperficie, resumo.vias)})
            </dd>
          </div>
          <p className="pt-1 text-muted-foreground">
            O que não tem altura medida entra na cena mais escuro, e via sem pavimento mapeado
            continua com o atrito do terreno — nenhum dos dois vira número inventado.
          </p>
        </dl>
      )}

      <p className="mt-2 text-[10px] text-muted-foreground">
        Fonte: Overpass API / OpenStreetMap (ODbL), sem chave e sem cadastro. Recorte de 100 a{" "}
        {LADO_MAXIMO_M} m.
      </p>
    </Painel>
  );
}
