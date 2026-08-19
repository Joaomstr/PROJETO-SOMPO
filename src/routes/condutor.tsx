import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ShieldCheck, Phone, CheckCircle2 } from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { Painel, Botao, Campo, Vazio, tempoRelativo } from "@/componentes/comuns";
import { SeloRisco, SeloOnline, SeloDegradado } from "@/componentes/selos";

export const Route = createFileRoute("/condutor")({
  head: () => ({
    meta: [
      { title: "Experiência do condutor · Agro Risco" },
      {
        name: "description",
        content:
          "Orientação de campo simplificada: risco atual do equipamento, o que fazer agora e registro de check-in do condutor.",
      },
      { property: "og:title", content: "Experiência do condutor · Agro Risco" },
      {
        property: "og:description",
        content: "Instrução única, clara e acionável para o operador do trator em campo.",
      },
    ],
  }),
  component: Condutor,
});

function Condutor() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const [obs, setObs] = useState("");
  const [feito, setFeito] = useState<string | null>(null);

  const nomeCondutor = estado.sessao?.usuario.nome ?? "";
  const meus = useMemo(
    () =>
      estado.estados.filter((s) => {
        const eq = catalogo.EQUIPAMENTOS.find((e) => e.id === s.equipamentoId);
        if (!eq) return false;
        if (nomeCondutor && eq.condutor === nomeCondutor) return true;
        const permitidas = estado.sessao?.usuario.fazendasPermitidas ?? [];
        return permitidas.length === 0 || permitidas.includes(eq.fazendaId);
      }),
    [estado.estados, estado.sessao, nomeCondutor, catalogo.EQUIPAMENTOS],
  );

  const atual = meus.slice().sort((a, b) => b.avaliacao.score - a.avaliacao.score)[0];
  const eq = atual ? catalogo.EQUIPAMENTOS.find((e) => e.id === atual.equipamentoId) : undefined;

  if (!atual || !eq) {
    return (
      <main className="mx-auto max-w-md p-4">
        <Vazio
          titulo="Nenhum equipamento vinculado"
          descricao="Nenhum equipamento do seu escopo está reportando telemetria neste momento."
          acao={
            <Link to="/" className="selo selo-neutro">
              Voltar ao início
            </Link>
          }
        />
      </main>
    );
  }

  const rec = atual.avaliacao.recomendacao;
  const tom =
    atual.avaliacao.faixa === "critico"
      ? "border-risco-critico bg-risco-critico-fraco"
      : atual.avaliacao.faixa === "alto"
        ? "border-risco-alto bg-risco-alto-fraco"
        : atual.avaliacao.faixa === "moderado"
          ? "border-risco-moderado bg-risco-moderado-fraco"
          : "border-risco-baixo bg-risco-baixo-fraco";

  const registrar = (acao: string) => {
    void motor?.registrarCheckin(eq.id, acao, obs);
    setObs("");
    setFeito(acao);
    setTimeout(() => setFeito(null), 4000);
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-4" id="conteudo">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" aria-hidden />
          <div className="leading-tight">
            <p className="text-sm font-semibold">{eq.nome}</p>
            <p className="text-[11px] text-muted-foreground">
              {eq.modelo} · {eq.condutor}
            </p>
          </div>
        </div>
        <SeloOnline online={atual.online} />
      </header>

      <section className={`rounded-xl border-2 p-5 text-center ${tom}`}>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          Risco agora
        </p>
        <p className="numero mt-1 text-6xl font-semibold leading-none">
          {Math.round(atual.avaliacao.score)}
        </p>
        <div className="mt-2 flex justify-center">
          <SeloRisco faixa={atual.avaliacao.faixa} />
        </div>
        <p className="mt-4 text-base font-medium leading-snug">{rec.narrativaCondutor}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          Prazo: {rec.prazo} · atualizado {tempoRelativo(atual.avaliacao.timestamp)}
        </p>
        {atual.avaliacao.degradado && (
          <div className="mt-3 flex justify-center">
            <SeloDegradado
              motivo={atual.avaliacao.motivoDegradacao ?? "Dado ambiental degradado"}
            />
          </div>
        )}
      </section>

      <Painel titulo="Por que este alerta">
        <ul className="space-y-2">
          {atual.avaliacao.drivers.slice(0, 3).map((d) => (
            <li key={d.feature} className="flex items-start gap-2 text-sm">
              <span
                className={`selo ${d.direcao === "agrava" ? "selo-alto" : "selo-baixo"} mt-0.5 shrink-0`}
              >
                {d.direcao === "agrava" ? "+" : "−"}
                {Math.abs(Math.round(d.contribuicao))}
              </span>
              <span className="min-w-0">
                <span className="block font-medium">
                  {d.rotulo}:{" "}
                  <span className="numero">
                    {d.valor}
                    {d.unidade}
                  </span>
                </span>
                <span className="block text-xs text-muted-foreground">{d.explicacao}</span>
              </span>
            </li>
          ))}
        </ul>
      </Painel>

      <Painel titulo="Registrar o que você fez">
        <textarea
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          rows={3}
          placeholder="Observação opcional (ex.: desviei para a estrada alta, terreno encharcado no talhão 4)"
          className="w-full rounded-md border border-input bg-superficie px-3 py-2 text-sm"
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Botao variante="primario" onClick={() => registrar("Recomendação seguida")}>
            Segui a orientação
          </Botao>
          <Botao onClick={() => registrar("Operação interrompida")}>Parei a operação</Botao>
          <Botao onClick={() => registrar("Rota alterada")}>Mudei a rota</Botao>
          <Botao variante="perigo" onClick={() => registrar("Situação de risco reportada")}>
            Reportar risco
          </Botao>
        </div>
        {feito && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-risco-baixo">
            <CheckCircle2 className="size-4" aria-hidden /> {feito} — registrado na auditoria.
          </p>
        )}
      </Painel>

      <Painel titulo="Dados do equipamento">
        <dl className="grid grid-cols-2 gap-3">
          <Campo
            rotulo="Velocidade"
            valor={`${atual.telemetria.velocidadeKmh.toFixed(0)} km/h`}
            mono
          />
          <Campo
            rotulo="Distância da água"
            valor={`${Math.round(atual.avaliacao.features.distanciaAguaM)} m`}
            mono
          />
          <Campo
            rotulo="Chuva 1 h"
            valor={`${atual.avaliacao.features.precipitacao1hMm} mm`}
            mono
          />
          <Campo rotulo="Último contato" valor={tempoRelativo(atual.ultimoContato)} />
        </dl>
      </Painel>

      <a
        href="tel:+5508007000000"
        className="flex items-center justify-center gap-2 rounded-md border border-linha bg-superficie-alta py-3 text-sm font-medium"
      >
        <Phone className="size-4" aria-hidden /> Acionar central de assistência
      </a>

      <p className="pb-6 text-center text-[11px] text-muted-foreground">
        Protótipo acadêmico · orientação preventiva, não substitui o julgamento do operador.
      </p>
    </main>
  );
}
