/**
 * Quarteirão urbano — só o RESUMO de uma cena pré-montada.
 *
 * O produto é maquinário agrícola: a unidade típica é fazenda no meio do mato,
 * onde não há rua nem prédio para mostrar. A única cena urbana que existe é a
 * da Anália Franco, e ela vem pronta de `/public/cenas` (`cena-pronta.ts`): o
 * quarteirão já chega montado com o relevo, sem consulta nenhuma ao vivo.
 *
 * Por isso este painel NÃO busca nada. A busca ao vivo na Overpass, que uma
 * versão anterior fazia para toda unidade selecionada, saiu da tela: em fazenda
 * ela só produzia um "Buscando edificações e vias…" para receber vazio, e no
 * bairro a cena pronta já responde melhor e sem depender de serviço público.
 * O módulo `urbano.busca.ts` continua no repositório para quem precisar montar
 * uma cena nova, mas nenhuma tela o chama.
 *
 * Sem cena pronta, o painel não aparece — a cena é o campo, e o campo não tem
 * quarteirão para resumir.
 */
import { useEffect } from "react";
import { Boxes } from "lucide-react";
import { Painel } from "@/componentes/comuns";
import { definirQuarteirao, resumirQuarteirao, type Quarteirao } from "@/dominio/campo3d/urbano";

export function RecorteUrbano({
  pronto,
}: {
  /**
   * Quarteirão da cena pré-montada, já aplicado por quem carregou a cena. Este
   * painel só resume: não mexe no estado — a cena é dona do quarteirão.
   */
  pronto: Quarteirao | null;
}) {
  // Ao sair da tela o quarteirão vai junto: o estado é global, e sem isto os
  // prédios da cena apareceriam no campo do /campo-3d.
  useEffect(() => () => definirQuarteirao(null), []);

  if (!pronto) return null;
  const resumo = resumirQuarteirao(pronto);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <Painel
      titulo={
        <span className="flex items-center gap-1.5">
          <Boxes className="size-3.5 text-primary" aria-hidden /> Quarteirão urbano
        </span>
      }
    >
      <p className="mb-2 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5 text-[11px] text-foreground">
        Cena pré-montada: relevo LiDAR da Prefeitura só com o chão, prédios do OpenStreetMap com
        altura medida e ruas desenhadas do mapa. Nada é buscado ao vivo. Fonte: {pronto.fonte}.
      </p>

      <dl className="space-y-1 text-[11px]">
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
          <dt className="text-muted-foreground">Árvores</dt>
          <dd className="numero">{resumo.arvores}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">…com pavimento mapeado</dt>
          <dd className="numero">
            {resumo.viasComSuperficie} ({pct(resumo.viasComSuperficie, resumo.vias)})
          </dd>
        </div>
      </dl>
    </Painel>
  );
}
