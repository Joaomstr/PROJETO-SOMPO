import * as THREE from "three";
import { Object3D } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as Utils from "../../core/FunctionLibrary";
import { ICollider } from "../../interfaces/ICollider";
import { Body, Convexo, Vec3 } from "../motor";

/**
 * Colisor convexo.
 *
 * O original montava o poliedro a partir de `THREE.Geometry`, que nao existe
 * mais. A conversao agora sai do `BufferGeometry`, com uma diferenca
 * importante: os vertices sao FUNDIDOS antes (`mergeVertices`). Sem isso cada
 * triangulo traz copias proprias dos seus cantos e o casco fica instavel.
 * Quem monta o casco convexo agora e o Rapier, a partir da nuvem de pontos.
 */
export class ConvexCollider implements ICollider {
  public mesh: Object3D;
  public options: {
    mass: number;
    position: THREE.Vector3;
    friction: number;
  };
  public body: Body;

  constructor(mesh: Object3D, options: Record<string, unknown>) {
    this.mesh = mesh.clone();

    const defaults = {
      mass: 0,
      position: mesh.position,
      friction: 0.3,
    };
    this.options = Utils.setDefaults(options, defaults) as ConvexCollider["options"];

    const geometria = mergeVertices((this.mesh as THREE.Mesh).geometry.clone());
    const posicoes = geometria.attributes["position"] as THREE.BufferAttribute;
    const vertices = new Float32Array(posicoes.count * 3);
    for (let i = 0; i < posicoes.count; i++) {
      vertices[i * 3] = posicoes.getX(i);
      vertices[i * 3 + 1] = posicoes.getY(i);
      vertices[i * 3 + 2] = posicoes.getZ(i);
    }

    this.body = new Body({
      mass: this.options.mass,
      position: new Vec3(this.options.position.x, this.options.position.y, this.options.position.z),
      shape: new Convexo(vertices),
      atrito: this.options.friction,
    });
  }
}
