/*
 * Codigo do Sketchbook (swift502, licenca MIT) — https://github.com/swift502/Sketchbook
 *
 * Portado para a ponte do Rapier (`physics/motor.ts`).
 *
 * UMA DIFERENCA DELIBERADA: o original montava a capsula com TRES esferas
 * empilhadas, porque o motor anterior nao tinha capsula. O Rapier tem, e uma capsula
 * de verdade e mais estavel e mais barata do que tres esferas em contato
 * simultaneo com o mesmo triangulo do terreno. As medidas sao as mesmas: raio
 * `radius` e distancia `height` entre os centros das calotas.
 */
import * as THREE from "three";
import * as Utils from "../../core/FunctionLibrary";
import { ICollider } from "../../interfaces/ICollider";
import { Body, Capsula, Vec3 } from "../motor";

export class CapsuleCollider implements ICollider {
  public options: {
    mass: number;
    position: THREE.Vector3;
    height: number;
    radius: number;
    segments: number;
    friction: number;
  };
  public body: Body;

  constructor(options: Partial<CapsuleCollider["options"]>) {
    const defaults = {
      mass: 0,
      position: new THREE.Vector3(),
      height: 0.5,
      radius: 0.3,
      segments: 8,
      friction: 0.3,
    };
    this.options = Utils.setDefaults(options, defaults) as CapsuleCollider["options"];

    this.body = new Body({
      mass: this.options.mass,
      position: new Vec3(this.options.position.x, this.options.position.y, this.options.position.z),
      shape: new Capsula(this.options.radius, this.options.height / 2),
      atrito: this.options.friction,
    });
  }
}
