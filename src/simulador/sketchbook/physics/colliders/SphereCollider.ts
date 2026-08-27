/*
 * Codigo do Sketchbook (swift502, licenca MIT) — https://github.com/swift502/Sketchbook
 *
 * Portado para a ponte do Rapier (`physics/motor.ts`).
 */
import * as THREE from "three";
import * as Utils from "../../core/FunctionLibrary";
import { ICollider } from "../../interfaces/ICollider";
import { Body, Esfera, Vec3 } from "../motor";

export class SphereCollider implements ICollider {
  public options: {
    mass: number;
    position: THREE.Vector3;
    radius: number;
    friction: number;
  };
  public body: Body;

  constructor(options: Partial<SphereCollider["options"]>) {
    const defaults = {
      mass: 0,
      position: new THREE.Vector3(),
      radius: 0.3,
      friction: 0.3,
    };
    this.options = Utils.setDefaults(options, defaults) as SphereCollider["options"];

    this.body = new Body({
      mass: this.options.mass,
      position: new Vec3(this.options.position.x, this.options.position.y, this.options.position.z),
      shape: new Esfera(this.options.radius),
      atrito: this.options.friction,
    });
  }
}
