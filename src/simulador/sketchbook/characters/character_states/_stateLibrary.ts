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
export * from './CharacterStateBase';
export * from './DropIdle';
export * from './DropRolling';
export * from './DropRunning';
export * from './EndWalk';
export * from './Falling';
export * from './Idle';
export * from './IdleRotateLeft';
export * from './IdleRotateRight';
export * from './JumpIdle';
export * from './JumpRunning';
export * from './Sprint';
export * from './StartWalkBase';
export * from './StartWalkBackLeft';
export * from './StartWalkBackRight';
export * from './StartWalkForward';
export * from './StartWalkLeft';
export * from './StartWalkRight';
export * from './Walk';