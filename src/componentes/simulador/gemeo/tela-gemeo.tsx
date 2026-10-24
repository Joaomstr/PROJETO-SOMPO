import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Maximize2, Minimize2 } from "lucide-react";
import { montarGemeo, type CenaGemeo } from "@/simulador/gemeo/cena";
import type { ModoCamera } from "@/simulador/gemeo/camera-gemeo";
import type { MaquinaRemota } from "@/simulador/gemeo/frota";
import { aoTrocarGrade } from "@/dominio/campo3d/terreno";
import { aoTrocarQuarteirao } from "@/dominio/campo3d/urbano";
import type { RotaSegura } from "@/dominio/campo3d/solo";

/**
 * A ponte entre o React e a cena do gêmeo digital.
 *
 * Mesmo contrato estreito da tela do simulador dirigível: a cena é montada UMA
 * vez, tem laço de quadros próprio e nunca vira estado do React. Mudança de
 * propriedade vira chamada de método, não remontagem — se cada pacote de
 * telemetria reconstruísse a cena, os 800 m de terreno seriam gerados de novo a
 * cada dezenas de segundos.
 *
 * A montagem é assíncrona porque `montarGemeo` cede um quadro antes de gerar o
 * campo: sem isso o aviso de carregamento só apareceria depois do trabalho
 * pesado, que é justamente quando ele não serve mais para nada.
 */
export interface PropsTelaGemeo {
  /** Frota com posição medida. Só isso é desenhado — ver `frota.ts`. */
  maquinas: MaquinaRemota[];
  /** Equipamento que a câmera persegue, ou `null` para câmera livre. */
  seguindo: string | null;
  /** Hora do dia (0..24). */
  hora: number;
  /** Marca de tempo: mudar este valor reenquadra a frota. */
  enquadrarEm: number;
  /** Rota segura até a sede da máquina seguida — `null` quando não há máquina seguida. */
  aoRota?: (rota: RotaSegura | null) => void;
  /** Órbita (mouse + D-pad) ou drone (WASD + gimbal). A tecla V também troca. */
  modoCamera?: ModoCamera;
  aoMudarModoCamera?: (modo: ModoCamera) => void;
  /** Clique numa máquina (modelo, baliza ou rótulo). Ausente, a cena não escuta clique. */
  aoClicarMaquina?: (equipamentoId: string) => void;
  /** Sobreposições desenhadas por cima do canvas. */
  children?: ReactNode;
}

export function TelaGemeo({
  maquinas,
  seguindo,
  hora,
  enquadrarEm,
  aoRota,
  modoCamera = "orbita",
  aoMudarModoCamera,
  aoClicarMaquina,
  children,
}: PropsTelaGemeo) {
  const raiz = useRef<HTMLDivElement>(null);
  const hospedeiro = useRef<HTMLDivElement>(null);
  const cena = useRef<CenaGemeo | null>(null);
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cheia, setCheia] = useState(false);

  // A frota corrente num ref: a cena pode ficar pronta depois do primeiro
  // pacote, e nesse caso ela precisa nascer já com a frota certa.
  const frota = useRef(maquinas);
  frota.current = maquinas;
  // Idem para o callback da rota: a cena é montada uma vez e não pode prender
  // a primeira versão da função.
  const rotaCb = useRef(aoRota);
  rotaCb.current = aoRota;
  const modoCb = useRef(aoMudarModoCamera);
  modoCb.current = aoMudarModoCamera;
  const cliqueCb = useRef(aoClicarMaquina);
  cliqueCb.current = aoClicarMaquina;
  // A máquina a seguir pode já vir definida antes de a cena existir (a ficha
  // do equipamento abre seguindo): aplicada logo que a cena nasce.
  const seguindoAtual = useRef(seguindo);
  seguindoAtual.current = seguindo;
  // Decidido na montagem: a cena não ganha nem perde o clique depois.
  const [comClique] = useState(() => !!aoClicarMaquina);

  useEffect(() => {
    const alvo = hospedeiro.current;
    if (!alvo) return;
    let vivo = true;
    let instancia: CenaGemeo | null = null;

    void montarGemeo({
      container: alvo,
      hora,
      aoRota: (r) => rotaCb.current?.(r),
      aoMudarModoCamera: (m) => modoCb.current?.(m),
      ...(comClique ? { aoClicarMaquina: (id: string) => cliqueCb.current?.(id) } : {}),
    })
      .then((c) => {
        if (!vivo) {
          c.destruir();
          return;
        }
        instancia = c;
        cena.current = c;
        c.sincronizar(frota.current);
        c.enquadrar();
        if (seguindoAtual.current) c.seguir(seguindoAtual.current);
        setPronto(true);
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setErro(
          e instanceof Error
            ? e.message
            : "Não foi possível iniciar o WebGL nesta máquina/navegador.",
        );
      });

    return () => {
      vivo = false;
      cena.current = null;
      instancia?.destruir();
    };
    // Montagem única: `hora` só semeia o estado inicial, e o efeito abaixo
    // cuida das trocas. Remontar a cena por causa da hora regeneraria o campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Grade trocada ao vivo (upload de MDE/CAR em outra tela ou nesta):
  // reconstrói o campo visual e reassenta a frota no relevo novo.
  useEffect(
    () =>
      aoTrocarGrade(() => {
        cena.current?.reconstruirCampo();
        cena.current?.sincronizar(frota.current);
      }),
    [],
  );

  // Recorte urbano trocado (outra unidade selecionada): refaz so o quarteirao.
  // Nao mexe no campo nem na frota — sao fontes independentes, e refazer o
  // relevo aqui jogaria fora a malha do terreno por nada.
  // Quarteirão trocado: refaz o quarteirão E o campo, e reassenta a frota. O
  // campo entra porque a maquete é plana — `alturaEm` passa a devolver zero
  // com quarteirão carregado e volta ao relevo sem ele — então a malha do
  // chão e a altura de cada máquina mudam junto.
  useEffect(
    () =>
      aoTrocarQuarteirao(() => {
        cena.current?.reconstruirCampo();
        cena.current?.reconstruirQuarteirao();
        cena.current?.sincronizar(frota.current);
      }),
    [],
  );

  // Tela cheia: quem manda no ícone é o documento, não o clique — Esc e F11
  // saem sem avisar o React, e um booleano local ficaria mentindo.
  useEffect(() => {
    const sincronizar = () => setCheia(document.fullscreenElement === raiz.current);
    document.addEventListener("fullscreenchange", sincronizar);
    return () => document.removeEventListener("fullscreenchange", sincronizar);
  }, []);

  useEffect(() => {
    cena.current?.sincronizar(maquinas);
  }, [maquinas]);

  useEffect(() => {
    cena.current?.seguir(seguindo);
  }, [seguindo]);

  useEffect(() => {
    cena.current?.definirHora(hora);
  }, [hora]);

  useEffect(() => {
    if (enquadrarEm) cena.current?.enquadrar();
  }, [enquadrarEm]);

  useEffect(() => {
    cena.current?.definirModoCamera(modoCamera);
  }, [modoCamera]);

  // A cena inteira vai para a tela cheia, não só o canvas: as sobreposições
  // (rota, dicas de câmera) são filhas desta div e precisam ir junto. O
  // ResizeObserver da cena reenquadra sozinho — ver `cena.ts`.
  const alternarTelaCheia = () => {
    const p = cheia ? document.exitFullscreen() : raiz.current?.requestFullscreen();
    // Negada (iframe sem permissão, navegador antigo): o ícone já está certo.
    void p?.catch(() => {});
  };

  return (
    <div ref={raiz} className="relative h-full w-full bg-superficie">
      <div ref={hospedeiro} className="absolute inset-0 overflow-hidden" />
      {!pronto && !erro && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-superficie text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          Montando o campo e posicionando a frota…
        </div>
      )}
      {erro && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-superficie px-6 text-center">
          <p className="text-sm font-medium text-risco-critico">Cena 3D indisponível</p>
          <p className="max-w-md text-xs text-muted-foreground">{erro}</p>
        </div>
      )}
      {pronto && (
        <button
          type="button"
          onClick={alternarTelaCheia}
          title={cheia ? "Sair da tela cheia (Esc)" : "Ver o campo em tela cheia"}
          aria-label={cheia ? "Sair da tela cheia" : "Ver o campo em tela cheia"}
          className="absolute right-3 top-3 inline-flex size-7 items-center justify-center rounded-md border border-linha bg-painel/85 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {cheia ? (
            <Minimize2 className="size-3.5" aria-hidden />
          ) : (
            <Maximize2 className="size-3.5" aria-hidden />
          )}
        </button>
      )}
      {pronto && children}
    </div>
  );
}
