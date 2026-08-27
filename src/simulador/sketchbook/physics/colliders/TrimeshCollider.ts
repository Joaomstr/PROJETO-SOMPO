import * as THREE from "three";
import { Object3D } from "three";
import * as Utils from "../../core/FunctionLibrary";
import { ICollider } from "../../interfaces/ICollider";
import { Body, Malha, Quaternion, Vec3 } from "../motor";

/**
 * Colisor de malha exata.
 *
 * O Sketchbook original delegava a conversao para uma biblioteca que
 * trabalhava com `THREE.Geometry` — classe removida do three moderno. Aqui a
 * conversao sai direto do `BufferGeometry`, que e o unico formato que o three
 * usa hoje: posicoes viram vertices e o indice vira a lista de triangulos. O
 * destino mudou da malha do motor anterior para a forma `Malha` da ponte,
 * que espera exatamente os mesmos dois arrays.
 */
export class TrimeshCollider implements ICollider {
  public mesh: Object3D;
  public options: {
    mass: number;
    position: THREE.Vector3;
    rotation: THREE.Quaternion;
    friction: number;
  };
  public body: Body;

  constructor(mesh: Object3D, options: Record<string, unknown>) {
    this.mesh = mesh.clone();

    const defaults = {
      mass: 0,
      position: mesh.position,
      rotation: mesh.quaternion,
      friction: 0.3,
    };
    this.options = Utils.setDefaults(options, defaults) as TrimeshCollider["options"];

    this.body = new Body({
      mass: this.options.mass,
      position: new Vec3(this.options.position.x, this.options.position.y, this.options.position.z),
      quaternion: new Quaternion(
        this.options.rotation.x,
        this.options.rotation.y,
        this.options.rotation.z,
        this.options.rotation.w,
      ),
      shape: TrimeshCollider.paraMalha((this.mesh as THREE.Mesh).geometry),
      atrito: this.options.friction,
    });
  }

  /** Converte qualquer `BufferGeometry` na forma de malha da ponte. */
  public static paraMalha(geometria: THREE.BufferGeometry): Malha {
    const posicoes = geometria.attributes["position"] as THREE.BufferAttribute;
    const vertices = new Float32Array(posicoes.count * 3);
    for (let i = 0; i < posicoes.count; i++) {
      vertices[i * 3] = posicoes.getX(i);
      vertices[i * 3 + 1] = posicoes.getY(i);
      vertices[i * 3 + 2] = posicoes.getZ(i);
    }

    let indices: Uint32Array;
    if (geometria.index) {
      indices = Uint32Array.from(geometria.index.array as ArrayLike<number>);
    } else {
      // Geometria sem indice: os triangulos sao os vertices em sequencia.
      indices = new Uint32Array(posicoes.count);
      for (let i = 0; i < posicoes.count; i++) indices[i] = i;
    }

    return new Malha(vertices, indices);
  }
}
