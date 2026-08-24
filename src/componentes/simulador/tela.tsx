import { useEffect, useRef, useState, type ReactNode } from "react";
import { Expand, Loader2, Minimize } from "lucide-react";
import { Simulador, UIManager, type ModoCamera } from "@/simulador/simulador";
import type { EstadoVeiculo } from "@/dominio/campo3d/veiculo";

/**
 * A ponte entre o React e o motor 3D.
 *
 * O motor é imperativo: ele tem o próprio laço de quadros, cria o canvas e
 * escreve nele 60 vezes por segundo. O React não pode participar disso — se
 * cada quadro virasse um `setState`, a árvore inteira seria reconciliada 60
 * vezes por segundo e a página engasgaria. Então o contrato aqui é estreito:
 *
 *   - o componente monta o simulador UMA vez e o destrói ao desmontar;
 *   - mudanças de propriedade viram chamadas de método, não remontagem;
 *   - o estado do veículo volta por callback com frequência reduzida.
 *
 * Tela cheia é do elemento que embrulha o canvas E as sobreposições, não do
 * canvas: assim o HUD, o minimapa e os botões continuam visíveis em tela cheia.
 */

export interface PropsTela {
  maquina: string;
  camera: ModoCamera;
  /** Hora do dia (0..24). */
  hora: number;
  /** Intensidade da chuva (0..1). */
  chuva: number;
  /** Exposição da cena (0,3..2,5). 1 = iluminação original do Sketchbook. */
  brilho: number;
  pausado: boolean;
  implemento: boolean;
  /** Marca de tempo: mudar este valor devolve a máquina à sede. */
  reiniciarEm: number;
  aoAmostrar: (estado: EstadoVeiculo) => void;
  /** HUD, minimapa e botões desenhados por cima do canvas. */
  children?: ReactNode;
}

/** Botão de comando para toque, que entra pelo mesmo caminho do teclado. */
function BotaoComando({
  rotulo,
  codigo,
  simulador,
  className = "",
}: {
  rotulo: string;
  codigo: string;
  simulador: React.RefObject<Simulador | null>;
  className?: string;
}) {
  const acionar = (pressionado: boolean) => simulador.current?.pressionar(codigo, pressionado);
  return (
    <button
      className={`select-none rounded-md border border-linha bg-painel/85 px-3 py-2 text-xs font-medium backdrop-blur active:bg-primary active:text-primary-foreground ${className}`}
      onPointerDown={(e) => {
        e.preventDefault();
        acionar(true);
      }}
      onPointerUp={() => acionar(false)}
      onPointerLeave={() => acionar(false)}
      onPointerCancel={() => acionar(false)}
    >
      {rotulo}
    </button>
  );
}

export function TelaSimulador({
  maquina,
  camera,
  hora,
  chuva,
  brilho,
  pausado,
  implemento,
  reiniciarEm,
  aoAmostrar,
  children,
}: PropsTela) {
  const moldura = useRef<HTMLDivElement>(null);
  const hospedeiro = useRef<HTMLDivElement>(null);
  const simulador = useRef<Simulador | null>(null);
  const [pronto, setPronto] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [telaCheia, setTelaCheia] = useState(false);

  // O callback muda a cada render do pai; guardá-lo num ref evita reconstruir
  // o mundo inteiro só porque uma função nova foi criada.
  const amostrar = useRef(aoAmostrar);
  amostrar.current = aoAmostrar;

  useEffect(() => {
    const alvo = hospedeiro.current;
    if (!alvo) return;
    let vivo = true;
    let instancia: Simulador | null = null;

    const cancelarUI = UIManager.assinar((estado) => {
      if (!vivo) return;
      setProgresso(estado.progresso);
    });

    // Um quadro de folga: o texto "montando a fazenda" precisa aparecer antes
    // de a geração do terreno bloquear a linha principal por cerca de um
    // segundo.
    const id = requestAnimationFrame(() => {
      if (!vivo) return;
      try {
        instancia = new Simulador({
          container: alvo,
          maquina,
          aoAmostrar: (e) => amostrar.current(e),
        });
        simulador.current = instancia;
        instancia.definirHora(hora);
        instancia.definirChuva(chuva);
        instancia.definirBrilho(brilho);
        instancia.definirCamera(camera);
        instancia.definirImplemento(implemento);
        setPronto(true);
      } catch (e) {
        console.error(e);
        setErro(e instanceof Error ? e.message : "Falha ao iniciar o simulador.");
      }
    });

    return () => {
      vivo = false;
      cancelarUI();
      cancelAnimationFrame(id);
      instancia?.destruir();
      simulador.current = null;
      setPronto(false);
    };
    // Monta uma única vez: as mudanças de propriedade viram método, abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pronto) simulador.current?.trocarMaquina(maquina);
  }, [maquina, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.definirCamera(camera);
  }, [camera, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.definirHora(hora);
  }, [hora, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.definirChuva(chuva);
  }, [chuva, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.definirBrilho(brilho);
  }, [brilho, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.definirImplemento(implemento);
  }, [implemento, pronto]);

  useEffect(() => {
    if (pronto) simulador.current?.pausar(pausado);
  }, [pausado, pronto]);

  useEffect(() => {
    if (reiniciarEm > 0) simulador.current?.voltarASede();
  }, [reiniciarEm]);

  useEffect(() => {
    const aoMudar = () => setTelaCheia(document.fullscreenElement === moldura.current);
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);

  const alternarTelaCheia = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void moldura.current?.requestFullscreen();
  };

  return (
    <div ref={moldura} className="relative size-full overflow-hidden bg-[oklch(0.21_0.016_250)]">
      <div ref={hospedeiro} className="absolute inset-0" />

      {!pronto && !erro && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          Gerando o campo de alturas e montando a fazenda…
        </div>
      )}
      {pronto && progresso < 1 && (
        <div className="absolute inset-x-0 top-0 h-0.5 bg-superficie-alta">
          <div
            className="h-full bg-primary transition-[width]"
            style={{ width: `${progresso * 100}%` }}
          />
        </div>
      )}
      {erro && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-risco-critico">
          {erro}
        </div>
      )}

      {pronto && children}

      {/* Comandos para toque: só aparecem em tela estreita. */}
      {pronto && (
        <div className="pointer-events-auto absolute bottom-20 left-3 grid grid-cols-3 gap-1.5 md:hidden">
          <span />
          <BotaoComando rotulo="▲" codigo="KeyW" simulador={simulador} />
          <span />
          <BotaoComando rotulo="◀" codigo="KeyA" simulador={simulador} />
          <BotaoComando rotulo="▼" codigo="KeyS" simulador={simulador} />
          <BotaoComando rotulo="▶" codigo="KeyD" simulador={simulador} />
          <BotaoComando
            rotulo="freio"
            codigo="Space"
            simulador={simulador}
            className="col-span-3"
          />
        </div>
      )}

      <button
        onClick={alternarTelaCheia}
        className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 rounded-md border border-linha bg-painel/85 px-2.5 py-1.5 text-[11px] backdrop-blur transition-colors hover:bg-painel"
        title={telaCheia ? "Sair da tela cheia (Esc)" : "Tela cheia"}
      >
        {telaCheia ? (
          <Minimize className="size-3.5" aria-hidden />
        ) : (
          <Expand className="size-3.5" aria-hidden />
        )}
        {telaCheia ? "Sair" : "Tela cheia"}
      </button>
    </div>
  );
}
