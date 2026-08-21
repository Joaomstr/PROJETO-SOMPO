/**
 * Ganchos de passo por corpo.
 *
 * O `cannon.js` original chamava `body.preStep()` e `body.postStep()` dentro
 * do `World.step`, e o Sketchbook usa isso o tempo todo: e onde o personagem
 * aplica a forca de caminhada e onde o veiculo calcula esterco e controle no
 * ar, sempre no instante certo do integrador.
 *
 * O `cannon-es` removeu esses ganchos. Em vez de espalhar a logica por outro
 * lugar, o `World` deste projeto voltou a chama-los no comeco e no fim de cada
 * passo — e esta declaracao e o que permite ao TypeScript enxergar os campos.
 */
import 'cannon-es';

declare module 'cannon-es' {
  interface Body {
    preStep?: (body: Body) => void;
    postStep?: (body: Body) => void;
  }
}
