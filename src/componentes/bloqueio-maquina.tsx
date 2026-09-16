import { useCallback, useEffect, useState } from "react";
import { Power, PowerOff, ShieldCheck, X } from "lucide-react";
import { Painel, Botao, tempoRelativo } from "@/componentes/comuns";
import {
  operacaoDe,
  ROTULO_ESTADO_COMANDO,
  ROTULO_OPERACAO,
  ROTULO_SITUACAO,
  ROTULO_TIPO_COMANDO,
  situacaoDe,
  type Comando,
  type SituacaoBloqueio,
  type TipoComando,
} from "@/dominio/bloqueio";
import {
  cancelarComandoBloqueio,
  enviarComandoBloqueio,
  listarComandosBloqueio,
} from "@/dominio/bloqueio.functions";
import type { Equipamento, EstadoEquipamento } from "@/dominio/tipos";

const CLASSE_SITUACAO: Record<SituacaoBloqueio, string> = {
  liberada: "selo-baixo",
  desligamento_pendente: "selo-moderado",
  bloqueada: "selo-critico",
  religamento_pendente: "selo-moderado",
};

/** Enquanto há comando em curso, a ficha pergunta ao servidor com esta cadência. */
const CADENCIA_PENDENTE_MS = 8000;

/**
 * Bloqueio remoto na ficha do equipamento: desligar e ligar a máquina, com o
 * estado que o rastreador confirmou.
 *
 * O botão não "desliga": ele PEDE, e a tela mostra o pedido andando —
 * aguardando a placa falar, entregue, executado. É a diferença entre uma
 * plataforma que sabe o que aconteceu com a máquina e uma que acha que sabe.
 * A confirmação digitada (o nome da máquina) é a trava contra o clique
 * errado; a sessão já está autenticada, senha de novo não acrescentaria nada.
 */
export function PainelBloqueio({
  equipamento,
  estado,
  abrirConfirmacao = false,
}: {
  equipamento: Equipamento;
  estado?: EstadoEquipamento | undefined;
  /** Vindo do alerta ("Desligar o trator"): já abre a confirmação de desligamento. */
  abrirConfirmacao?: boolean;
}) {
  const [comandos, setComandos] = useState<Comando[] | null>(null);
  const [podeComandar, setPodeComandar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<TipoComando | null>(
    abrirConfirmacao ? "desligar" : null,
  );
  const [digitado, setDigitado] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const r = await listarComandosBloqueio({ data: { equipamentoId: equipamento.id } });
      setComandos(r.comandos);
      setPodeComandar(r.podeComandar);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível consultar o bloqueio.");
    }
  }, [equipamento.id]);

  // Carrega ao abrir e a cada pacote novo (é no pacote que a placa confirma).
  const ultimoContato = estado?.ultimoContato;
  useEffect(() => {
    void carregar();
  }, [carregar, ultimoContato]);

  const { situacao, comando } = situacaoDe(comandos ?? []);
  const emCurso = situacao === "desligamento_pendente" || situacao === "religamento_pendente";

  // Comando em curso: a confirmação pode chegar num pacote que a tela ainda
  // não viu — pergunta de tempos em tempos até o comando fechar.
  useEffect(() => {
    if (!emCurso) return;
    const t = setInterval(() => void carregar(), CADENCIA_PENDENTE_MS);
    return () => clearInterval(t);
  }, [emCurso, carregar]);

  const operacao = estado
    ? operacaoDe({ online: estado.online, velocidadeKmh: estado.telemetria.velocidadeKmh })
    : "sem_contato";

  const enviar = async () => {
    if (!confirmando) return;
    setOcupado(true);
    setErro(null);
    try {
      await enviarComandoBloqueio({
        data: { equipamentoId: equipamento.id, tipo: confirmando, confirmacao: digitado },
      });
      setConfirmando(null);
      setDigitado("");
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar o comando.");
    } finally {
      setOcupado(false);
    }
  };

  const cancelar = async () => {
    if (!comando) return;
    setOcupado(true);
    setErro(null);
    try {
      await cancelarComandoBloqueio({
        data: { equipamentoId: equipamento.id, comandoId: comando.comandoId },
      });
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível cancelar o comando.");
    } finally {
      setOcupado(false);
    }
  };

  const nomeConfere =
    digitado.trim().toLocaleLowerCase("pt-BR") ===
    equipamento.nome.trim().toLocaleLowerCase("pt-BR");

  return (
    <Painel
      titulo="Bloqueio remoto"
      acoes={
        <span className={`selo ${CLASSE_SITUACAO[situacao]}`}>{ROTULO_SITUACAO[situacao]}</span>
      }
    >
      <div className="space-y-2.5">
        <dl className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <dt className="text-muted-foreground">Máquina agora</dt>
            <dd className="text-sm text-foreground">{ROTULO_OPERACAO[operacao]}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Último pacote</dt>
            <dd className="text-sm text-foreground">
              {ultimoContato ? tempoRelativo(ultimoContato) : "nunca"}
            </dd>
          </div>
        </dl>

        {comando && (situacao !== "liberada" || comando.tipo === "ligar") && (
          <p className="rounded-md border border-linha bg-superficie-alta px-2.5 py-2 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">{ROTULO_TIPO_COMANDO[comando.tipo]}</span>{" "}
            pedido {tempoRelativo(comando.criadoEm)} · {ROTULO_ESTADO_COMANDO[comando.estado]}
            {comando.entregueEm && comando.estado !== "confirmado"
              ? ` (entregue ${tempoRelativo(comando.entregueEm)})`
              : ""}
            {comando.confirmadoEm ? ` ${tempoRelativo(comando.confirmadoEm)}` : ""}
            {comando.detalhe && comando.estado === "cancelado" ? ` · ${comando.detalhe}` : ""}
          </p>
        )}

        {erro && (
          <p className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2.5 py-1.5 text-[11px] text-risco-critico">
            {erro}
          </p>
        )}

        {comandos === null ? (
          <p className="text-[11px] text-muted-foreground">Consultando o bloqueio…</p>
        ) : !podeComandar ? (
          <p className="text-[11px] text-muted-foreground">
            Só a administração ou o gestor desta fazenda pode desligar e ligar a máquina.
          </p>
        ) : confirmando ? (
          <div className="space-y-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco p-2.5">
            <p className="text-xs text-foreground">
              {confirmando === "desligar"
                ? "O rastreador vai cortar a ignição na próxima vez que falar com a plataforma, com a máquina parada. "
                : "O rastreador vai liberar a ignição na próxima vez que falar com a plataforma. "}
              Para confirmar, digite o nome da máquina:{" "}
              <span className="numero font-semibold">{equipamento.nome}</span>
            </p>
            <input
              value={digitado}
              onChange={(e) => setDigitado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && nomeConfere && !ocupado) void enviar();
              }}
              placeholder={equipamento.nome}
              autoFocus
              className="h-9 w-full rounded-md border border-linha bg-superficie px-2 text-sm text-foreground"
              aria-label="Nome da máquina para confirmar"
            />
            <div className="flex flex-wrap gap-2">
              <Botao
                variante={confirmando === "desligar" ? "perigo" : "primario"}
                tamanho="sm"
                disabled={!nomeConfere || ocupado}
                onClick={() => void enviar()}
              >
                {confirmando === "desligar" ? (
                  <PowerOff className="size-3.5" aria-hidden />
                ) : (
                  <Power className="size-3.5" aria-hidden />
                )}{" "}
                {ocupado
                  ? "Enviando…"
                  : confirmando === "desligar"
                    ? "Confirmar desligamento"
                    : "Confirmar religamento"}
              </Botao>
              <Botao
                variante="fantasma"
                tamanho="sm"
                onClick={() => {
                  setConfirmando(null);
                  setDigitado("");
                }}
              >
                Voltar
              </Botao>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {situacao === "liberada" && (
              <Botao variante="perigo" tamanho="sm" onClick={() => setConfirmando("desligar")}>
                <PowerOff className="size-3.5" aria-hidden /> Desligar máquina
              </Botao>
            )}
            {situacao === "bloqueada" && (
              <Botao variante="primario" tamanho="sm" onClick={() => setConfirmando("ligar")}>
                <Power className="size-3.5" aria-hidden /> Ligar máquina
              </Botao>
            )}
            {emCurso && (
              <>
                <Botao
                  variante="secundario"
                  tamanho="sm"
                  disabled={ocupado}
                  onClick={() => void cancelar()}
                >
                  <X className="size-3.5" aria-hidden /> Cancelar comando
                </Botao>
                {situacao === "desligamento_pendente" && (
                  <Botao variante="fantasma" tamanho="sm" onClick={() => setConfirmando("ligar")}>
                    <Power className="size-3.5" aria-hidden /> Ligar em vez disso
                  </Botao>
                )}
              </>
            )}
          </div>
        )}

        {comandos && comandos.length > 1 && (
          <ul className="space-y-0.5 border-t border-linha pt-2 text-[10px] text-muted-foreground">
            {comandos.slice(1, 6).map((c) => (
              <li key={c.comandoId}>
                {tempoRelativo(c.criadoEm)} · {ROTULO_TIPO_COMANDO[c.tipo].toLowerCase()} ·{" "}
                {ROTULO_ESTADO_COMANDO[c.estado]}
              </li>
            ))}
          </ul>
        )}

        <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
          <ShieldCheck className="mt-px size-3 shrink-0" aria-hidden />
          <span>
            O comando viaja na resposta da telemetria: o rastreador recebe na próxima vez que fala
            com a plataforma e confirma no pacote seguinte — só aí a máquina aparece como bloqueada.
            O simulador do /campo-3d obedece e confirma; a SAM-001.3 recebe o comando, mas o corte
            de ignição depende do relé da próxima revisão da placa.
          </span>
        </p>
      </div>
    </Painel>
  );
}
