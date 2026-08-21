import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import * as Utils from '../../core/FunctionLibrary';
import { ICollider } from '../../interfaces/ICollider';
import { Object3D } from 'three';

/**
 * Colisor de malha exata.
 *
 * O Sketchbook original delegava a conversao para a biblioteca
 * `three-to-cannon`, que trabalhava com `THREE.Geometry` — classe removida do
 * three moderno. Aqui a conversao e feita direto do `BufferGeometry`, que e o
 * unico formato que o three usa hoje: posicoes viram vertices e o indice vira
 * a lista de triangulos. O resultado e o mesmo `CANNON.Trimesh`.
 */
export class TrimeshCollider implements ICollider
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
			rotation: mesh.quaternion,
			friction: 0.3
		};
		options = Utils.setDefaults(options, defaults);
		this.options = options;

		let mat = new CANNON.Material('triMat');
		mat.friction = options.friction;

		const shape = TrimeshCollider.paraTrimesh((this.mesh as THREE.Mesh).geometry);

		let physBox = new CANNON.Body({
			mass: options.mass,
			position: new CANNON.Vec3(options.position.x, options.position.y, options.position.z),
			quaternion: new CANNON.Quaternion(
				options.rotation.x,
				options.rotation.y,
				options.rotation.z,
				options.rotation.w
			),
			shape
		});

		physBox.material = mat;

		this.body = physBox;
	}

	/** Converte qualquer `BufferGeometry` em `CANNON.Trimesh`. */
	public static paraTrimesh(geometria: THREE.BufferGeometry): CANNON.Trimesh
	{
		const posicoes = geometria.attributes['position'] as THREE.BufferAttribute;
		const vertices: number[] = [];
		for (let i = 0; i < posicoes.count; i++)
		{
			vertices.push(posicoes.getX(i), posicoes.getY(i), posicoes.getZ(i));
		}

		let indices: number[];
		if (geometria.index)
		{
			indices = Array.from(geometria.index.array as ArrayLike<number>);
		}
		else
		{
			// Geometria sem indice: os triangulos sao os vertices em sequencia.
			indices = [];
			for (let i = 0; i < posicoes.count; i++) indices.push(i);
		}

		return new CANNON.Trimesh(vertices, indices);
	}
}
