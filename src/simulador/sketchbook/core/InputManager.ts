import { World } from '../world/World';
import { IInputReceiver } from '../interfaces/IInputReceiver';
import { EntityType } from '../enums/EntityType';
import { IUpdatable } from '../interfaces/IUpdatable';

export class InputManager implements IUpdatable
{
	public updateOrder: number = 3;

	public world: World;
	public domElement: any;
	public pointerLock: any;
	public isLocked: boolean;
	public inputReceiver!: IInputReceiver;

	public boundOnMouseDown: (evt: any) => void;
	public boundOnMouseMove: (evt: any) => void;
	public boundOnMouseUp: (evt: any) => void;
	public boundOnMouseWheelMove: (evt: any) => void;
	public boundOnPointerlockChange: (evt: any) => void;
	public boundOnPointerlockError: (evt: any) => void;
	public boundOnKeyDown: (evt: any) => void;
	public boundOnKeyUp: (evt: any) => void;
	public boundOnBlur: (evt: any) => void;

	/** Teclas fisicamente pressionadas neste momento. */
	private pressed: Set<string> = new Set();
	
	constructor(world: World, domElement: HTMLElement)
	{
		this.world = world;
		this.pointerLock = world.params.Pointer_Lock;
		this.domElement = domElement || document.body;
		this.isLocked = false;
		
		// Bindings for later event use
		// Mouse
		this.boundOnMouseDown = (evt) => this.onMouseDown(evt);
		this.boundOnMouseMove = (evt) => this.onMouseMove(evt);
		this.boundOnMouseUp = (evt) => this.onMouseUp(evt);
		this.boundOnMouseWheelMove = (evt) => this.onMouseWheelMove(evt);

		// Pointer lock
		this.boundOnPointerlockChange = (evt) => this.onPointerlockChange(evt);
		this.boundOnPointerlockError = (evt) => this.onPointerlockError(evt);

		// Keys
		this.boundOnKeyDown = (evt) => this.onKeyDown(evt);
		this.boundOnKeyUp = (evt) => this.onKeyUp(evt);
		this.boundOnBlur = () => this.releaseAllKeys();

		// O teclado e ouvido no CANVAS, nao no documento. No Sketchbook o motor
		// era a pagina inteira; aqui existe um formulario ao lado, e o operador
		// precisa digitar o token do dispositivo sem que a maquina saia andando.
		if (this.domElement.tabIndex < 0) this.domElement.tabIndex = 0;

		this.domElement.addEventListener('mousedown', this.boundOnMouseDown, false);
		this.domElement.addEventListener('wheel', this.boundOnMouseWheelMove, { passive: true });
		document.addEventListener('pointerlockchange', this.boundOnPointerlockChange, false);
		document.addEventListener('pointerlockerror', this.boundOnPointerlockError, false);

		// Keys
		this.domElement.addEventListener('keydown', this.boundOnKeyDown, false);
		this.domElement.addEventListener('keyup', this.boundOnKeyUp, false);
		window.addEventListener('blur', this.boundOnBlur, false);

		world.registerUpdatable(this);
	}

	public update(timestep: number, unscaledTimeStep: number): void
	{
		if (this.inputReceiver === undefined && this.world !== undefined && this.world.cameraOperator !== undefined)
		{
			this.setInputReceiver(this.world.cameraOperator);
		}

		this.inputReceiver?.inputReceiverUpdate(unscaledTimeStep);
	}

	public setInputReceiver(receiver: IInputReceiver): void
	{
		this.inputReceiver = receiver;
		this.inputReceiver.inputReceiverInit();
	}

	public setPointerLock(enabled: boolean): void
	{
		this.pointerLock = enabled;
	}

	public onPointerlockChange(event: MouseEvent): void
	{
		if (document.pointerLockElement === this.domElement)
		{
			this.domElement.addEventListener('mousemove', this.boundOnMouseMove, false);
			this.domElement.addEventListener('mouseup', this.boundOnMouseUp, false);
			this.isLocked = true;
		}
		else
		{
			this.domElement.removeEventListener('mousemove', this.boundOnMouseMove, false);
			this.domElement.removeEventListener('mouseup', this.boundOnMouseUp, false);
			this.isLocked = false;
		}
	}

	public onPointerlockError(event: MouseEvent): void
	{
		console.error('PointerLockControls: Unable to use Pointer Lock API');
	}

	public onMouseDown(event: MouseEvent): void
	{
		if (this.pointerLock)
		{
			this.domElement.requestPointerLock();
		}
		else
		{
			this.domElement.addEventListener('mousemove', this.boundOnMouseMove, false);
			this.domElement.addEventListener('mouseup', this.boundOnMouseUp, false);
		}

		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleMouseButton(event, 'mouse' + event.button, true);
		}
	}

	public onMouseMove(event: MouseEvent): void
	{
		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleMouseMove(event, event.movementX, event.movementY);
		}
	}

	public onMouseUp(event: MouseEvent): void
	{
		if (!this.pointerLock)
		{
			this.domElement.removeEventListener('mousemove', this.boundOnMouseMove, false);
			this.domElement.removeEventListener('mouseup', this.boundOnMouseUp, false);
		}

		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleMouseButton(event, 'mouse' + event.button, false);
		}
	}

	public onKeyDown(event: KeyboardEvent): void
	{
		this.pressed.add(event.code);
		if (InputManager.gameKeys.has(event.code)) event.preventDefault();
		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleKeyboardEvent(event, event.code, true);
		}
	}

	public onKeyUp(event: KeyboardEvent): void
	{
		this.pressed.delete(event.code);
		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleKeyboardEvent(event, event.code, false);
		}
	}

	/**
	 * Solta todas as teclas.
	 *
	 * Sem isso, trocar de aba com o acelerador pressionado deixaria a maquina
	 * acelerando sozinha ate bater: o `keyup` nunca chega quando a janela
	 * perde o foco.
	 */
	public releaseAllKeys(): void
	{
		for (const code of this.pressed)
		{
			this.inputReceiver?.handleKeyboardEvent(new KeyboardEvent('keyup', { code }), code, false);
		}
		this.pressed.clear();
	}

	/**
	 * Aciona um comando como se a tecla tivesse sido pressionada — e o que faz
	 * os botoes na tela funcionarem em aparelho de toque, sem duplicar a
	 * logica de nenhum comando.
	 */
	public pressVirtual(code: string, pressed: boolean): void
	{
		const event = new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code });
		if (pressed) this.pressed.add(code); else this.pressed.delete(code);
		this.inputReceiver?.handleKeyboardEvent(event, code, pressed);
	}

	public dispose(): void
	{
		this.releaseAllKeys();
		this.domElement.removeEventListener('mousedown', this.boundOnMouseDown, false);
		this.domElement.removeEventListener('wheel', this.boundOnMouseWheelMove);
		this.domElement.removeEventListener('keydown', this.boundOnKeyDown, false);
		this.domElement.removeEventListener('keyup', this.boundOnKeyUp, false);
		this.domElement.removeEventListener('mousemove', this.boundOnMouseMove, false);
		this.domElement.removeEventListener('mouseup', this.boundOnMouseUp, false);
		document.removeEventListener('pointerlockchange', this.boundOnPointerlockChange, false);
		document.removeEventListener('pointerlockerror', this.boundOnPointerlockError, false);
		window.removeEventListener('blur', this.boundOnBlur, false);
		if (document.pointerLockElement === this.domElement) document.exitPointerLock();
	}

	/** Teclas que nao podem rolar a pagina enquanto se dirige. */
	private static gameKeys = new Set([
		'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyF', 'KeyV', 'KeyR', 'KeyC', 'KeyX',
		'Space', 'ShiftLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
	]);

	public onMouseWheelMove(event: WheelEvent): void
	{
		if (this.inputReceiver !== undefined)
		{
			this.inputReceiver.handleMouseWheel(event, event.deltaY);
		}
	}
}