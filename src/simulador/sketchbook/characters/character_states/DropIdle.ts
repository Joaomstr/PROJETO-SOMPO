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
import {
	CharacterStateBase,
	Idle,
	JumpIdle,
	StartWalkForward,
} from './_stateLibrary';
import { ICharacterState } from '../../interfaces/ICharacterState';
import { Character } from '../Character';

export class DropIdle extends CharacterStateBase implements ICharacterState
{
	constructor(character: Character)
	{
		super(character);

		this.character.velocitySimulator.damping = 0.5;
		this.character.velocitySimulator.mass = 7;

		this.character.setArcadeVelocityTarget(0);
		this.playAnimation('drop_idle', 0.1);

		if (this.anyDirection())
		{
			this.character.setState(new StartWalkForward(character));
		}
	}

	public update(timeStep: number): void
	{
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		if (this.animationEnded(timeStep))
		{
			this.character.setState(new Idle(this.character));
		}
		this.fallInAir();
	}

	public onInputChange(): void
	{
		super.onInputChange();
		
		if (this.character.actions.jump.justPressed)
		{
			this.character.setState(new JumpIdle(this.character));
		}

		if (this.anyDirection())
		{
			this.character.setState(new StartWalkForward(this.character));
		}
	}
}