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
import { InfoStack } from './InfoStack';

export class InfoStackMessage
{
	public domElement: HTMLElement;

	private customConsole: InfoStack;
	private elapsedTime: number = 0;
	private removalTriggered: boolean = false;

	constructor(console: InfoStack, domElement: HTMLElement)
	{
		this.customConsole = console;
		this.domElement = domElement;
	}

	public update(timeStep: number): void
	{
		this.elapsedTime += timeStep;

		if (this.elapsedTime > this.customConsole.messageDuration && !this.removalTriggered)
		{
			this.triggerRemoval();
		}
	}

	private triggerRemoval(): void
	{
		this.removalTriggered = true;
		this.domElement.classList.remove(this.customConsole.entranceAnimation);
		this.domElement.classList.add(this.customConsole.exitAnimation);
		this.domElement.style.setProperty('--animate-duration', '1s');

		this.domElement.addEventListener('animationend', () => {
			this.domElement.parentNode.removeChild(this.domElement);
		});
	}
}