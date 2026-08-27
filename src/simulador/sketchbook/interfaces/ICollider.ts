/*
 * Codigo do Sketchbook (swift502, licenca MIT) — https://github.com/swift502/Sketchbook
 *
 * O tipo do corpo mudou junto com o motor: era do motor anterior, agora e o corpo
 * da ponte do Rapier (`physics/motor.ts`). O contrato — "um colisor e um corpo
 * rigido pronto para entrar no mundo" — e o mesmo.
 */
import { Body } from "../physics/motor";

export interface ICollider {
  body: Body;
}
