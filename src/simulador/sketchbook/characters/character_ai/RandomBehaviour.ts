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
import { ICharacterAI } from '../../interfaces/ICharacterAI';
import { Character } from '../Character';

export class RandomBehaviour implements ICharacterAI
{
	public character: Character;
	private randomFrequency: number;

	constructor(randomFrequency: number = 100)
	{
		this.randomFrequency = randomFrequency;
	}

	public update(timeStep: number): void
	{
		let rndInt = Math.floor(Math.random() * this.randomFrequency);
		let rndBool = Math.random() > 0.5 ? true : false;

		if (rndInt === 0)
		{
			this.character.setViewVector(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5));

			this.character.triggerAction('up', true);
			this.character.charState.update(timeStep);
			this.character.triggerAction('up', false);
		}
		else if (rndInt === 1)
		{
			this.character.triggerAction('up', rndBool);
		}
		else if (rndInt === 2)
		{
			this.character.triggerAction('run', rndBool);
		}
		else if (rndInt === 3)
		{
			this.character.triggerAction('jump', rndBool);
		}
	}
}