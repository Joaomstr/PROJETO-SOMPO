import * as THREE from 'three';
import { Body, MundoFisico, Vec3 } from '../physics/motor';

import { CameraOperator } from '../core/CameraOperator';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

import { InputManager } from '../core/InputManager';
import * as Utils from '../core/FunctionLibrary';
import { LoadingManager } from '../core/LoadingManager';
import { InfoStack } from '../core/InfoStack';
import { UIManager } from '../core/UIManager';
import { IWorldEntity } from '../interfaces/IWorldEntity';
import { IUpdatable } from '../interfaces/IUpdatable';
import { Character } from '../characters/Character';
import { Path } from './Path';
import { CollisionGroups } from '../enums/CollisionGroups';
import { BoxCollider } from '../physics/colliders/BoxCollider';
import { TrimeshCollider } from '../physics/colliders/TrimeshCollider';
import { Vehicle } from '../vehicles/Vehicle';
import { Scenario } from './Scenario';
import { Sky } from './Sky';
import { Ocean } from './Ocean';
import { METADE } from '@/dominio/campo3d/terreno';

/**
 * O mundo do Sketchbook, adaptado ao portal.
 *
 * O QUE FOI PRESERVADO
 * O laco de quadro e o mesmo do original, inclusive na parte que parece
 * estranha: ele mede TRES tempos separados — o que o navegador levou para
 * chamar o quadro, o que a logica levou e o que o desenho levou — e soma os
 * tres. Isso existe porque a fisica roda em passo fixo por baixo; com passo
 * variavel a suspensao de uma maquina pesada oscila e a roda atravessa o chao
 * em computador lento. A escala de tempo, os `updatables` ordenados, o
 * respawn por fora de limites e o carregamento de cenario por `.glb` seguem
 * identicos.
 *
 * O QUE MUDOU, E POR QUE
 *  - O original criava o proprio HTML com jQuery, tela de carregamento, painel
 *    dat.gui e caixas do sweetalert. Aqui a interface e React: o mundo recebe
 *    um elemento e so desenha dentro dele. Nada de DOM fora do canvas.
 *  - `Stats` e `Detector` sairam: sao ferramentas de demonstracao, e o Detector
 *    checa WebGL de um jeito que nao vale mais.
 *  - O motor de fisica e o Rapier, por tras da ponte em `physics/motor.ts`.
 *    Como ele exige inicializacao assincrona do WASM, ninguem constroi um
 *    `World` sem antes `await garantirFisica()`.
 *  - Os ganchos por corpo do motor antigo (`preStep`/`postStep`) viraram um
 *    registro explicito na ponte: `antesDoPasso` e `depoisDoPasso`.
 *  - Existe `dispose()`: a tela do React monta e desmonta, e sem descarte
 *    cada visita vazaria um contexto WebGL.
 */
export class World
{
	public renderer: THREE.WebGLRenderer;
	public camera: THREE.PerspectiveCamera;
	public composer: EffectComposer;
	public graphicsWorld: THREE.Scene;
	public sky: Sky;
	public physicsWorld: MundoFisico;
	public parallelPairs: any[];
	public physicsFrameRate: number;
	public physicsFrameTime: number;
	public physicsMaxPrediction: number;
	public clock: THREE.Clock;
	public renderDelta: number;
	public logicDelta: number;
	public requestDelta: number = 0;
	public sinceLastFrame: number;
	public justRendered: boolean;
	public params: any;
	public inputManager: InputManager;
	public cameraOperator: CameraOperator;
	public timeScaleTarget: number = 1;
	public console: InfoStack;
	public scenarios: Scenario[] = [];
	public characters: Character[] = [];
	public vehicles: Vehicle[] = [];
	public paths: Path[] = [];
	public updatables: IUpdatable[] = [];

	/** Elemento que hospeda o canvas — normalmente uma `div` do React. */
	public readonly container: HTMLElement;

	private lastScenarioID: string | undefined;
	private running = false;
	private disposed = false;
	private fxaaPass: ShaderPass;
	private resizeObserver: ResizeObserver;

	constructor(container: HTMLElement, worldScenePath?: string)
	{
		this.container = container;

		// Renderer
		this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.0;
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		this.renderer.domElement.style.display = 'block';
		this.renderer.domElement.style.width = '100%';
		this.renderer.domElement.style.height = '100%';
		this.renderer.domElement.style.outline = 'none';
		container.appendChild(this.renderer.domElement);

		// Three.js scene
		this.graphicsWorld = new THREE.Scene();
		this.camera = new THREE.PerspectiveCamera(80, 1, 0.25, 3000);

		// Passes
		const renderPass = new RenderPass(this.graphicsWorld, this.camera);
		this.fxaaPass = new ShaderPass(FXAAShader);

		this.composer = new EffectComposer(this.renderer);
		this.composer.addPass(renderPass);
		this.composer.addPass(this.fxaaPass);

		// Physics — o Rapier ja tem que estar inicializado (veja src/simulador/fisica.ts).
		this.physicsWorld = new MundoFisico({ gravity: new Vec3(0, -9.81, 0) });

		this.parallelPairs = [];
		this.physicsFrameRate = 60;
		this.physicsFrameTime = 1 / this.physicsFrameRate;
		this.physicsMaxPrediction = this.physicsFrameRate;

		// RenderLoop
		this.clock = new THREE.Clock();
		this.renderDelta = 0;
		this.logicDelta = 0;
		this.sinceLastFrame = 0;
		this.justRendered = false;

		this.params = {
			Pointer_Lock: true,
			Mouse_Sensitivity: 0.3,
			Time_Scale: 1,
			Shadows: true,
			FXAA: true,
			Debug_Physics: false,
			Debug_FPS: false,
			Sun_Elevation: 50,
			Sun_Rotation: 145,
		};

		this.console = new InfoStack();

		// Initialization
		this.inputManager = new InputManager(this, this.renderer.domElement);
		this.cameraOperator = new CameraOperator(this, this.camera, this.params.Mouse_Sensitivity);
		this.sky = new Sky(this);

		this.resizeObserver = new ResizeObserver(() => this.onWindowResize());
		this.resizeObserver.observe(container);
		this.onWindowResize();

		if (worldScenePath !== undefined)
		{
			const loadingManager = new LoadingManager(this);
			loadingManager.onFinishedCallback = () =>
			{
				this.update(1, 1);
				this.setTimeScale(1);
				UIManager.reportReady();
			};
			loadingManager.loadGLTF(worldScenePath, (gltf) => this.loadScene(loadingManager, gltf));
		}

		this.start();
	}

	public onWindowResize(): void
	{
		const width = Math.max(1, this.container.clientWidth);
		const height = Math.max(1, this.container.clientHeight);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(width, height, false);

		const pixelRatio = this.renderer.getPixelRatio();
		(this.fxaaPass.material.uniforms as Record<string, { value: any }>)['resolution']!.value.set(
			1 / (width * pixelRatio),
			1 / (height * pixelRatio)
		);
		this.composer.setSize(width * pixelRatio, height * pixelRatio);
	}

	/* ------------------------------------------------------------------ */
	/* Ciclo de vida                                                       */
	/* ------------------------------------------------------------------ */

	public start(): void
	{
		if (this.running || this.disposed) return;
		this.running = true;
		this.clock.getDelta();
		this.render(this);
	}

	public pause(): void
	{
		this.running = false;
	}

	public dispose(): void
	{
		this.disposed = true;
		this.running = false;
		this.resizeObserver.disconnect();
		this.inputManager.dispose();
		this.sky.dispose();
		this.composer.dispose();
		this.renderer.dispose();
		this.renderer.domElement.remove();
		// O mundo do Rapier vive no WASM: sem liberar, cada visita a tela deixa
		// um mundo inteiro para tras na memoria linear.
		this.physicsWorld.descartar();
	}

	// Update
	// Handles all logic updates.
	public update(timeStep: number, unscaledTimeStep: number): void
	{
		this.updatePhysics(timeStep);

		// Update registred objects
		this.updatables.forEach((entity) => {
			entity.update(timeStep, unscaledTimeStep);
		});

		// Lerp time scale
		this.params.Time_Scale = THREE.MathUtils.lerp(this.params.Time_Scale, this.timeScaleTarget, 0.2);
	}

	/**
	 * Avanca a fisica.
	 *
	 * O QUE MUDOU COM O RAPIER
	 * O motor de fisica original chamava `body.preStep()` e `body.postStep()`
	 * por corpo, dentro do proprio passo; a versao seguinte removeu os ganchos e este
	 * laco passou a percorrer `physicsWorld.bodies` chamando-os a mao. Com o
	 * Rapier isso deixa de ser possivel — os corpos vivem dentro do WASM — e
	 * tambem deixa de ser necessario: a ponte (`physics/motor.ts`) tem um
	 * registro EXPLICITO por corpo (`antesDoPasso` / `depoisDoPasso`) e chama
	 * os dois em volta do passo, com o `updateVehicle` de cada veiculo no meio,
	 * que e onde o Rapier exige que ele esteja.
	 *
	 * Resultado: este metodo voltou a ser o que sempre deveria ter sido — um
	 * passo de fisica e a checagem de quem saiu do campo.
	 */
	public updatePhysics(timeStep: number): void
	{
		this.physicsWorld.step(this.physicsFrameTime, timeStep, this.physicsMaxPrediction);

		this.characters.forEach((char) => {
			if (this.isOutOfBounds(char.characterCapsule.body.position))
			{
				this.outOfBoundsRespawn(char.characterCapsule.body);
			}
		});

		this.vehicles.forEach((vehicle) => {
			if (this.isOutOfBounds(vehicle.rayCastVehicle.chassisBody.position))
			{
				let worldPos = new THREE.Vector3();
				vehicle.spawnPoint.getWorldPosition(worldPos);
				worldPos.y += 1;
				this.outOfBoundsRespawn(vehicle.rayCastVehicle.chassisBody, Utils.vetorFisico(worldPos));
			}
		});
	}

	/**
	 * Limites do campo.
	 *
	 * No original os numeros eram os do `world.glb`. Aqui sao os da fazenda, e
	 * saem de `terreno.ts` em vez de constante: o campo pode trocar de tamanho
	 * em tempo de execucao quando uma grade de MDE real e carregada, e um
	 * limite congelado deixaria a maquina cair fora do mapa de alturas novo.
	 */
	public isOutOfBounds(position: Vec3): boolean
	{
		const borda = METADE + 20;
		const dentro = position.x > -borda && position.x < borda &&
					position.z > -borda && position.z < borda &&
					position.y > -40;

		return !dentro;
	}

	public outOfBoundsRespawn(body: Body, position?: Vec3): void
	{
		let newPos = position || new Vec3(0, 16, 0);

		body.position.copy(newPos);
		body.previousPosition.copy(newPos);
		body.interpolatedPosition.copy(newPos);
		body.quaternion.set(0, 0, 0, 1);
		body.previousQuaternion.set(0, 0, 0, 1);
		body.interpolatedQuaternion.set(0, 0, 0, 1);
		body.velocity.setZero();
		body.angularVelocity.setZero();
	}

	/**
	 * Rendering loop.
	 * Implements fps limiter and frame-skipping
	 * Calls world's "update" function before rendering.
	 */
	public render(world: World): void
	{
		if (!this.running) return;
		this.requestDelta = this.clock.getDelta();

		requestAnimationFrame(() =>
		{
			world.render(world);
		});

		// Getting timeStep
		let unscaledTimeStep = (this.requestDelta + this.renderDelta + this.logicDelta);
		unscaledTimeStep = Math.min(unscaledTimeStep, 1 / 30);    // min 30 fps
		let timeStep = unscaledTimeStep * this.params.Time_Scale;

		// Logic
		world.update(timeStep, unscaledTimeStep);

		// Measuring logic time
		this.logicDelta = this.clock.getDelta();

		// Frame limiting
		let interval = 1 / 60;
		this.sinceLastFrame += this.requestDelta + this.renderDelta + this.logicDelta;
		this.sinceLastFrame %= interval;

		// Actual rendering with a FXAA ON/OFF switch
		if (this.params.FXAA) this.composer.render();
		else this.renderer.render(this.graphicsWorld, this.camera);

		// Measuring render time
		this.renderDelta = this.clock.getDelta();
	}

	public setTimeScale(value: number): void
	{
		this.params.Time_Scale = value;
		this.timeScaleTarget = value;
	}

	public add(worldEntity: IWorldEntity): void
	{
		worldEntity.addToWorld(this);
		this.registerUpdatable(worldEntity);
	}

	public registerUpdatable(registree: IUpdatable): void
	{
		this.updatables.push(registree);
		this.updatables.sort((a, b) => (a.updateOrder > b.updateOrder) ? 1 : -1);
	}

	public remove(worldEntity: IWorldEntity): void
	{
		worldEntity.removeFromWorld(this);
		this.unregisterUpdatable(worldEntity);
	}

	public unregisterUpdatable(registree: IUpdatable): void
	{
		Utils.pull(this.updatables, registree);
	}

	public loadScene(loadingManager: LoadingManager, gltf: any): void
	{
		gltf.scene.traverse((child: any) => {
			if (child.hasOwnProperty('userData'))
			{
				if (child.type === 'Mesh')
				{
					Utils.setupMeshProperties(child);
					this.sky.csm.setupMaterial(child.material);

					if (child.material.name === 'ocean')
					{
						this.registerUpdatable(new Ocean(child, this));
					}
				}

				if (child.userData.hasOwnProperty('data'))
				{
					if (child.userData.data === 'physics')
					{
						if (child.userData.hasOwnProperty('type'))
						{
							// Convex doesn't work! Stick to boxes!
							if (child.userData.type === 'box')
							{
								let phys = new BoxCollider({size: new THREE.Vector3(child.scale.x, child.scale.y, child.scale.z)});
								phys.body.position.copy(Utils.vetorFisico(child.position));
								phys.body.quaternion.copy(Utils.quaternioFisico(child.quaternion));
								phys.body.updateAABB();

								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders;
								});

								this.physicsWorld.addBody(phys.body);
							}
							else if (child.userData.type === 'trimesh')
							{
								let phys = new TrimeshCollider(child, {});
								this.physicsWorld.addBody(phys.body);
							}

							child.visible = false;
						}
					}

					if (child.userData.data === 'path')
					{
						this.paths.push(new Path(child));
					}

					if (child.userData.data === 'scenario')
					{
						this.scenarios.push(new Scenario(child, this));
					}
				}
			}
		});

		this.graphicsWorld.add(gltf.scene);

		// Launch default scenario
		let defaultScenarioID: string | undefined;
		for (const scenario of this.scenarios) {
			if (scenario.default) {
				defaultScenarioID = scenario.id;
				break;
			}
		}
		if (defaultScenarioID !== undefined) this.launchScenario(defaultScenarioID, loadingManager);
	}

	public launchScenario(scenarioID: string, loadingManager?: LoadingManager): void
	{
		this.lastScenarioID = scenarioID;

		this.clearEntities();

		// Launch default scenario
		if (!loadingManager) loadingManager = new LoadingManager(this);
		for (const scenario of this.scenarios) {
			if (scenario.id === scenarioID || scenario.spawnAlways) {
				scenario.launch(loadingManager, this);
			}
		}
	}

	public restartScenario(): void
	{
		if (this.lastScenarioID !== undefined)
		{
			document.exitPointerLock();
			this.launchScenario(this.lastScenarioID);
		}
		else
		{
			console.warn('Can\'t restart scenario. Last scenarioID is undefined.');
		}
	}

	public clearEntities(): void
	{
		for (let i = 0; i < this.characters.length; i++) {
			this.remove(this.characters[i]!);
			i--;
		}

		for (let i = 0; i < this.vehicles.length; i++) {
			this.remove(this.vehicles[i]!);
			i--;
		}
	}

	public scrollTheTimeScale(scrollAmount: number): void
	{
		// Changing time scale with scroll wheel
		const timeScaleBottomLimit = 0.003;
		const timeScaleChangeSpeed = 1.3;

		if (scrollAmount > 0)
		{
			this.timeScaleTarget /= timeScaleChangeSpeed;
			if (this.timeScaleTarget < timeScaleBottomLimit) this.timeScaleTarget = 0;
		}
		else
		{
			this.timeScaleTarget *= timeScaleChangeSpeed;
			if (this.timeScaleTarget < timeScaleBottomLimit) this.timeScaleTarget = timeScaleBottomLimit;
			this.timeScaleTarget = Math.min(this.timeScaleTarget, 1);
		}
	}

	/**
	 * Publica a lista de comandos ativos.
	 *
	 * No original isto montava HTML e escrevia num painel proprio. Agora o
	 * mundo apenas ANUNCIA quais teclas valem no contexto atual, e a interface
	 * React decide como mostrar — inclusive em tela cheia.
	 */
	public updateControls(controls: Array<{ keys: string[]; desc: string }>): void
	{
		UIManager.reportControls(controls);
	}
}
