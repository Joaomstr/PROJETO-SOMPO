import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Boxes, Cpu, Radio, RefreshCw, Signal } from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { KPI, Painel, Vazio, Botao, dataHora, tempoRelativo } from "@/componentes/comuns";
import { SeloOrigem, SeloRisco } from "@/componentes/selos";

export const Route = createFileRoute("/simulacao")({
  head: () => ({
    meta: [
      { title: "Ingestão de telemetria · Agro Risco" },
      {
        name: "description",
        content:
          "Acompanhe os pacotes recebidos de cada rastreador, a origem de cada um (campo ou simulador) e a saúde da ingestão em tempo real.",
      },
      { property: "og:title", content: "Ingestão de telemetria · Agro Risco" },
      {
        property: "og:description",
        content: "Monitor da ingestão real de telemetria da frota agrícola.",
      },
    ],
  }),
  component: Ingestao,
});

function Ingestao() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();

  const porDispositivo = useMemo(() => {
    return catalogo.DISPOSITIVOS.map((d) => {
      const est = estado.estados.find((e) => e.deviceId === d.deviceId);
      const pacotes = estado.telemetriaRecente.filter((t) => t.deviceId === d.deviceId);
      const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === d.equipamentoId);
      return { dispositivo: d, estado: est, pacotes, equipamento: eq };
    });
  }, [catalogo.DISPOSITIVOS, catalogo.EQUIPAMENTOS, estado.estados, estado.telemetriaRecente]);

  const reportando = porDispositivo.filter((x) => x.estado?.online).length;
  const simulados = estado.telemetriaRecente.filter((t) => t.simulado).length;
  const reais = estado.telemetriaRecente.length - simulados;

  return (
    <Shell>
      <Cabecalho
        titulo="Ingestão de telemetria"
        descricao="O que cada rastreador provisionado está entregando ao endpoint público. Pacotes com perfil diferente de 'physical' — inclusive os do simulador 3D — entram marcados como simulados e nunca se confundem com dado de campo."
        acoes={
          <>
            <Botao
              tamanho="sm"
              onClick={() => void motor?.carregarTudo()}
              disabled={estado.carregando}
            >
              <RefreshCw className="size-3.5" aria-hidden /> Atualizar
            </Botao>
            <Link to="/campo-3d" className="selo selo-neutro">
              <Boxes className="size-3" aria-hidden /> Abrir simulador 3D
            </Link>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KPI
          rotulo="Dispositivos provisionados"
          valor={catalogo.DISPOSITIVOS.length}
          icone={<Cpu className="size-4 text-muted-foreground" />}
          detalhe="Com token emitido"
        />
        <KPI
          rotulo="Reportando agora"
          valor={reportando}
          tom={reportando ? "baixo" : "moderado"}
          icone={<Signal className="size-4 text-muted-foreground" />}
          detalhe="Dentro da janela esperada"
        />
        <KPI
          rotulo="Pacotes reais recentes"
          valor={reais}
          tom="baixo"
          icone={<Radio className="size-4 text-muted-foreground" />}
          detalhe="perfil physical"
        />
        <KPI
          rotulo="Pacotes simulados"
          valor={simulados}
          tom={simulados ? "moderado" : "baixo"}
          icone={<Boxes className="size-4 text-muted-foreground" />}
          detalhe="simulador 3D / bancada"
        />
      </div>

      <Painel titulo="Rastreadores e último contato" semCorpo className="mb-4">
        {porDispositivo.length === 0 ? (
          <Vazio
            titulo="Nenhum rastreador provisionado"
            descricao="Cada rastreador recebe um deviceId e um token próprios. Sem isso, o endpoint público recusa qualquer pacote — é o que impede terceiros de injetar telemetria."
            acao={
              <Link to="/provisionamento" className="selo selo-neutro">
                Provisionar rastreador
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Device ID</th>
                  <th>Equipamento</th>
                  <th>Firmware</th>
                  <th>Intervalo</th>
                  <th>Último contato</th>
                  <th>Pacotes</th>
                  <th>Origem</th>
                  <th>Risco</th>
                </tr>
              </thead>
              <tbody>
                {porDispositivo.map(({ dispositivo: d, estado: est, pacotes, equipamento }) => (
                  <tr key={d.deviceId}>
                    <td className="numero">{d.deviceId}</td>
                    <td>
                      {equipamento?.nome ?? <span className="selo selo-moderado">sem vínculo</span>}
                    </td>
                    <td className="numero text-muted-foreground">{d.firmware}</td>
                    <td className="numero text-muted-foreground">{d.intervaloReporteS}s</td>
                    <td
                      className="whitespace-nowrap"
                      title={d.ultimoContato ? dataHora(d.ultimoContato) : undefined}
                    >
                      {d.ultimoContato ? (
                        <span className={est?.online ? "text-risco-baixo" : "text-risco-moderado"}>
                          {tempoRelativo(d.ultimoContato)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">aguardando 1º pacote</span>
                      )}
                    </td>
                    <td className="numero">{pacotes.length}</td>
                    <td>{est ? <SeloOrigem origem={est.telemetria.origem} /> : <span>—</span>}</td>
                    <td>
                      {est ? (
                        <SeloRisco faixa={est.avaliacao.faixa} score={est.avaliacao.score} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>

      <Painel titulo="Últimos pacotes recebidos" semCorpo>
        {estado.telemetriaRecente.length === 0 ? (
          <Vazio
            titulo="Nenhum pacote ainda"
            descricao="Ligue a placa em campo ou dirija o trator no simulador 3D com o envio ativado. Cada pacote é avaliado no servidor e aparece aqui em tempo real."
            acao={
              <Link to="/campo-3d" className="selo selo-neutro">
                Abrir simulador 3D
              </Link>
            }
          />
        ) : (
          <div className="max-h-[420px] overflow-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Recebido</th>
                  <th>Device</th>
                  <th>Posição</th>
                  <th>Vel.</th>
                  <th>Impacto</th>
                  <th>Fix</th>
                  <th>Origem</th>
                </tr>
              </thead>
              <tbody>
                {estado.telemetriaRecente.slice(0, 60).map((t) => (
                  <tr key={t.id} className={t.simulado ? "faixa-simulada" : undefined}>
                    <td
                      className="whitespace-nowrap text-muted-foreground"
                      title={dataHora(t.timestamp)}
                    >
                      {tempoRelativo(t.timestamp)}
                    </td>
                    <td className="numero">{t.deviceId}</td>
                    <td className="numero text-muted-foreground">
                      {t.lat.toFixed(5)}, {t.lon.toFixed(5)}
                    </td>
                    <td className="numero">{t.velocidadeKmh.toFixed(1)} km/h</td>
                    <td className="numero">{t.picoImpactoG.toFixed(2)} g</td>
                    <td>
                      {t.fixValido ? (
                        <span className="selo selo-baixo">ok</span>
                      ) : (
                        <span className="selo selo-moderado">sem fix</span>
                      )}
                    </td>
                    <td>
                      <SeloOrigem origem={t.origem} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </Shell>
  );
}
