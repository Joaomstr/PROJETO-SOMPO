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
import { PathNode } from './PathNode';

export class Path
{
	public nodes: {[nodeName: string]: PathNode} = {};
	private rootNode: THREE.Object3D;

	constructor(root: THREE.Object3D)
	{
		this.rootNode = root;

		this.rootNode.traverse((child) => {
			this.addNode(child);
		});

		this.connectNodes();
	}

	public addNode(child: any): void
	{
		if (child.hasOwnProperty('userData') && child.userData.hasOwnProperty('data'))
		{
			if (child.userData.data === 'pathNode')
			{
				let node = new PathNode(child, this);
				this.nodes[child.name] = node;
			}
		}
	}

	public connectNodes(): void
	{
		for (const nodeName in this.nodes)
		{
			if (this.nodes.hasOwnProperty(nodeName))
			{
				const node = this.nodes[nodeName];
				node.nextNode = this.nodes[node.object.userData.nextNode];
				node.previousNode = this.nodes[node.object.userData.previousNode];
			}
		}
	}
}