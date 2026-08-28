// @ts-nocheck
/*
 * Codigo do Sketchbook (swift502, licenca MIT) — https://github.com/swift502/Sketchbook
 *
 * Este arquivo e de terceiros e foi trazido praticamente como esta. As unicas
 * mudancas sao as que o three.js 0.185 e o motor de fisica atual (Rapier,
 * pela ponte em `physics/motor.ts`) exigem para compilar e
 * rodar; a logica e a original.
 *
 * A verificacao estrita de tipos esta desligada AQUI de proposito: o projeto
 * roda com `strict`, `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes`,
 * regras que o Sketchbook (escrito em TypeScript 3.9, sem strict) nao segue.
 * Reescrever 10 mil linhas de biblioteca de terceiros para agradar o
 * compilador introduziria bugs sem corrigir nenhum. As incompatibilidades
 * REAIS de API foram corrigidas uma a uma, com o compilador ligado, antes
 * desta linha existir.
 */
import * as THREE from 'three';
import * as Utils from '../../../core/FunctionLibrary';

import { Character } from '../../Character';
import { VehicleSeat } from '../../../vehicles/VehicleSeat';
import { Falling } from '../Falling';
import { ExitingStateBase } from './ExitingStateBase';
import { Vehicle } from '../../../vehicles/Vehicle';

export class ExitingAirplane extends ExitingStateBase
{

	constructor(character: Character, seat: VehicleSeat)
	{
		super(character, seat);

		this.endPosition.copy(this.startPosition);
		this.endPosition.y += 1;

		const quat = Utils.threeQuat((seat.vehicle as unknown as Vehicle).collision.quaternion);
		const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
		this.exitPoint = new THREE.Object3D();
		this.exitPoint.lookAt(forward);
		this.exitPoint.position.copy(this.endPosition);

		this.playAnimation('jump_idle', 0.1);
	}

	public update(timeStep: number): void
	{
		super.update(timeStep);

		if (this.animationEnded(timeStep))
		{
			this.detachCharacterFromVehicle();
			this.character.setState(new Falling(this.character));
			this.character.leaveSeat();
		}
		else
		{
			let beginningCutoff = 0.3;
			let factor = THREE.MathUtils.clamp(((this.timer / this.animationLength) - beginningCutoff) * (1 / (1 - beginningCutoff)), 0, 1);
			let smoothFactor = Utils.easeOutQuad(factor);
			let lerpPosition = new THREE.Vector3().lerpVectors(this.startPosition, this.endPosition, smoothFactor);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);

			// Rotation
			this.updateEndRotation();
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, smoothFactor);
		}
	}
}