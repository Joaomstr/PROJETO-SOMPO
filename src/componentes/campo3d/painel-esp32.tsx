import { Cpu, Thermometer, Droplets, Move3d, Gauge, Wifi, WifiOff, Volume2 } from "lucide-react";
import type { EstadoSensores, IdSensor, Ocorrencia } from "@/dominio/campo3d/sensores";
import { LIMIARES_FIRMWARE } from "@/dominio/campo3d/sensores";

/**
 * Painel da SAM-001 — o mesmo diagnóstico que a placa faz a bordo.
 *
 * Mostra os limiares do `config.h` REV J, não os do servidor: são julgamentos
 * diferentes e ambos importam. A placa avisa o condutor pelo buzzer com regras
 * conservadoras e locais; o servidor decide o score vendo clima e geofence.
 */

const SENSORES: Array<{
  id: IdSensor;
  rotulo: string;
  gpio: string;
  icone: typeof Cpu;
  cor: string;
}> = [
  {
    id: "ds18b20",
    rotulo: "DS18B20 · motor",
    gpio: "GPIO4 · J1",
    icone: Thermometer,
    cor: "#f97316",
  },
  { id: "dht22", rotulo: "DHT22 · ambiente", gpio: "GPIO23 · J3", icone: Droplets, cor: "#38bdf8" },
  {
    id: "mpu6050",
    rotulo: "MPU6050 · chassi",
    gpio: "GPIO21/22 · J2",
    icone: Move3d,
    cor: "#a78bfa",
  },
  { id: "pressao", rotulo: "Pressão 0–10 bar", gpio: "GPIO34 · J5", icone: Gauge, cor: "#fbbf24" },
  { id: "wifi", rotulo: "Wi-Fi", gpio: "ESP32", icone: Wifi, cor: "#22d3ee" },
];

function Led({ ligado, cor, rotulo }: { ligado: boolean; cor: string; rotulo: string }) {
  return (
    <div className="flex flex-col items-center gap-1" title={rotulo}>
      <span
        className="size-3 rounded-full transition-all"
        style={{
          background: ligado ? cor : "#1f2937",
          boxShadow: ligado ? `0 0 8px 2px ${cor}` : "none",
          border: `1px solid ${ligado ? cor : "#374151"}`,
        }}
      />
      <span className="text-[8px] uppercase tracking-wide text-muted-foreground">{rotulo}</span>
    </div>
  );
}

export function PainelESP32({
  sensores,
  ocorrencias,
  semWifi,
  alertaDispositivo,
  transmitindo,
  pacotesEnviados,
}: {
  sensores: EstadoSensores;
  ocorrencias: Ocorrencia[];
  semWifi: boolean;
  alertaDispositivo: boolean;
  transmitindo: boolean;
  pacotesEnviados: number;
}) {
  const acionados = new Set(ocorrencias.map((o) => o.sensor));
  // Alarme disparado só porque o limiar do firmware está abaixo da faixa normal
  // de trabalho do motor — não porque exista risco. Vale avisar, não esconder.
  const limiarBaixoDemais =
    sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC && sensores.temperaturaMotorC < 95;

  const valorDe = (id: IdSensor): { texto: string; alerta: boolean } => {
    switch (id) {
      case "ds18b20":
        return {
          texto: `${sensores.temperaturaMotorC.toFixed(1)} °C`,
          alerta: sensores.temperaturaMotorC >= LIMIARES_FIRMWARE.temperaturaC,
        };
      case "dht22":
        return {
          texto: `${sensores.temperaturaArC.toFixed(1)} °C · ${sensores.umidadePct.toFixed(0)} %`,
          alerta: sensores.umidadePct >= LIMIARES_FIRMWARE.umidadePct,
        };
      case "mpu6050":
        return {
          texto: `${sensores.inclinacaoGraus.toFixed(1)}° · ${sensores.vibracaoG.toFixed(2)} g`,
          alerta:
            sensores.inclinacaoGraus >= LIMIARES_FIRMWARE.inclinacaoGraus ||
            sensores.vibracaoG >= LIMIARES_FIRMWARE.vibracaoG,
        };
      case "pressao":
        return {
          texto: `${sensores.pressaoEntradaV.toFixed(2)} V → ${sensores.pressaoBar.toFixed(1)} bar`,
          alerta: sensores.pressaoBar < 2.5,
        };
      case "wifi":
        return { texto: semWifi ? "desconectado" : "conectado", alerta: semWifi };
    }
  };

  return (
    <div className="rounded-lg border border-linha bg-painel">
      {/* Placa */}
      <div className="border-b border-linha p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Cpu className="size-3.5 text-primary" aria-hidden /> SAM-001 REV J
          </span>
          <span className={`selo ${transmitindo ? "selo-ia" : "selo-neutro"}`}>
            {transmitindo ? "transmitindo" : "em repouso"}
          </span>
        </div>
        <div className="flex items-end justify-between rounded-md border border-[#0f5132] bg-[#0b3d27] px-3 py-2">
          <Led ligado cor="#22c55e" rotulo="power" />
          <Led ligado cor="#22c55e" rotulo="esp32" />
          <Led ligado={acionados.size > 0} cor="#22c55e" rotulo="sensor" />
          <Led ligado={!semWifi} cor="#22c55e" rotulo="com" />
          <Led ligado={alertaDispositivo} cor="#ef4444" rotulo="alerta" />
          <div className="flex flex-col items-center gap-1">
            <Volume2
              className={`size-3.5 ${alertaDispositivo ? "animate-pulse text-risco-critico" : "text-muted-foreground"}`}
              aria-hidden
            />
            <span className="text-[8px] uppercase tracking-wide text-muted-foreground">buzzer</span>
          </div>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Pacotes enviados nesta sessão: <span className="numero">{pacotesEnviados}</span> ·
          limiares do <code className="numero">config.h</code>: {LIMIARES_FIRMWARE.temperaturaC} °C
          · {LIMIARES_FIRMWARE.umidadePct} % · {LIMIARES_FIRMWARE.inclinacaoGraus}° ·{" "}
          {LIMIARES_FIRMWARE.vibracaoG} g
        </p>
        {limiarBaixoDemais && (
          <p className="mt-1.5 rounded border border-risco-moderado/40 bg-risco-moderado-fraco px-2 py-1 text-[10px] text-risco-moderado">
            <strong>Achado do simulador:</strong> o motor está a{" "}
            {sensores.temperaturaMotorC.toFixed(0)} °C, que é faixa normal de trabalho para um
            diesel agrícola — mas acima de{" "}
            <code className="numero">ALERT_TEMPERATURE_C = {LIMIARES_FIRMWARE.temperaturaC}</code>{" "}
            do <code className="numero">config.h</code>. Com o DS18B20 no bloco do motor, esse
            limiar deixa o buzzer tocando o turno inteiro e o condutor aprende a ignorá-lo. Provável
            ajuste: 95–105 °C.
          </p>
        )}
      </div>

      {/* Sensores */}
      <div className="divide-y divide-linha/60">
        {SENSORES.map((s) => {
          const v = valorDe(s.id);
          const ativo = acionados.has(s.id);
          const Icone = s.id === "wifi" && semWifi ? WifiOff : s.icone;
          return (
            <div
              key={s.id}
              className={`flex items-center gap-2.5 px-3 py-2 transition-colors ${ativo ? "bg-risco-alto-fraco/40" : ""}`}
            >
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-md transition-all"
                style={{
                  background: ativo ? `${s.cor}22` : "var(--superficie-alta)",
                  boxShadow: ativo ? `0 0 0 1px ${s.cor}` : "none",
                }}
              >
                <Icone
                  className="size-3.5"
                  style={{ color: ativo ? s.cor : "var(--muted-foreground)" }}
                  aria-hidden
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium">{s.rotulo}</p>
                <p className="numero text-[10px] text-muted-foreground">{s.gpio}</p>
              </div>
              <span
                className={`numero text-xs ${v.alerta ? "text-risco-critico" : "text-foreground"}`}
              >
                {v.texto}
              </span>
            </div>
          );
        })}
      </div>

      {/* O que a placa percebeu */}
      <div className="border-t border-linha p-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Detectado a bordo
        </p>
        {ocorrencias.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Nenhuma condição de risco. A placa segue medindo e enviando normalmente.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {ocorrencias.map((o, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span
                  className={`mt-0.5 selo ${
                    o.severidade === "critico"
                      ? "selo-critico"
                      : o.severidade === "alto"
                        ? "selo-alto"
                        : "selo-moderado"
                  }`}
                >
                  {o.severidade}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium leading-tight">{o.titulo}</span>
                  <span className="block text-[10px] leading-tight text-muted-foreground">
                    {o.detalhe}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
