/**
 * Quarteirão urbano da unidade selecionada — buscado sozinho, sem formulário.
 *
 * POR QUE NÃO HÁ CAMPO DE LATITUDE AQUI
 * A primeira versão deste painel pedia latitude, longitude e tamanho, e
 * aplicava o recorte por cima da unidade atual. Estava errado de desenho: o
 * portal já sabe criar um lugar a partir de uma coordenada — é o caminho sem
 * CAR em `/fazendas`, que grava a unidade, busca relevo e foto de satélite e
 * a coloca na lista de seleção. Pedir a coordenada de novo aqui criava um
 * segundo conceito de "onde estou" que não virava lugar nenhum e não aparecia
 * em lista alguma.
 *
 * Agora o fluxo é um só: cadastra-se a unidade pela coordenada em `/fazendas`,
 * ela aparece na lista, e ao selecioná-la aqui a rua vem junto do relevo.
 *
 * O CACHE É POR UNIDADE, E EXISTE POR EDUCAÇÃO
 * A Overpass é um serviço público compartilhado. Alternar entre duas unidades
 * não pode disparar uma consulta a cada clique — a resposta de cada unidade
 * fica guardada na memória da aba, inclusive a resposta "não há nada aqui".
 *
 * ZONA RURAL NÃO É ERRO
 * A maioria das unidades é fazenda no meio do mato, onde o OSM não tem
 * edificação nem via. Isso não é falha: o painel diz que não há quarteirão e a
 * cena segue sendo o campo. Só falha de rede aparece como falha.
 */
import { useEffect, useState } from "react";
import { Boxes, LoaderCircle, RefreshCw } from "lucide-react";
import { Painel, Botao } from "@/componentes/comuns";
import { latLonParaLocal } from "@/dominio/campo3d/sensores";
import { buscarRecorteUrbano, LADO_MAXIMO_M } from "@/dominio/campo3d/urbano.busca";
import {
  definirQuarteirao,
  montarQuarteirao,
  resumirQuarteirao,
  type Quarteirao,
  type ResumoQuarteirao,
} from "@/dominio/campo3d/urbano";

/**
 * Resposta por unidade, viva enquanto a aba estiver aberta.
 * `null` guardado é resposta legítima: significa "já perguntei, não há rua".
 */
const cache = new Map<string, Quarteirao | null>();

type Estado =
  | { fase: "ocioso" }
  | { fase: "buscando" }
  | { fase: "pronto"; resumo: ResumoQuarteirao }
  | { fase: "vazio" }
  | { fase: "erro"; motivo: string };

export function RecorteUrbano({
  fazenda,
  ladoM,
  pronto = null,
}: {
  fazenda: { id: string; lat: number; lon: number } | null;
  /** Lado do campo da unidade. A busca usa o mesmo recorte que o relevo. */
  ladoM: number;
  /**
   * Quarteirão de uma cena pré-montada (`cena-pronta.ts`), já aplicado por
   * quem carregou a cena. Com ele, este painel só RESUME: não consulta a
   * Overpass nem mexe no estado — a cena é dona do quarteirão.
   */
  pronto?: Quarteirao | null;
}) {
  const [estado, setEstado] = useState<Estado>({ fase: "ocioso" });
  /**
   * Sobe a cada "Tentar de novo" e entra nas dependencias do efeito.
   *
   * O 429 da Overpass e transitorio: um minuto depois costuma passar. Sem este
   * botao, a unica saida do erro seria trocar de unidade e voltar — e o cache
   * nao guarda erro justamente para a nova tentativa valer.
   */
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (pronto) {
      setEstado({ fase: "pronto", resumo: resumirQuarteirao(pronto) });
      return;
    }
    if (!fazenda) {
      definirQuarteirao(null);
      setEstado({ fase: "ocioso" });
      return;
    }

    // O teto não é capricho: acima dele a Overpass recusa, e uma fazenda de
    // 5 km de lado pediria o município inteiro. Recortar o centro é melhor do
    // que a consulta voltar vazia.
    const lado = Math.min(LADO_MAXIMO_M, Math.max(100, Math.round(ladoM)));
    let vivo = true;

    const aplicar = (q: Quarteirao | null) => {
      if (!vivo) return;
      definirQuarteirao(q);
      setEstado(q ? { fase: "pronto", resumo: resumirQuarteirao(q) } : { fase: "vazio" });
    };

    if (cache.has(fazenda.id)) {
      aplicar(cache.get(fazenda.id) ?? null);
      return;
    }

    setEstado({ fase: "buscando" });
    // Enquanto a resposta não chega, a cena não pode ficar com a rua da unidade
    // ANTERIOR desenhada por cima do relevo desta.
    definirQuarteirao(null);

    void buscarRecorteUrbano({ lat: fazenda.lat, lon: fazenda.lon, ladoM: lado })
      .then((r) => {
        if (!vivo) return;
        if (r.degradado) {
          // Vazio é resposta, não falha: zona rural. Fica no cache para não
          // perguntar de novo a cada troca de unidade.
          if (r.vazio) {
            cache.set(fazenda.id, null);
            aplicar(null);
          } else {
            setEstado({ fase: "erro", motivo: r.motivo ?? "A busca falhou sem dizer o motivo." });
          }
          return;
        }
        const q = montarQuarteirao(r.bruto, r.centro, r.ladoM, latLonParaLocal, r.fonte);
        cache.set(fazenda.id, q);
        aplicar(q);
      })
      .catch((e: unknown) => {
        if (vivo)
          setEstado({
            fase: "erro",
            motivo: e instanceof Error ? e.message : "Falha ao falar com o servidor.",
          });
      });

    return () => {
      vivo = false;
    };
  }, [fazenda?.id, fazenda?.lat, fazenda?.lon, ladoM, fazenda, tentativa, pronto]);

  // Ao sair da tela o quarteirão vai junto: o estado é global, e sem isto os
  // prédios da última unidade urbana apareceriam no campo do /campo-3d.
  useEffect(() => () => definirQuarteirao(null), []);

  if (estado.fase === "ocioso") return null;

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <Painel
      titulo={
        <span className="flex items-center gap-1.5">
          <Boxes className="size-3.5 text-primary" aria-hidden /> Quarteirão urbano
        </span>
      }
    >
      {estado.fase === "buscando" && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
          Buscando edificações e vias desta unidade…
        </p>
      )}

      {estado.fase === "vazio" && (
        <p className="text-[11px] text-muted-foreground">
          O OpenStreetMap não tem edificação nem via mapeada no recorte desta unidade — o que é o
          esperado em zona rural. A cena segue sendo o campo.
        </p>
      )}

      {estado.fase === "erro" && (
        <div className="space-y-2">
          <p className="rounded-md border border-risco-alto/40 bg-risco-alto-fraco px-2 py-1.5 text-[11px] text-risco-alto">
            {estado.motivo}
          </p>
          <Botao tamanho="sm" onClick={() => setTentativa((n) => n + 1)}>
            <RefreshCw className="size-3.5" aria-hidden /> Tentar de novo
          </Botao>
        </div>
      )}

      {estado.fase === "pronto" && pronto && (
        <p className="mb-2 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5 text-[11px] text-foreground">
          Cena pré-montada: relevo LiDAR da Prefeitura só com o chão, prédios do OpenStreetMap com
          altura medida e ruas desenhadas do mapa. Nada é buscado ao vivo. Fonte: {pronto.fonte}.
        </p>
      )}

      {estado.fase === "pronto" && (
        <dl className="space-y-1 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Edificações</dt>
            <dd className="numero">{estado.resumo.predios}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">…com altura medida</dt>
            <dd className="numero">
              {estado.resumo.prediosComAlturaMedida} (
              {pct(estado.resumo.prediosComAlturaMedida, estado.resumo.predios)})
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Mais alto</dt>
            <dd className="numero">{estado.resumo.maisAltoM.toFixed(0)} m</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Vias dirigíveis</dt>
            <dd className="numero">
              {estado.resumo.viasDirigiveis} de {estado.resumo.vias}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Árvores</dt>
            <dd className="numero">
              {estado.resumo.arvores}
              {estado.resumo.arvores > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  ({estado.resumo.arvoresMapeadas} mapeadas)
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">…com pavimento mapeado</dt>
            <dd className="numero">
              {estado.resumo.viasComSuperficie} (
              {pct(estado.resumo.viasComSuperficie, estado.resumo.vias)})
            </dd>
          </div>
          <p className="pt-1 text-muted-foreground">
            Prédio sem altura medida entra na cena mais escuro; via sem pavimento mapeado mantém o
            atrito do terreno; árvore espalhada dentro de parque sai em verde mais apagado que a que
            o OpenStreetMap marcou uma a uma. Nenhum dos três vira número inventado.
          </p>
        </dl>
      )}

      <p className="mt-2 text-[10px] text-muted-foreground">
        Para testar uma rua, cadastre a unidade pela coordenada em <strong>/fazendas</strong> — o
        caminho sem CAR — e selecione-a acima. O quarteirão vem sozinho, em maquete: chão plano,
        prédio e rua em cinza, forma dada pela sombra. Fonte: Overpass API / OpenStreetMap (ODbL),
        sem chave e sem cadastro.
      </p>
    </Painel>
  );
}
