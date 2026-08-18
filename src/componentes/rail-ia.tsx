import { Link } from "@tanstack/react-router";
import { Check, X, TrendingUp, Layers, ShieldQuestion } from "lucide-react";
import { useEstado, useMotor } from "@/app/estado";
import { catalogo } from "@/dominio/motor";
import { Painel, Vazio, Botao, tempoRelativo } from "./comuns";
import { SeloDegradado } from "./selos";
import type { AcaoIA } from "@/dominio/tipos";

const ICONE: Record<AcaoIA["tipo"], typeof Check> = {
  priorizacao: Layers,
  deterioracao: TrendingUp,
  agrupamento: Layers,
  recomendacao: Check,
  falso_positivo: ShieldQuestion,
  resumo: Layers,
};

/** Rail lateral direito: insight da IA, resumo e ações sugeridas (US-I1..I5). */
export function RailIA({ equipamentoId, limite = 6 }: { equipamentoId?: string; limite?: number }) {
  const estado = useEstado();
  const motor = useMotor();
  const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
  const idsEscopo = new Set(
    catalogo.EQUIPAMENTOS.filter((e) => permitidas.includes(e.fazendaId)).map((e) => e.id),
  );

  const acoes = estado.acoesIA
    .filter((a) =>
      equipamentoId
        ? a.equipamentoId === equipamentoId
        : !a.equipamentoId || idsEscopo.has(a.equipamentoId),
    )
    .filter((a) => a.estado === "pendente")
    .slice(0, limite);

  const resumo = estado.resumoIA;

  return (
    <>
      <Painel titulo="O que merece atenção agora">
        {resumo ? (
          <>
            <p className="text-sm font-medium">{resumo.titulo}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {resumo.operacional}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="selo selo-neutro">
                confiança {(resumo.confianca * 100).toFixed(0)}%
              </span>
              <span className="selo selo-neutro numero">{resumo.versaoLogica}</span>
              {resumo.degradado && (
                <SeloDegradado motivo="Parte das avaliações usa fonte ambiental degradada" />
              )}
            </div>
            {resumo.destaques.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-linha pt-3 text-[11px] text-muted-foreground">
                {resumo.destaques.slice(0, 6).map((d, i) => (
                  <li key={i} className="truncate">
                    • {d}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Aguardando o primeiro ciclo de telemetria.
          </p>
        )}
      </Painel>

      <Painel
        titulo="Ações sugeridas"
        semCorpo
        acoes={
          <Link to="/ia/inbox" className="selo selo-ia">
            Abrir inbox
          </Link>
        }
      >
        {acoes.length === 0 ? (
          <Vazio
            titulo="Nenhuma ação pendente"
            descricao="A IA não identificou intervenção necessária neste escopo. Ações já decididas ficam registradas na auditoria."
          />
        ) : (
          <div className="divide-y divide-linha/60">
            {acoes.map((a) => {
              const Icone = ICONE[a.tipo];
              const eq = catalogo.EQUIPAMENTOS.find((x) => x.id === a.equipamentoId);
              return (
                <article key={a.id} className="px-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <Icone className="mt-0.5 size-3.5 shrink-0 text-ia" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-xs font-medium leading-snug">{a.titulo}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {a.justificativa}
                      </p>
                      <p className="mt-1 text-[11px] text-ia">{a.acaoSugerida}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="selo selo-neutro">
                          conf. {(a.confianca * 100).toFixed(0)}%
                        </span>
                        {eq && <span className="selo selo-neutro">{eq.nome}</span>}
                        {a.degradado && <SeloDegradado />}
                      </div>
                      <div className="mt-2 flex gap-1.5">
                        <Botao
                          tamanho="sm"
                          variante="ia"
                          onClick={() => motor?.decidirAcaoIA(a.id, "aceita")}
                        >
                          <Check className="size-3" /> Aceitar
                        </Botao>
                        <Botao
                          tamanho="sm"
                          variante="fantasma"
                          onClick={() => motor?.decidirAcaoIA(a.id, "rejeitada")}
                        >
                          <X className="size-3" /> Rejeitar
                        </Botao>
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {tempoRelativo(a.criadoEm)} · decisão registrada em auditoria
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Painel>
    </>
  );
}
