/**
 * O mundo do gêmeo é o campo ESPELHADO em z — e o motivo é geometria, não gosto.
 *
 * O campo local do projeto tem +x = leste e +z = norte (`latLonParaLocal`, em
 * sensores.ts). O three.js é destro com y para cima: nesse sistema, visto de
 * cima com o norte para o alto da tela, +x fica à ESQUERDA. Ou seja, montar o
 * campo direto na cena produz o mapa em imagem espelhada — a rua que está à
 * direita no mapa aparece à esquerda na tela. Em fazenda ninguém viu, porque
 * não há referência; num bairro com rua conhecida saltou aos olhos na primeira
 * gravação.
 *
 * Reescrever a projeção seria o conserto "certo", mas ela sustenta a física, a
 * grade de alturas, a textura e a telemetria — todas com testes que a fixam.
 * Então o conserto fica onde o problema está, que é a apresentação: tudo o que
 * vem do campo (relevo, quarteirão, frota, rota, sol) mora num grupo com escala
 * z = −1, e entra em coordenadas do CAMPO sem mudar uma linha. O three.js
 * trata a escala negativa sozinho (inverte a orientação das faces no desenho e
 * na sombra). Só o que vive FORA do grupo — a câmera e o alvo da órbita — fala
 * em coordenadas do MUNDO, e converte aqui: é só o sinal de z.
 *
 * O /campo-3d (dirigível) não passa por aqui: lá visual e física compartilham o
 * mesmo espaço, e espelhar um sem o outro faria "virar à direita" ir para a
 * esquerda. É um espelho conhecido e declarado, não um esquecido.
 */
import type * as THREE from "three";
import { alturaEm } from "@/dominio/campo3d/terreno";

/** Escala z do grupo que contém tudo o que vem do campo. */
export const ESPELHO_Z = -1;

/** Campo → mundo, no próprio vetor. O espelho é a própria inversa, então serve nos dois sentidos. */
export function paraMundo(v: THREE.Vector3): THREE.Vector3 {
  v.z *= ESPELHO_Z;
  return v;
}

/** Mundo → campo. A mesma operação, com o nome que diz o sentido. */
export const paraCampo = paraMundo;

/** Altura do relevo sob um ponto dado em coordenadas do MUNDO (câmera, alvo da órbita). */
export function alturaNoMundo(x: number, z: number): number {
  return alturaEm(x, z * ESPELHO_Z);
}
