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
export abstract class SimulatorBase
{
	public mass: any;
	public damping: any;
	public frameTime: number;
	public offset: number;
	public abstract cache: any[];
	
	constructor(fps: number, mass: number, damping: number)
	{
		this.mass = mass;
		this.damping = damping;
		this.frameTime = 1 / fps;
		this.offset = 0;
	}

	public setFPS(value: number): void
	{
		this.frameTime = 1 / value;
	}

	public lastFrame(): any
	{
		return this.cache[this.cache.length - 1];
	}

	/**
	 * Generates frames between last simulation call and the current one
	 * @param {timeStep} timeStep 
	 */
	public generateFrames(timeStep: number): void
	{
		// Update cache
		// Find out how many frames needs to be generated
		let totalTimeStep = this.offset + timeStep;
		let framesToGenerate = Math.floor(totalTimeStep / this.frameTime);
		this.offset = totalTimeStep % this.frameTime;

		// Generate simulation frames
		if (framesToGenerate > 0)
		{
			for (let i = 0; i < framesToGenerate; i++)
			{
				this.cache.push(this.getFrame(i + 1 === framesToGenerate));
			}
			this.cache = this.cache.slice(-2);
		}
	}

	public abstract getFrame(isLastFrame: boolean): any;
	public abstract simulate(timeStep: number): void;
}