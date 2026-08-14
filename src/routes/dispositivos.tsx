import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";
import { useEstado } from "@/app/estado";
import { catalogo } from "@/dominio/motor";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, KPI, Botao, Vazio, baixarCSV, tempoRelativo, dataHora } from "@/componentes/comuns";
import { SeloOnline } from "@/componentes/selos";
import { listarDispositivos, listarTelemetriaReal, alternarDispositivo } from "@/lib/admin.functions";

export const Route = createFileRoute("/dispositivos")({
  head: () => ({
    meta: [
      { title: "Dispositivos de campo · Agro Risco" },
      { name: "description", content: "Inventário do parque embarcado: rastreadores ESP32 provisionados, firmware, intervalo de reporte, último contato e telemetria física recebida." },
      { property: "og:title", content: "Dispositivos de campo · Agro Risco" },
      { property: "og:description", content: "Diagnóstico do hardware instalado nos tratores e da telemetria realmente recebida." },
    ],
  }),
  component: Dispositivos,
});

type Dispositivo = Awaited<ReturnType<typeof listarDispositivos>>[number];
type Evento = Awaited<ReturnType<typeof listarTelemetriaReal>>[number];

function Dispositivos() {
  const estado = useEstado();
  const [reais, setReais] = useState<Dispositivo[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const carregar = async () => {
    setCarregando(true);
    try {
      const [d, t] = await Promise.all([listarDispositivos(), listarTelemetriaReal({ data: { limite: 60 } })]);
      setReais(d);
      setEventos(t);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao consultar o backend.");
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    void carregar();
    const t = setInterval(() => void carregar(), 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ativos = reais.filter((d) => d.ativo).length;
  const comContato = reais.filter((d) => d.ultimo_contato).length;

  return (
    <Shell>
      <Cabecalho
        titulo="Dispositivos de campo"
        descricao="Os dispositivos abaixo são os rastreadores físicos provisionados no backend. Enquanto nenhum hardware estiver enviando pacotes, a plataforma continua operando com o parque simulado, sempre identificado como tal."
        acoes={
          <Botao tamanho="sm" onClick={() => void carregar()} disabled={carregando}>
            <RefreshCw className={`size-3.5 ${carregando ? "animate-spin" : ""}`} aria-hidden /> Atualizar
          </Botao>
        }
      />

      {erro && (
        <p className="mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
          {erro} — faça login com uma conta da plataforma para consultar o parque físico.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI rotulo="Dispositivos provisionados" valor={reais.length} icone={<Cpu className="size-4 text-muted-foreground" />} />
        <KPI rotulo="Ativos" valor={ativos} tom="baixo" detalhe="Autorizados a ingerir telemetria" />
        <KPI rotulo="Já reportaram" valor={comContato} tom={comContato ? "baixo" : "moderado"} detalhe="Pelo menos um pacote recebido" />
        <KPI rotulo="Pacotes físicos" valor={eventos.length} tom="ia" detalhe="Últimos eventos armazenados" />
      </div>

      <div className="mt-4">
        <Painel titulo="Parque físico provisionado" semCorpo>
          {reais.length === 0 ? (
            <Vazio
              titulo="Nenhum rastreador provisionado ainda"
              descricao="Cadastre o primeiro dispositivo na tela de Provisionamento para liberar o teste físico em campo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Device ID</th>
                    <th className="px-3 py-2">Apelido</th>
                    <th className="px-3 py-2">Equipamento</th>
                    <th className="px-3 py-2">Firmware</th>
                    <th className="px-3 py-2">Reporte</th>
                    <th className="px-3 py-2">Último contato</th>
                    <th className="px-3 py-2">Bateria</th>
                    <th className="px-3 py-2">Estado</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha/60">
                  {reais.map((d) => (
                    <tr key={d.id}>
                      <td className="numero px-3 py-2 text-xs">{d.device_id}</td>
                      <td className="px-3 py-2 text-xs">{d.apelido || "—"}</td>
                      <td className="px-3 py-2 text-xs">
                        {catalogo.EQUIPAMENTOS.find((e) => e.id === d.equipamento_id)?.nome ?? d.equipamento_id ?? "—"}
                      </td>
                      <td className="numero px-3 py-2 text-xs">{d.firmware}</td>
                      <td className="numero px-3 py-2 text-xs">{d.intervalo_reporte_s}s</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {d.ultimo_contato ? tempoRelativo(d.ultimo_contato) : "nunca"}
                      </td>
                      <td className="numero px-3 py-2 text-xs">{d.ultima_bateria_v ? `${Number(d.ultima_bateria_v).toFixed(2)} V` : "—"}</td>
                      <td className="px-3 py-2"><span className={`selo ${d.ativo ? "selo-baixo" : "selo-neutro"}`}>{d.ativo ? "ativo" : "inativo"}</span></td>
                      <td className="px-3 py-2 text-right">
                        <Botao
                          tamanho="sm"
                          variante={d.ativo ? "perigo" : "secundario"}
                          onClick={async () => {
                            await alternarDispositivo({ data: { deviceId: d.device_id, ativo: !d.ativo } });
                            void carregar();
                          }}
                        >
                          {d.ativo ? "Desativar" : "Ativar"}
                        </Botao>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>
      </div>

      <div className="mt-4">
        <Painel
          titulo="Telemetria física recebida"
          semCorpo
          acoes={
            eventos.length > 0 && (
              <Botao
                tamanho="sm"
                onClick={() =>
                  baixarCSV("telemetria-fisica.csv", eventos.map((e) => ({
                    recebido_em: e.recebido_em, device_id: e.device_id, lat: e.lat, lon: e.lon,
                    velocidade_kmh: e.velocidade_kmh, satelites: e.satelites, impacto_g: e.pico_impacto_g,
                    temperatura_motor_c: e.temperatura_motor_c, pressao_bar: e.pressao_bar,
                    inclinacao_graus: e.inclinacao_graus, vibracao_g: e.vibracao_g,
                    temperatura_ambiente_c: e.temperatura_ambiente_c, umidade_ar_pct: e.umidade_ar_pct,
                    rpm_motor: e.rpm_motor, carga_motor_pct: e.carga_motor_pct,
                    nivel_combustivel_pct: e.nivel_combustivel_pct, horas_motor: e.horas_motor,
                    codigo_falha_can: e.codigo_falha_can, bateria_v: e.bateria_v,
                    score: e.score, score_ambiental: e.score_ambiental, score_mecanico: e.score_mecanico,
                    score_dispositivo: e.score_dispositivo, faixa: e.faixa,
                  })))
                }
              >
                Exportar
              </Botao>
            )
          }
        >
          {eventos.length === 0 ? (
            <Vazio
              titulo="Nenhum pacote físico recebido"
              descricao="Assim que um ESP32 provisionado enviar telemetria para /api/public/telemetria, os pacotes aparecem aqui em tempo quase real."
            />
          ) : (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 border-b border-linha bg-painel text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Recebido</th>
                    <th className="px-3 py-2">Dispositivo</th>
                    <th className="px-3 py-2">Posição</th>
                    <th className="px-3 py-2">Vel.</th>
                    <th className="px-3 py-2" title="Temperatura do motor (DS18B20)">Motor</th>
                    <th className="px-3 py-2" title="Pressão hidráulica/óleo">Pressão</th>
                    <th className="px-3 py-2" title="Inclinação do chassi (MPU6050)">Inclin.</th>
                    <th className="px-3 py-2" title="Vibração do chassi (MPU6050)">Vibr.</th>
                    <th className="px-3 py-2" title="Rotação do motor lida do barramento CAN">RPM</th>
                    <th className="px-3 py-2" title="Código de falha da ECU">DTC</th>
                    <th className="px-3 py-2" title="Score final · ambiental / mecânico">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha/60">
                  {eventos.map((e) => (
                    <tr key={e.id}>
                      <td className="numero px-3 py-1.5 text-xs text-muted-foreground">{dataHora(e.recebido_em)}</td>
                      <td className="numero px-3 py-1.5 text-xs">{e.device_id}</td>
                      <td className="numero px-3 py-1.5 text-xs">
                        {e.lat != null && e.lon != null ? `${Number(e.lat).toFixed(5)}, ${Number(e.lon).toFixed(5)}` : "sem fix"}
                        {e.posicao_fallback && <span className="ml-1 selo selo-simulado">fallback</span>}
                      </td>
                      <td className="numero px-3 py-1.5 text-xs">{e.velocidade_kmh ?? "—"}</td>
                      <td className={`numero px-3 py-1.5 text-xs ${Number(e.temperatura_motor_c) > 100 ? "text-risco-critico" : Number(e.temperatura_motor_c) > 95 ? "text-risco-alto" : ""}`}>
                        {e.temperatura_motor_c != null ? `${Number(e.temperatura_motor_c).toFixed(1)} °C` : "—"}
                      </td>
                      <td className={`numero px-3 py-1.5 text-xs ${e.pressao_bar != null && Number(e.pressao_bar) < 2.5 ? "text-risco-critico" : ""}`}>
                        {e.pressao_bar != null ? `${Number(e.pressao_bar).toFixed(1)} bar` : "—"}
                      </td>
                      <td className={`numero px-3 py-1.5 text-xs ${Math.abs(Number(e.inclinacao_graus)) > 20 ? "text-risco-critico" : Math.abs(Number(e.inclinacao_graus)) > 12 ? "text-risco-alto" : ""}`}>
                        {e.inclinacao_graus != null ? `${Number(e.inclinacao_graus).toFixed(0)}°` : "—"}
                      </td>
                      <td className="numero px-3 py-1.5 text-xs">{e.vibracao_g != null ? `${Number(e.vibracao_g).toFixed(2)} g` : "—"}</td>
                      <td className="numero px-3 py-1.5 text-xs">{e.rpm_motor ?? "—"}</td>
                      <td className="numero px-3 py-1.5 text-xs">
                        {e.codigo_falha_can ? <span className="selo selo-critico">{e.codigo_falha_can}</span> : "—"}
                      </td>
                      <td className="numero px-3 py-1.5 text-xs">
                        {e.score ?? "—"}
                        {e.score_mecanico != null && (
                          <span className="ml-1 text-[10px] text-muted-foreground">
                            ({Number(e.score_ambiental ?? 0).toFixed(0)}/{Number(e.score_mecanico).toFixed(0)})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>
      </div>

      <div className="mt-4">
        <Painel titulo="Parque simulado (demonstração)" semCorpo>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-linha text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Dispositivo</th>
                  <th className="px-3 py-2">Equipamento</th>
                  <th className="px-3 py-2">Hardware</th>
                  <th className="px-3 py-2">Firmware</th>
                  <th className="px-3 py-2">Conexão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha/60">
                {catalogo.DISPOSITIVOS.map((d) => {
                  const eq = catalogo.EQUIPAMENTOS.find((e) => e.dispositivoId === d.id);
                  const st = estado.estados.find((s) => s.equipamentoId === eq?.id);
                  return (
                    <tr key={d.id}>
                      <td className="numero px-3 py-1.5 text-xs">{d.deviceId}</td>
                      <td className="px-3 py-1.5 text-xs">{eq?.nome ?? "—"}</td>
                      <td className="px-3 py-1.5 text-xs text-muted-foreground">{d.modeloHardware}</td>
                      <td className="numero px-3 py-1.5 text-xs">{d.firmware}</td>
                      <td className="px-3 py-1.5">{st ? <SeloOnline online={st.online} /> : <span className="selo selo-neutro">sem dado</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Painel>
      </div>
    </Shell>
  );
}
