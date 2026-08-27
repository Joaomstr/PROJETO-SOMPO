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
import { SimulatorBase } from './SimulatorBase';
import { SimulationFrame } from './SimulationFrame';
import { spring } from '../../core/FunctionLibrary';

export class SpringSimulator extends SimulatorBase
{
	public position: number;
	public velocity: number;
	public target: number;
	public cache: SimulationFrame[];
	
	constructor(fps: number, mass: number, damping: number, startPosition: number = 0, startVelocity: number = 0)
	{
		// Construct base
		super(fps, mass, damping);

		// Simulated values
		this.position = startPosition;
		this.velocity = startVelocity;

		// Simulation parameters
		this.target = 0;

		// Initialize cache by pushing two frames
		this.cache = []; // At least two frames
		for (let i = 0; i < 2; i++)
		{
			this.cache.push(
				new SimulationFrame(startPosition, startVelocity),
			);
		}
	}

	/**
	 * Advances the simulation by given time step
	 * @param {number} timeStep 
	 */
	public simulate(timeStep: number): void
	{
		// Generate new frames
		this.generateFrames(timeStep);

		// Return values interpolated between cached frames
		this.position = THREE.MathUtils.lerp(this.cache[0].position, this.cache[1].position, this.offset / this.frameTime);
		this.velocity = THREE.MathUtils.lerp(this.cache[0].velocity, this.cache[1].velocity, this.offset / this.frameTime);
	}

	/**
	 * Gets another simulation frame
	 */
	public getFrame(isLastFrame: boolean): SimulationFrame
	{
		return spring(this.lastFrame().position, this.target, this.lastFrame().velocity, this.mass, this.damping);
	}
}