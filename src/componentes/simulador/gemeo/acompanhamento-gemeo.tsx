import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Crosshair, MapPin, Route as RotaIcone, X } from "lucide-react";
import { useCatalogo, useEstado } from "@/app/estado";
import { Painel, Botao, tempoRelativo } from "@/componentes/comuns";
import { montarFrotaGemeo } from "@/simulador/gemeo/frota";
import type { RotaSegura } from "@/dominio/campo3d/solo";
import { useCenarioDaUnidade } from "./use-cenario-unidade";

// O three.js não roda no SSR e é pesado: carrega só no cliente, sob demanda.
const TelaGemeo = lazy(() => import("./tela-gemeo").then((m) => ({ default: m.TelaGemeo })));

/**
 * A janela do gêmeo digital dentro da ficha do equipamento.
 *
 * É a MESMA cena do /gemeo — mesmo terreno, mesma frota, mesma câmera — só
 * que nascida já travada numa máquina: o operador clicou nela no campo, a
 * ficha abriu, e a máquina continua à vista, andando conforme os pacotes
 * chegam, enquanto ele lê o score, o histórico e a telemetria ao lado. O
 * terreno vem do carregador compartilhado (`use-cenario-unidade.ts`), então
 * chegar aqui pelo /gemeo não baixa nada de novo.
 *
 * Mesma regra de honestidade da tela grande: máquina sem posição medida não
 * é desenhada — a janela diz por quê, e não inventa um ponto.
 */
export function AcompanhamentoGemeo({
  equipamentoId,
  fazendaId,
  aoFechar,
}: {
  equipamentoId: string;
  fazendaId: string;
  aoFechar: () => void;
}) {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const { cenaPronta, versaoCamadas } = useCenarioDaUnidade(fazendaId);
  const [rota, setRota] = useState<RotaSegura | null>(null);

  // A frota inteira da unidade, como no /gemeo: as outras máquinas ficam
  // visíveis em volta da seguida. Recalculada a cada emissão do motor — é
  // assim que cada pacote novo vira uma pose nova, sem polling.
  const frota = useMemo(
    () =>
      montarFrotaGemeo({
        fazendaId,
        fazendas: catalogo.FAZENDAS,
        equipamentos: catalogo.EQUIPAMENTOS,
        estados: estado.estados,
        centro: cenaPronta?.centro ?? null,
      }),
    // `versaoCamadas` sobe a cada troca de grade: "fora do campo" depende do LADO vivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      fazendaId,
      catalogo.FAZENDAS,
      catalogo.EQUIPAMENTOS,
      estado.estados,
      versaoCamadas,
      cenaPronta,
    ],
  );
  const maquina = frota.comPosicao.find((m) => m.equipamentoId === equipamentoId) ?? null;
  const semPosicao = frota.semPosicao.find((e) => e.equipamentoId === equipamentoId) ?? null;

  // Hora da cena: a do último pacote desta máquina — o sol fica onde estava
  // quando a telemetria foi medida. Só no cliente, por causa da hidratação.
  const [hora, setHora] = useState(12);
  const medidoEm = maquina?.medidoEm;
  useEffect(() => {
    const d = medidoEm ? new Date(medidoEm) : new Date();
    setHora(d.getHours() + d.getMinutes() / 60);
  }, [medidoEm]);

  return (
    <Painel
      titulo={
        <span className="flex items-center gap-1.5">
          <Crosshair className="size-3.5 text-primary" aria-hidden />
          Gêmeo digital · seguindo
        </span>
      }
      acoes={
        <div className="flex items-center gap-2">
          <Link to="/gemeo" className="text-[11px] text-primary hover:underline">
            abrir a frota inteira
          </Link>
          <Botao variante="fantasma" tamanho="sm" onClick={aoFechar} titulo="Fechar a janela 3D">
            <X className="size-3.5" aria-hidden />
          </Botao>
        </div>
      }
      semCorpo
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-linha bg-superficie">
        {maquina ? (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Carregando o motor 3D…
              </div>
            }
          >
            <TelaGemeo
              maquinas={frota.comPosicao}
              seguindo={equipamentoId}
              hora={hora}
              enquadrarEm={0}
              aoRota={setRota}
            >
              <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-painel/80 px-2 py-0.5 text-[10px] text-muted-foreground">
                arrastar gira em volta · roda aproxima · a câmera segue a máquina
              </div>
              {rota && (
                <div className="pointer-events-none absolute left-2 top-2 rounded bg-painel/85 px-2 py-1 text-[10px] text-foreground">
                  <span className="flex items-center gap-1 font-medium">
                    <RotaIcone className="size-3 text-[#d9a010]" aria-hidden />
                    Rota segura até a sede
                  </span>
                  {rota.bloqueada ? (
                    <span className="text-risco-critico">sem caminho fora de zona não-vai</span>
                  ) : (
                    <span className="numero text-muted-foreground">
                      {rota.comprimentoM.toFixed(0)} m
                      {rota.emAtencaoM > 0
                        ? ` · ${rota.emAtencaoM.toFixed(0)} m em atenção`
                        : " · só por área livre"}
                    </span>
                  )}
                </div>
              )}
            </TelaGemeo>
          </Suspense>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-5 text-center">
            <p className="text-xs font-medium text-foreground">Sem posição medida para desenhar</p>
            <p className="text-[11px] text-muted-foreground">
              {semPosicao?.detalhe ??
                "Esta máquina não está na frota da unidade, ou o catálogo ainda está carregando."}
            </p>
          </div>
        )}
      </div>

      {maquina && (
        <div className="painel-corpo">
          <dl className="grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="text-muted-foreground">Velocidade</dt>
              <dd className="numero text-foreground">{maquina.velocidadeKmh.toFixed(1)} km/h</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Campo (x, z)</dt>
              <dd className="numero text-foreground">
                {maquina.x.toFixed(0)}, {maquina.z.toFixed(0)} m
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Medido</dt>
              <dd className="text-foreground">{tempoRelativo(maquina.medidoEm)}</dd>
            </div>
          </dl>
          <p className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span className="numero">
              {maquina.lat.toFixed(5)}, {maquina.lon.toFixed(5)}
            </span>
            <span className="ml-auto">
              {!maquina.online ? (
                <span className="selo selo-degradado">sem contato</span>
              ) : maquina.simulado ? (
                <span className="selo selo-simulado">simulado</span>
              ) : (
                <span className="selo selo-baixo">real</span>
              )}
            </span>
          </p>
          {maquina.foraDoCampo && (
            <p className="mt-1.5 text-[10px] text-risco-alto">
              Coordenada fora do campo modelado: a máquina é desenhada na borda, não no ponto real.
            </p>
          )}
          <p className="mt-2 text-[10px] text-muted-foreground">
            A mesma cena do gêmeo digital, travada nesta máquina: a cada pacote que chega ela anda
            para o ponto medido. Entre um pacote e o seguinte o movimento é suavizado só para não
            piscar — o dado é o pacote, não o caminho desenhado.
          </p>
        </div>
      )}
    </Painel>
  );
}
