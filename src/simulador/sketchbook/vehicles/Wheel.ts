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


export class Wheel
{
	public wheelObject: THREE.Object3D;
	public position: THREE.Vector3;
	public steering: boolean = false;
	public drive: string; // Drive type "fwd" or "rwd"
	public rayCastWheelInfoIndex: number; // Linked to a raycast vehicle WheelInfo structure

	constructor(wheelObject: THREE.Object3D)
	{
		this.wheelObject = wheelObject;

		this.position = wheelObject.position;

		if (wheelObject.hasOwnProperty('userData') && wheelObject.userData.hasOwnProperty('data'))
		{
			if (wheelObject.userData.hasOwnProperty('steering')) 
			{
				this.steering = (wheelObject.userData.steering === 'true');
			}

			if (wheelObject.userData.hasOwnProperty('drive')) 
			{
				this.drive = wheelObject.userData.drive;
			}
		}
	}
}