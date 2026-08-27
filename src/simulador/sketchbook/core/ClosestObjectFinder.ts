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

export class ClosestObjectFinder<T>
{
	public closestObject: T;

	private closestDistance: number = Number.POSITIVE_INFINITY;
	private referencePosition: THREE.Vector3;
	private maxDistance: number = Number.POSITIVE_INFINITY;

	constructor(referencePosition: THREE.Vector3, maxDistance?: number)
	{
		this.referencePosition = referencePosition;
		if (maxDistance !== undefined) this.maxDistance = maxDistance;
	}

	public consider(object: T, objectPosition: THREE.Vector3): void
	{
		let distance = this.referencePosition.distanceTo(objectPosition);

		if (distance < this.maxDistance && distance < this.closestDistance)
		{
			this.closestDistance = distance;
			this.closestObject = object;
		}
	}
}