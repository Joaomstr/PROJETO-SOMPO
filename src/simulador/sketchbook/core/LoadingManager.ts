import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LoadingTrackerEntry } from './LoadingTrackerEntry';
import { UIManager } from './UIManager';
import { Scenario } from '../world/Scenario';
import { World } from '../world/World';

/**
 * Carregamento de modelos `.glb`.
 *
 * Igual ao original no essencial: cada arquivo vira uma entrada no rastreador,
 * o tempo do mundo fica em zero enquanto carrega e volta a 1 quando termina —
 * e isso importa, porque sem parar o tempo a maquina cai pelo chao enquanto o
 * cenario ainda nem existe.
 *
 * O que saiu foi a caixa de dialogo do sweetalert com o texto do cenario: a
 * apresentacao agora e da interface React, que ja tem o roteiro da
 * demonstracao ao lado da cena.
 */
export class LoadingManager
{
	public firstLoad: boolean = true;
	public onFinishedCallback: (() => void) | undefined;

	private world: World;
	private gltfLoader: GLTFLoader;
	private loadingTracker: LoadingTrackerEntry[] = [];

	constructor(world: World)
	{
		this.world = world;
		this.gltfLoader = new GLTFLoader();

		this.world.setTimeScale(0);
		UIManager.reportProgress(0);
	}

	public loadGLTF(path: string, onLoadingFinished: (gltf: any) => void): void
	{
		let trackerEntry = this.addLoadingEntry(path);

		this.gltfLoader.load(path,
		(gltf)  =>
		{
			onLoadingFinished(gltf);
			this.doneLoading(trackerEntry);
		},
		(xhr) =>
		{
			if ( xhr.lengthComputable )
			{
				trackerEntry.progress = xhr.loaded / xhr.total;
				UIManager.reportProgress(this.getLoadingPercentage() / 100);
			}
		},
		(error)  =>
		{
			console.error(error);
		});
	}

	public addLoadingEntry(path: string): LoadingTrackerEntry
	{
		let entry = new LoadingTrackerEntry(path);
		this.loadingTracker.push(entry);

		return entry;
	}

	public doneLoading(trackerEntry: LoadingTrackerEntry): void
	{
		trackerEntry.finished = true;
		trackerEntry.progress = 1;
		UIManager.reportProgress(this.getLoadingPercentage() / 100);

		if (this.isLoadingDone())
		{
			if (this.onFinishedCallback !== undefined)
			{
				this.onFinishedCallback();
			}
			else
			{
				this.world.setTimeScale(1);
			}

			UIManager.reportReady();
		}
	}

	public createWelcomeScreenCallback(_scenario: Scenario): void
	{
		if (this.onFinishedCallback === undefined)
		{
			this.onFinishedCallback = () =>
			{
				// Um passo de aquecimento antes de soltar o tempo: assim o
				// primeiro quadro visivel ja tem a maquina apoiada no chao.
				this.world.update(1, 1);
				this.world.setTimeScale(1);
			};
		}
	}

	private getLoadingPercentage(): number
	{
		let total = 0;
		let finished = 0;

		for (const item of this.loadingTracker)
		{
			total++;
			finished += item.progress;
		}

		if (total === 0) return 100;
		return (finished / total) * 100;
	}

	private isLoadingDone(): boolean
	{
		for (const entry of this.loadingTracker) {
			if (!entry.finished) return false;
		}
		return true;
	}
}
