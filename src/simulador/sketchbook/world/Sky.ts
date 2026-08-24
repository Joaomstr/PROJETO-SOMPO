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
	/**
	 * Fator de conversao das intensidades do Sketchbook original.
	 *
	 * O Sketchbook foi escrito para three r120, onde a luz ainda era a
	 * "legada": a partir do r155 o renderizador passou a ser fisicamente
	 * correto e a MESMA intensidade rende π vezes menos. Era essa a razao de a
	 * cena estar escura — os numeros do original (sol 2,5 e hemisferica
	 * 0,3–0,9) estavam sendo usados crus num renderizador novo. Multiplicados
	 * por π, a iluminacao volta a ser pixel por pixel a do projeto original.
	 */
	private static readonly LUZ_LEGADA = Math.PI;
	/** Sol a pino: o `lightIntensity: 2.5` do Sketchbook, convertido. */
	private static readonly SOL_ZENITE = 2.5 * Sky.LUZ_LEGADA;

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

	/** Exposicao da cena. 1 = a do Sketchbook original. */
	set brilho(value: number) {
		this._brilho = THREE.MathUtils.clamp(value, 0.3, 2.5);
		this.refreshSunColor();
	}

	get brilho(): number {
		return this._brilho;
	}

	private _phi: number = 50;
	private _theta: number = 145;
	private _rain: number = 0;
	private _brilho: number = 1;

	private hemiLight: THREE.HemisphereLight;
	private maxHemiIntensity: number = 0.9 * Sky.LUZ_LEGADA;
	private minHemiIntensity: number = 0.3 * Sky.LUZ_LEGADA;

	private skyMesh: THREE.Mesh;
	private skyMaterial: THREE.ShaderMaterial;
	private fog: THREE.FogExp2;
	private pmrem: THREE.PMREMGenerator;
	private ambiente: THREE.Texture | null = null;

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
			lightIntensity: Sky.SOL_ZENITE,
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

		this.pmrem = new THREE.PMREMGenerator(world.renderer);

		this.refreshSunPosition();
		this.refreshSunColor();
		this.refreshFog();
		this.refreshEnvironment();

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
		this.pmrem.dispose();
		this.ambiente?.dispose();
		this.world.graphicsWorld.environment = null;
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

		// No zenite a luz e exatamente a do Sketchbook; o resto do dia so desce
		// a partir dai. O Sketchbook tinha sol fixo, aqui a hora e regulavel.
		const intensidade = Sky.SOL_ZENITE * (0.25 + altura * 0.75) * (1 - this._rain * 0.55);
		for (const luz of this.csm.lights)
		{
			luz.color.copy(cor);
			luz.intensity = intensidade;
		}
		this.world.renderer.toneMappingExposure = this._brilho * (1 - this._rain * 0.15);
		this.refreshEnvironment();
	}

	/**
	 * Reflexo do ceu, pre-filtrado, como iluminacao ambiente da cena.
	 *
	 * Sem isto o `MeshStandardMaterial` so recebe a luz direta do sol e a
	 * hemisferica: tudo que esta na sombra fica quase preto e o plastico das
	 * pecas perde o brilho — o dia inteiro parece nublado. Com o ceu virando
	 * mapa de ambiente, a sombra recebe a luz do ceu, que e o que acontece de
	 * verdade num campo aberto.
	 *
	 * O custo e um render fora do laco, so quando o sol muda — nao por quadro.
	 */
	public refreshEnvironment(): void
	{
		if (this.pmrem === undefined) return;

		const copia = new THREE.Mesh(
			new THREE.SphereGeometry(10, 16, 8),
			new THREE.ShaderMaterial({
				uniforms: THREE.UniformsUtils.clone(this.skyMaterial.uniforms),
				fragmentShader: SkyShader.fragmentShader,
				vertexShader: SkyShader.vertexShader,
				side: THREE.BackSide
			})
		);
		const cena = new THREE.Scene();
		cena.add(copia);

		const alvo = this.pmrem.fromScene(cena);
		this.ambiente?.dispose();
		this.ambiente = alvo.texture;
		this.world.graphicsWorld.environment = alvo.texture;
		this.world.graphicsWorld.environmentIntensity = 0.5;

		copia.geometry.dispose();
		(copia.material as THREE.Material).dispose();
	}

	public refreshFog(): void
	{
		const altura = Math.max(0, Math.sin(this._phi * Math.PI / 180));
		this.fog.density = 0.0011 + this._rain * 0.0052 + (1 - altura) * 0.001;
		this.fog.color.setRGB(0.66, 0.74, 0.82);
		if (this._rain > 0) this.fog.color.lerp(new THREE.Color(0x87929c), this._rain * 0.8);
	}
}
