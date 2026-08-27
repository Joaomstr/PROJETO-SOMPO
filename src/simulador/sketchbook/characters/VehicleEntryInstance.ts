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
import { VehicleSeat } from '../vehicles/VehicleSeat';
import { Character } from './Character';

export class VehicleEntryInstance
{
	public character: Character;
	public targetSeat: VehicleSeat;
	public entryPoint: THREE.Object3D;
	public wantsToDrive: boolean = false;

	constructor(character: Character)
	{
		this.character = character;
	}

	public update(timeStep: number): void
	{
		let entryPointWorldPos = new THREE.Vector3();
		this.entryPoint.getWorldPosition(entryPointWorldPos);
		let viewVector = new THREE.Vector3().subVectors(entryPointWorldPos, this.character.position);
		this.character.setOrientation(viewVector);
		
		let heightDifference = viewVector.y;
		viewVector.y = 0;
		if (this.character.charState.canEnterVehicles && viewVector.length() < 0.2 && heightDifference < 2) {
			this.character.enterVehicle(this.targetSeat, this.entryPoint);
		}
	}
}