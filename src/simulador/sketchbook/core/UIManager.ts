/**
 * Ponte entre o motor e a interface.
 *
 * No Sketchbook original esta classe escrevia direto no DOM: escondia a tela
 * de carregamento por `getElementById`, ligava e desligava o painel lateral.
 * Isso nao funciona dentro de um aplicativo React — dois donos escrevendo no
 * mesmo DOM e receita de tela piscando.
 *
 * Aqui ela vira o contrario: o motor apenas ANUNCIA o que aconteceu
 * (progresso de carregamento, lista de comandos validos, pronto para jogar) e
 * quem quiser desenhar se inscreve. A tela do React se inscreve; nada mais
 * toca no DOM fora do canvas.
 */

export interface LinhaControle {
  keys: string[];
  desc: string;
}

export interface EstadoUI {
  /** 0..1 — quanto do carregamento ja terminou. */
  progresso: number;
  pronto: boolean;
  controles: LinhaControle[];
}

type Ouvinte = (estado: EstadoUI) => void;

export class UIManager {
  private static ouvintes = new Set<Ouvinte>();
  private static estado: EstadoUI = { progresso: 0, pronto: false, controles: [] };

  /** Inscreve-se nas mudancas. Devolve a funcao que cancela a inscricao. */
  public static assinar(ouvinte: Ouvinte): () => void {
    UIManager.ouvintes.add(ouvinte);
    ouvinte(UIManager.estado);
    return () => UIManager.ouvintes.delete(ouvinte);
  }

  public static get atual(): EstadoUI {
    return UIManager.estado;
  }

  public static reportProgress(progresso: number): void {
    UIManager.publicar({ progresso: Math.max(0, Math.min(1, progresso)) });
  }

  public static reportReady(): void {
    UIManager.publicar({ progresso: 1, pronto: true });
  }

  public static reportControls(controles: LinhaControle[]): void {
    UIManager.publicar({ controles });
  }

  /** Zera entre montagens da tela, para o estado nao vazar de uma para outra. */
  public static reset(): void {
    UIManager.estado = { progresso: 0, pronto: false, controles: [] };
    UIManager.ouvintes.clear();
  }

  private static publicar(parcial: Partial<EstadoUI>): void {
    UIManager.estado = { ...UIManager.estado, ...parcial };
    for (const ouvinte of UIManager.ouvintes) ouvinte(UIManager.estado);
  }
}
