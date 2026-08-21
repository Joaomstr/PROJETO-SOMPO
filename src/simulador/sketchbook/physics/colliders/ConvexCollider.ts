import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as Utils from '../../core/FunctionLibrary';
import { ICollider } from '../../interfaces/ICollider';
import { Object3D } from 'three';

/**
 * Colisor convexo.
 *
 * O original montava o poliedro a partir de `THREE.Geometry`, que nao existe
 * mais. A conversao agora sai do `BufferGeometry`, com uma diferenca
 * importante: os vertices sao FUNDIDOS antes (`mergeVertices`). Sem isso cada
 * triangulo traz copias proprias dos seus cantos, o cannon monta um poliedro
 * com vertices duplicados e o contato fica instavel — a caixa treme parada.
 */
export class ConvexCollider implements ICollider
{
	public mesh: any;
	public options: any;
	public body: CANNON.Body;
	public debugModel: any;

	constructor(mesh: Object3D, options: any)
	{
		this.mesh = mesh.clone();

		let defaults = {
			mass: 0,
			position: mesh.position,
			friction: 0.3
		};
		options = Utils.setDefaults(options, defaults);
		this.options = options;

		let mat = new CANNON.Material('convMat');
		mat.friction = options.friction;

		const geometria = mergeVertices((this.mesh as THREE.Mesh).geometry.clone());
		const posicoes = geometria.attributes['position'] as THREE.BufferAttribute;

		const vertices: CANNON.Vec3[] = [];
		for (let i = 0; i < posicoes.count; i++)
		{
			vertices.push(new CANNON.Vec3(posicoes.getX(i), posicoes.getY(i), posicoes.getZ(i)));
		}

		const faces: number[][] = [];
		const indice = geometria.index;
		if (indice)
		{
			for (let i = 0; i < indice.count; i += 3)
			{
				faces.push([indice.getX(i), indice.getX(i + 1), indice.getX(i + 2)]);
			}
		}
		else
		{
			for (let i = 0; i < posicoes.count; i += 3) faces.push([i, i + 1, i + 2]);
		}

		const shape = new CANNON.ConvexPolyhedron({ vertices, faces });

		let physBox = new CANNON.Body({
			mass: options.mass,
			position: new CANNON.Vec3(options.position.x, options.position.y, options.position.z),
			shape
		});

		physBox.material = mat;

		this.body = physBox;
	}
}
