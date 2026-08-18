import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Play, Pause, RotateCcw, Radar } from "lucide-react";
import { useEstado, useMotor, useEscopo } from "@/app/estado";
import { catalogo } from "@/dominio/motor";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Botao, Campo, dataHora } from "@/componentes/comuns";
import { SeloRisco, SeloSimulado } from "@/componentes/selos";
import { pacoteOsmAnd } from "@/dominio/simulador";
import type { CenarioId, ModoOperacao } from "@/dominio/tipos";

export const Route = createFileRoute("/simulacao")({
  head: () => ({
    meta: [
      { title: "Central de simulação · Agro Risco" },
      {
        name: "description",
        content:
          "Injete cenários de campo — chuva forte, aproximação de água, perda de GPS, impacto anômalo — e observe a reação do motor de risco em tempo real.",
      },
      { property: "og:title", content: "Central de simulação · Agro Risco" },
      {
        property: "og:description",
        content: "Banco de cenários controlados para demonstração e teste do motor de risco.",
      },
    ],
  }),
  component: Simulacao,
});

function Simulacao() {
  const estado = useEstado();
  const motor = useMotor();
  const { equipamentos, fazendaId } = useEscopo();
  const [alvo, setAlvo] = useState<string>(equipamentos[0]?.id ?? "");
  const [cenario, setCenario] = useState<CenarioId>("chuva_forte");

  const alvoEstado = estado.estados.find((e) => e.equipamentoId === alvo);
  const pacote = alvoEstado ? pacoteOsmAnd(alvoEstado.telemetria) : null;

  return (
    <Shell>
      <Cabecalho
        titulo="Central de simulação"
        descricao="O simulador emula o firmware do ESP32: mesma cadência de reporte, mesmo formato de pacote OsmAnd e os mesmos modos de falha (perda de fix, fallback de posição, queda de tensão). Tudo produzido aqui é marcado como sintético."
        acoes={
          <>
            <SeloSimulado />
            <Botao tamanho="sm" onClick={() => motor?.pausar(estado.rodando)}>
              {estado.rodando ? (
                <>
                  <Pause className="size-3.5" aria-hidden /> Pausar relógio
                </>
              ) : (
                <>
                  <Play className="size-3.5" aria-hidden /> Retomar
                </>
              )}
            </Botao>
            <Botao tamanho="sm" variante="perigo" onClick={() => motor?.resetar()}>
              <RotateCcw className="size-3.5" aria-hidden /> Reiniciar simulação
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI
          rotulo="Ciclo atual"
          valor={estado.tick}
          icone={<Radar className="size-4 text-muted-foreground" />}
          detalhe={estado.rodando ? "avançando a cada 6 s" : "pausado"}
        />
        <KPI
          rotulo="Modo de operação"
          valor={estado.modo}
          tom={estado.modo === "real" ? "baixo" : "moderado"}
          detalhe="Define a origem declarada dos dados"
        />
        <KPI
          rotulo="Cenários ativos"
          valor={estado.cenariosAtivos.length}
          tom="ia"
          detalhe={estado.cenariosAtivos.join(", ") || "nenhum"}
        />
        <KPI
          rotulo="Pacotes recentes"
          valor={estado.telemetriaRecente.length}
          detalhe="Buffer de telemetria em memória"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Painel titulo="Modo de operação da plataforma">
          <div className="flex flex-wrap gap-1.5">
            {(["simulado", "hibrido", "real"] as ModoOperacao[]).map((m) => (
              <button
                key={m}
                onClick={() => motor?.definirModo(m)}
                className={`selo ${estado.modo === m ? "selo-ia" : "selo-neutro"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Simulado:</span> nenhuma telemetria
            física; tudo gerado localmente.{" "}
            <span className="font-medium text-foreground">Híbrido:</span> dispositivos reais
            provisionados convivem com máquinas simuladas.{" "}
            <span className="font-medium text-foreground">Real:</span> apenas pacotes recebidos em
            /api/public/telemetria são considerados.
          </p>
        </Painel>

        <Painel titulo="Aplicar cenário em massa">
          <p className="mb-2 text-xs text-muted-foreground">
            Aplica o cenário a todos os equipamentos da unidade selecionada. Ideal para demonstração
            ao vivo.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {catalogo.CENARIOS.map((c) => (
              <button
                key={c.id}
                onClick={() => motor?.aplicarCenarioEmMassa(c.id, fazendaId)}
                className="selo selo-neutro"
                title={c.descricao}
              >
                {c.nome}
              </button>
            ))}
          </div>
        </Painel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Painel titulo="Injetar cenário em um equipamento" className="lg:col-span-2">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-xs text-muted-foreground">
              Equipamento
              <select
                value={alvo}
                onChange={(e) => setAlvo(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground"
              >
                {equipamentos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted-foreground">
              Cenário
              <select
                value={cenario}
                onChange={(e) => setCenario(e.target.value as CenarioId)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm text-foreground"
              >
                {catalogo.CENARIOS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {catalogo.CENARIOS.find((c) => c.id === cenario)?.descricao}
          </p>
          <Botao
            className="mt-3"
            variante="primario"
            onClick={() => alvo && motor?.aplicarCenario(alvo, cenario)}
          >
            Injetar cenário
          </Botao>

          {alvoEstado && (
            <div className="mt-4 border-t border-linha pt-3">
              <div className="mb-2 flex items-center gap-2">
                <SeloRisco faixa={alvoEstado.avaliacao.faixa} score={alvoEstado.avaliacao.score} />
                <span className="selo selo-neutro">cenário atual: {alvoEstado.cenario}</span>
              </div>
              <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Campo
                  rotulo="Velocidade"
                  valor={`${alvoEstado.telemetria.velocidadeKmh.toFixed(1)} km/h`}
                  mono
                />
                <Campo rotulo="Satélites" valor={alvoEstado.telemetria.satelites} mono />
                <Campo rotulo="HDOP" valor={alvoEstado.telemetria.hdop.toFixed(1)} mono />
                <Campo
                  rotulo="Impacto"
                  valor={`${alvoEstado.telemetria.picoImpactoG.toFixed(2)} g`}
                  mono
                />
              </dl>
            </div>
          )}
        </Painel>

        <Painel titulo="Pacote OsmAnd equivalente">
          <p className="mb-2 text-[11px] text-muted-foreground">
            É exatamente o payload que o ESP32 envia ao Traccar na porta 5055. Use-o para validar o
            servidor antes do teste físico.
          </p>
          <pre className="numero max-h-64 overflow-auto rounded border border-linha bg-background p-2 text-[11px] leading-relaxed">
            {pacote ? JSON.stringify(pacote, null, 2) : "Selecione um equipamento."}
          </pre>
        </Painel>
      </div>

      <div className="mt-4">
        <Painel titulo="Telemetria recente injetada" semCorpo>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-linha bg-painel text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Quando</th>
                  <th className="px-3 py-2">Dispositivo</th>
                  <th className="px-3 py-2">Posição</th>
                  <th className="px-3 py-2">Vel.</th>
                  <th className="px-3 py-2">Sat.</th>
                  <th className="px-3 py-2">Impacto</th>
                  <th className="px-3 py-2">Origem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha/60">
                {estado.telemetriaRecente.slice(0, 60).map((t) => (
                  <tr key={t.id}>
                    <td className="numero px-3 py-1.5 text-xs text-muted-foreground">
                      {dataHora(t.timestamp)}
                    </td>
                    <td className="numero px-3 py-1.5 text-xs">{t.deviceId}</td>
                    <td className="numero px-3 py-1.5 text-xs">
                      {t.lat.toFixed(5)}, {t.lon.toFixed(5)}
                    </td>
                    <td className="numero px-3 py-1.5 text-xs">{t.velocidadeKmh.toFixed(0)}</td>
                    <td className="numero px-3 py-1.5 text-xs">{t.satelites}</td>
                    <td className="numero px-3 py-1.5 text-xs">{t.picoImpactoG.toFixed(2)} g</td>
                    <td className="px-3 py-1.5">
                      <span className={`selo ${t.simulado ? "selo-simulado" : "selo-baixo"}`}>
                        {t.origem}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>
      </div>
    </Shell>
  );
}
