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
import { InfoStackMessage } from './InfoStackMessage';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { EntityType } from '../enums/EntityType';
import { World } from '../world/World';

export class InfoStack implements IWorldEntity
{
	public updateOrder: number = 3;
	public entityType: EntityType = EntityType.System;

	public messages: InfoStackMessage[] = [];
	public entranceAnimation: string = 'animate__slideInLeft';
	public exitAnimation: string = 'animate__backOutDown';

	public messageDuration: number = 3;

	public addMessage(text: string): void
	{
		let messageElement = document.createElement('div');
		messageElement.classList.add('console-message', 'animate__animated', this.entranceAnimation);
		messageElement.style.setProperty('--animate-duration', '0.3s');
		let textElement = document.createTextNode(text);
		messageElement.appendChild(textElement);
		document.getElementById('console').prepend(messageElement);
		this.messages.push(new InfoStackMessage(this, messageElement));
	}

	public update(timeStep: number): void
	{
		for (const message of this.messages) {
			message.update(timeStep);
		}
	}

	public addToWorld(world: World): void
	{
	}

	public removeFromWorld(world: World): void
	{
	}
}