/*
 * Codigo do Sketchbook (swift502, licenca MIT) — https://github.com/swift502/Sketchbook
 *
 * Portado para a ponte do Rapier (`physics/motor.ts`): a forma
 * agora e uma DESCRICAO, e o colisor de verdade so nasce quando o corpo entra
 * no mundo. A logica de opcoes e a original.
 */
import * as THREE from "three";
import * as Utils from "../../core/FunctionLibrary";
import { ICollider } from "../../interfaces/ICollider";
import { Body, Caixa, Vec3 } from "../motor";

export class BoxCollider implements ICollider {
  public options: {
    mass: number;
    position: THREE.Vector3;
    size: THREE.Vector3;
    friction: number;
  };
  public body: Body;

  constructor(options: Partial<BoxCollider["options"]>) {
    const defaults = {
      mass: 0,
      position: new THREE.Vector3(),
      size: new THREE.Vector3(0.3, 0.3, 0.3),
      friction: 0.3,
    };
    this.options = Utils.setDefaults(options, defaults) as BoxCollider["options"];

    this.body = new Body({
      mass: this.options.mass,
      position: new Vec3(this.options.position.x, this.options.position.y, this.options.position.z),
      shape: new Caixa(new Vec3(this.options.size.x, this.options.size.y, this.options.size.z)),
      atrito: this.options.friction,
    });
  }
}
