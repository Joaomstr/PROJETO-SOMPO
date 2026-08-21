import { SkyShader } from '../shaders/SkyShader';
import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { World } from './World';
import { IUpdatable } from '../interfaces/IUpdatable';

/**
 * Ceu e sol.
 *
 * O shader de atmosfera e o mesmo do Sketchbook (modelo de Preetham). A troca
 * foi nas sombras: o original usava o pacote `three-csm`, que nao compila com
 * o three moderno. A funcao e identica e hoje vem dentro do proprio three
 * (`examples/jsm/csm`).
 *
 * POR QUE SOMBRA EM CASCATA, E NAO UMA SO
 * O campo tem 800 m de lado. Um unico mapa de sombra esticado nessa distancia
 * daria uma sombra borrada de dois metros embaixo do trator — e a sombra e
 * justamente o que faz a maquina parecer POUSADA no chao em vez de flutuando.
 * A cascata usa tres mapas: um curto e nitido perto da camera e outros dois
 * cobrindo o resto.
 *
 * A hora do dia nao e enfeite. O turno da tarde num talhao com o sol baixo e
 * exatamente quando o operador nao enxerga o barranco.
 */
export class Sky extends THREE.Object3D implements IUpdatable
{
	public updateOrder: number = 5;

	public sunPosition: THREE.Vector3 = new THREE.Vector3();
	public csm: CSM;

	set theta(value: number) {
		this._theta = value;
		this.refreshSunPosition();
	}

	get theta(): number {
		return this._theta;
	}

	set phi(value: number) {
		this._phi = value;
		this.refreshSunPosition();
		this.refreshHemiIntensity();
		this.refreshSunColor();
	}

	get phi(): number {
		return this._phi;
	}

	/** 0 = seco, 1 = temporal. Engrossa a atmosfera e apaga o sol. */
	set rain(value: number) {
		this._rain = THREE.MathUtils.clamp(value, 0, 1);
		this.refreshSunPosition();
		this.refreshHemiIntensity();
		this.refreshSunColor();
		this.refreshFog();
	}

	get rain(): number {
		return this._rain;
	}

	private _phi: number = 50;
	private _theta: number = 145;
	private _rain: number = 0;

	private hemiLight: THREE.HemisphereLight;
	private maxHemiIntensity: number = 0.9;
	private minHemiIntensity: number = 0.3;

	private skyMesh: THREE.Mesh;
	private skyMaterial: THREE.ShaderMaterial;
	private fog: THREE.FogExp2;

	private world: World;

	constructor(world: World)
	{
		super();

		this.world = world;

		// Sky material
		this.skyMaterial = new THREE.ShaderMaterial({
			uniforms: THREE.UniformsUtils.clone(SkyShader.uniforms),
			fragmentShader: SkyShader.fragmentShader,
			vertexShader: SkyShader.vertexShader,
			side: THREE.BackSide
		});

		// Mesh
		this.skyMesh = new THREE.Mesh(
			new THREE.SphereGeometry(1000, 24, 12),
			this.skyMaterial
		);
		this.attach(this.skyMesh);

		// Ambient light
		this.hemiLight = new THREE.HemisphereLight( 0xffffff, 0xffffff, 1.0 );
		this.refreshHemiIntensity();
		this.hemiLight.color.setHSL( 0.59, 0.4, 0.6 );
		this.hemiLight.groundColor.setHSL( 0.095, 0.2, 0.75 );
		this.hemiLight.position.set( 0, 50, 0 );
		this.world.graphicsWorld.add( this.hemiLight );

		// Neblina: da profundidade ao campo e some com a distancia de desenho.
		this.fog = new THREE.FogExp2(0xa9c4d8, 0.0013);
		this.world.graphicsWorld.fog = this.fog;

		// Cascata de sombras — a divisao entre cascatas e a mesma proporcao do
		// original (potencias de 1/4), que privilegia nitidez perto da camera.
		const splitsCallback = (amount: number, _near: number, _far: number, target: number[]) =>
		{
			for (let i = amount - 1; i >= 0; i--)
			{
				target.push(Math.pow(1 / 4, i));
			}
		};

		this.csm = new CSM({
			maxFar: 320,
			lightIntensity: 2.2,
			cascades: 3,
			shadowMapSize: 2048,
			camera: world.camera,
			parent: world.graphicsWorld,
			mode: 'custom',
			lightMargin: 240,
			lightFar: 900,
			customSplitsCallback: splitsCallback
		});
		this.csm.fade = true;

		this.refreshSunPosition();
		this.refreshSunColor();
		this.refreshFog();

		world.graphicsWorld.add(this);
		world.registerUpdatable(this);
	}

	public update(_timeScale: number): void
	{
		this.position.copy(this.world.camera.position);
		this.refreshSunPosition();
		this.csm.update();
	}

	public dispose(): void
	{
		this.csm.dispose();
		this.skyMesh.geometry.dispose();
		this.skyMaterial.dispose();
		this.world.graphicsWorld.remove(this.hemiLight);
		this.hemiLight.dispose();
	}

	public refreshSunPosition(): void
	{
		const sunDistance = 10;

		this.sunPosition.x = sunDistance * Math.sin(this._theta * Math.PI / 180) * Math.cos(this._phi * Math.PI / 180);
		this.sunPosition.y = sunDistance * Math.sin(this._phi * Math.PI / 180);
		this.sunPosition.z = sunDistance * Math.cos(this._theta * Math.PI / 180) * Math.cos(this._phi * Math.PI / 180);

		const u = this.skyMaterial.uniforms as Record<string, { value: any }>;
		u['sunPosition']!.value.copy(this.sunPosition);
		u['cameraPos']!.value.copy(this.world.camera.position);
		u['turbidity']!.value = 2.4 + this._rain * 9;
		u['rayleigh']!.value = Math.max(0.35, 2.2 - this._rain * 1.7);

		this.csm.lightDirection.set(-this.sunPosition.x, -this.sunPosition.y, -this.sunPosition.z).normalize();
	}

	public refreshHemiIntensity(): void
	{
		this.hemiLight.intensity = this.minHemiIntensity +
			Math.pow(1 - (Math.abs(this._phi - 90) / 90), 0.25) * (this.maxHemiIntensity - this.minHemiIntensity);
		this.hemiLight.intensity *= 1 + this._rain * 0.2;
	}

	/** Sol quente e fraco no horizonte, branco e forte no pino, cinza na chuva. */
	public refreshSunColor(): void
	{
		const altura = Math.max(0, Math.sin(this._phi * Math.PI / 180));
		const cor = new THREE.Color(0xffb066).lerp(new THREE.Color(0xfff4e0), Math.min(1, altura * 1.8));
		if (this._rain > 0) cor.lerp(new THREE.Color(0x9fb0bd), this._rain * 0.7);

		const intensidade = (0.25 + altura * 2.1) * (1 - this._rain * 0.62);
		for (const luz of this.csm.lights)
		{
			luz.color.copy(cor);
			luz.intensity = intensidade;
		}
		this.world.renderer.toneMappingExposure = 0.95 + altura * 0.25 - this._rain * 0.2;
	}

	public refreshFog(): void
	{
		const altura = Math.max(0, Math.sin(this._phi * Math.PI / 180));
		this.fog.density = 0.0011 + this._rain * 0.0052 + (1 - altura) * 0.001;
		this.fog.color.setRGB(0.66, 0.74, 0.82);
		if (this._rain > 0) this.fog.color.lerp(new THREE.Color(0x87929c), this._rain * 0.8);
	}
}
