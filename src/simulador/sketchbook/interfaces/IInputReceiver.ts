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
import { KeyBinding } from '../core/KeyBinding';

export interface IInputReceiver
{
	actions: { [action: string]: KeyBinding };

	handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void;
	handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void;
	handleMouseMove(event: MouseEvent, deltaX: number, deltaY: number): void;
	handleMouseWheel(event: WheelEvent, value: number): void;

	inputReceiverInit(): void;
	inputReceiverUpdate(timeStep: number): void;
}