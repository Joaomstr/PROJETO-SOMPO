import { i as __toESM } from "../_runtime.mjs";
import { n as require_react, r as require_jsx_runtime } from "../_libs/react+tanstack__react-query.mjs";
import { B as Minimize, J as LoaderCircle, at as Expand } from "../_libs/lucide-react.mjs";
import { A as Matrix4, B as PointsMaterial, C as Euler, D as HemisphereLight, E as Group, F as MeshStandardMaterial, G as SphereGeometry, H as Scene, I as Object3D, J as Vector2, K as TorusGeometry, L as PerspectiveCamera, M as MeshBasicMaterial, N as MeshLambertMaterial, O as InstancedMesh, P as MeshPhongMaterial, R as PlaneGeometry, S as CylinderGeometry, T as FogExp2, U as ShaderMaterial, V as Quaternion, Y as Vector3, _ as BufferGeometry, a as EffectComposer, b as Color, c as mergeGeometries, d as AnimationClip, f as AnimationMixer, g as BufferAttribute, h as BoxGeometry, i as RenderPass, j as Mesh, k as MathUtils, l as PMREMGenerator, m as Box3, n as GLTFLoader, o as ShaderPass, p as AxesHelper, q as UniformsUtils, r as FXAAShader, t as CSM, u as WebGLRenderer, v as CircleGeometry, x as ConeGeometry, y as Clock, z as Points } from "../_libs/three.mjs";
import { C as fracaoTorque, E as montarMaquina, O as roda, S as encharcamentoEm, T as material, _ as chapaM, a as ESTRADA, b as distanciaAguaM, c as PARTIDA, f as SEDE, h as blocoM, i as ENCOSTA, k as rolamentoEm, l as PASSO_M, m as atritoEm, n as COR, o as LAGO, p as alturaEm, r as CORREGO, s as NIVEL_AGUA, u as PEDREGULHO, v as cilindro, x as distanciaEstrada, y as criarEstadoVeiculo } from "./maquinas-B9d5G7eX.mjs";
import { a as Quaternion$1, c as SAPBroadphase, d as Vec3, f as World$1, i as Material, l as Sphere, n as Box, o as RaycastResult, r as Heightfield, s as RaycastVehicle, t as Body, u as Trimesh } from "../_libs/cannon-es.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/tela-918R0IMa.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var SimulationFrame = class {
	position;
	velocity;
	constructor(position, velocity) {
		this.position = position;
		this.velocity = velocity;
	}
};
var Side = /* @__PURE__ */ function(Side) {
	Side["Left"] = "left";
	Side["Right"] = "right";
	return Side;
}({});
var Space = /* @__PURE__ */ function(Space) {
	Space["Local"] = "local";
	Space["Global"] = "global";
	return Space;
}({});
/**
* Constructs a 2D matrix from first vector, replacing the Y axes with the global Y axis,
* and applies this matrix to the second vector. Saves performance when compared to full 3D matrix application.
* Useful for character rotation, as it only happens on the Y axis.
* @param {Vector3} a Vector to construct 2D matrix from
* @param {Vector3} b Vector to apply basis to
*/
function appplyVectorMatrixXZ(a, b) {
	return new Vector3(a.x * b.z + a.z * b.x, b.y, a.z * b.z + -a.x * b.x);
}
/**
* Finds an angle between two vectors
* @param {THREE.Vector3} v1 
* @param {THREE.Vector3} v2 
*/
function getAngleBetweenVectors(v1, v2, dotTreshold = 5e-4) {
	let angle;
	let dot = v1.dot(v2);
	if (dot > 1 - dotTreshold) angle = 0;
	else if (dot < -1 + dotTreshold) angle = Math.PI;
	else angle = Math.acos(dot);
	return angle;
}
/**
* Finds an angle between two vectors with a sign relative to normal vector
*/
function getSignedAngleBetweenVectors(v1, v2, normal = new Vector3(0, 1, 0), dotTreshold = 5e-4) {
	let angle = getAngleBetweenVectors(v1, v2, dotTreshold);
	let cross = new Vector3().crossVectors(v1, v2);
	if (normal.dot(cross) < 0) angle = -angle;
	return angle;
}
function haveDifferentSigns(n1, n2) {
	return n1 < 0 !== n2 < 0;
}
function setDefaults(options, defaults) {
	return {
		...defaults,
		...options
	};
}
/**
* Remove todas as ocorrencias de um item do array, no lugar.
* Substitui o `_.pull` do lodash, que era a unica coisa usada da biblioteca.
*/
function pull(array, item) {
	for (let i = array.length - 1; i >= 0; i--) if (array[i] === item) array.splice(i, 1);
}
function spring(source, dest, velocity, mass, damping) {
	let acceleration = dest - source;
	acceleration /= mass;
	velocity += acceleration;
	velocity *= damping;
	return new SimulationFrame(source + velocity, velocity);
}
function springV(source, dest, velocity, mass, damping) {
	let acceleration = new Vector3().subVectors(dest, source);
	acceleration.divideScalar(mass);
	velocity.add(acceleration);
	velocity.multiplyScalar(damping);
	source.add(velocity);
}
function threeVector(vec) {
	return new Vector3(vec.x, vec.y, vec.z);
}
function cannonVector(vec) {
	return new Vec3(vec.x, vec.y, vec.z);
}
function threeQuat(quat) {
	return new Quaternion(quat.x, quat.y, quat.z, quat.w);
}
function cannonQuat(quat) {
	return new Quaternion$1(quat.x, quat.y, quat.z, quat.w);
}
function setupMeshProperties(child) {
	child.castShadow = true;
	child.receiveShadow = true;
	if (child.material.map !== null) {
		let mat = new MeshPhongMaterial();
		mat.shininess = 0;
		mat.name = child.material.name;
		mat.map = child.material.map;
		mat.map.anisotropy = 4;
		mat.aoMap = child.material.aoMap;
		mat.transparent = child.material.transparent;
		child.material = mat;
	}
}
function detectRelativeSide(from, to) {
	const right = getRight(from, Space.Local);
	const viewVector = to.position.clone().sub(from.position).normalize();
	return right.dot(viewVector) > 0 ? Side.Left : Side.Right;
}
function easeInOutSine(x) {
	return -(Math.cos(Math.PI * x) - 1) / 2;
}
function easeOutQuad(x) {
	return 1 - (1 - x) * (1 - x);
}
function getRight(obj, space = Space.Global) {
	const matrix = getMatrix(obj, space);
	return new Vector3(matrix.elements[0], matrix.elements[1], matrix.elements[2]);
}
function getUp(obj, space = Space.Global) {
	const matrix = getMatrix(obj, space);
	return new Vector3(matrix.elements[4], matrix.elements[5], matrix.elements[6]);
}
function getForward(obj, space = Space.Global) {
	const matrix = getMatrix(obj, space);
	return new Vector3(matrix.elements[8], matrix.elements[9], matrix.elements[10]);
}
function getBack(obj, space = Space.Global) {
	const matrix = getMatrix(obj, space);
	return new Vector3(-matrix.elements[8], -matrix.elements[9], -matrix.elements[10]);
}
function getMatrix(obj, space) {
	switch (space) {
		case Space.Local: return obj.matrix;
		case Space.Global: return obj.matrixWorld;
	}
}
var KeyBinding = class {
	eventCodes;
	isPressed = false;
	justPressed = false;
	justReleased = false;
	constructor(...code) {
		this.eventCodes = code;
	}
};
var CameraOperator = class {
	updateOrder = 4;
	world;
	camera;
	target;
	sensitivity;
	radius = 1;
	theta;
	phi;
	onMouseDownPosition;
	onMouseDownTheta;
	onMouseDownPhi;
	targetRadius = 1;
	movementSpeed;
	actions;
	upVelocity = 0;
	forwardVelocity = 0;
	rightVelocity = 0;
	followMode = false;
	characterCaller;
	constructor(world, camera, sensitivityX = 1, sensitivityY = sensitivityX * .8) {
		this.world = world;
		this.camera = camera;
		this.target = new Vector3();
		this.sensitivity = new Vector2(sensitivityX, sensitivityY);
		this.movementSpeed = .06;
		this.radius = 3;
		this.theta = 0;
		this.phi = 0;
		this.onMouseDownPosition = new Vector2();
		this.onMouseDownTheta = this.theta;
		this.onMouseDownPhi = this.phi;
		this.actions = {
			"forward": new KeyBinding("KeyW"),
			"back": new KeyBinding("KeyS"),
			"left": new KeyBinding("KeyA"),
			"right": new KeyBinding("KeyD"),
			"up": new KeyBinding("KeyE"),
			"down": new KeyBinding("KeyQ"),
			"fast": new KeyBinding("ShiftLeft")
		};
		world.registerUpdatable(this);
	}
	setSensitivity(sensitivityX, sensitivityY = sensitivityX) {
		this.sensitivity = new Vector2(sensitivityX, sensitivityY);
	}
	setRadius(value, instantly = false) {
		this.targetRadius = Math.max(.001, value);
		if (instantly === true) this.radius = value;
	}
	move(deltaX, deltaY) {
		this.theta -= deltaX * (this.sensitivity.x / 2);
		this.theta %= 360;
		this.phi += deltaY * (this.sensitivity.y / 2);
		this.phi = Math.min(85, Math.max(-85, this.phi));
	}
	update(timeScale) {
		if (this.followMode === true) {
			this.camera.position.y = MathUtils.clamp(this.camera.position.y, this.target.y, Number.POSITIVE_INFINITY);
			this.camera.lookAt(this.target);
			let newPos = this.target.clone().add(new Vector3().subVectors(this.camera.position, this.target).normalize().multiplyScalar(this.targetRadius));
			this.camera.position.x = newPos.x;
			this.camera.position.y = newPos.y;
			this.camera.position.z = newPos.z;
		} else {
			this.radius = MathUtils.lerp(this.radius, this.targetRadius, .1);
			this.camera.position.x = this.target.x + this.radius * Math.sin(this.theta * Math.PI / 180) * Math.cos(this.phi * Math.PI / 180);
			this.camera.position.y = this.target.y + this.radius * Math.sin(this.phi * Math.PI / 180);
			this.camera.position.z = this.target.z + this.radius * Math.cos(this.theta * Math.PI / 180) * Math.cos(this.phi * Math.PI / 180);
			this.camera.updateMatrix();
			this.camera.lookAt(this.target);
		}
	}
	handleKeyboardEvent(event, code, pressed) {
		if (code === "KeyC" && pressed === true && event.shiftKey === true) {
			if (this.characterCaller !== void 0) {
				this.world.inputManager.setInputReceiver(this.characterCaller);
				this.characterCaller = void 0;
			}
		} else for (const action in this.actions) if (this.actions.hasOwnProperty(action)) {
			const binding = this.actions[action];
			if (binding.eventCodes.includes(code)) binding.isPressed = pressed;
		}
	}
	handleMouseWheel(event, value) {
		this.world.scrollTheTimeScale(value);
	}
	handleMouseButton(event, code, pressed) {
		for (const action in this.actions) if (this.actions.hasOwnProperty(action)) {
			const binding = this.actions[action];
			if (binding.eventCodes.includes(code)) binding.isPressed = pressed;
		}
	}
	handleMouseMove(event, deltaX, deltaY) {
		this.move(deltaX, deltaY);
	}
	inputReceiverInit() {
		this.target.copy(this.camera.position);
		this.setRadius(0, true);
		this.world.updateControls([
			{
				keys: [
					"W",
					"S",
					"A",
					"D"
				],
				desc: "Move around"
			},
			{
				keys: ["E", "Q"],
				desc: "Move up / down"
			},
			{
				keys: ["Shift"],
				desc: "Speed up"
			},
			{
				keys: [
					"Shift",
					"+",
					"C"
				],
				desc: "Exit free camera mode"
			}
		]);
	}
	inputReceiverUpdate(timeStep) {
		let speed = this.movementSpeed * (this.actions.fast.isPressed ? timeStep * 600 : timeStep * 60);
		const up = getUp(this.camera);
		const right = getRight(this.camera);
		const forward = getBack(this.camera);
		this.upVelocity = MathUtils.lerp(this.upVelocity, +this.actions.up.isPressed - +this.actions.down.isPressed, .3);
		this.forwardVelocity = MathUtils.lerp(this.forwardVelocity, +this.actions.forward.isPressed - +this.actions.back.isPressed, .3);
		this.rightVelocity = MathUtils.lerp(this.rightVelocity, +this.actions.right.isPressed - +this.actions.left.isPressed, .3);
		this.target.add(up.multiplyScalar(speed * this.upVelocity));
		this.target.add(forward.multiplyScalar(speed * this.forwardVelocity));
		this.target.add(right.multiplyScalar(speed * this.rightVelocity));
	}
};
var InputManager = class InputManager {
	updateOrder = 3;
	world;
	domElement;
	pointerLock;
	isLocked;
	inputReceiver;
	boundOnMouseDown;
	boundOnMouseMove;
	boundOnMouseUp;
	boundOnMouseWheelMove;
	boundOnPointerlockChange;
	boundOnPointerlockError;
	boundOnKeyDown;
	boundOnKeyUp;
	boundOnBlur;
	/** Teclas fisicamente pressionadas neste momento. */
	pressed = /* @__PURE__ */ new Set();
	constructor(world, domElement) {
		this.world = world;
		this.pointerLock = world.params.Pointer_Lock;
		this.domElement = domElement || document.body;
		this.isLocked = false;
		this.boundOnMouseDown = (evt) => this.onMouseDown(evt);
		this.boundOnMouseMove = (evt) => this.onMouseMove(evt);
		this.boundOnMouseUp = (evt) => this.onMouseUp(evt);
		this.boundOnMouseWheelMove = (evt) => this.onMouseWheelMove(evt);
		this.boundOnPointerlockChange = (evt) => this.onPointerlockChange(evt);
		this.boundOnPointerlockError = (evt) => this.onPointerlockError(evt);
		this.boundOnKeyDown = (evt) => this.onKeyDown(evt);
		this.boundOnKeyUp = (evt) => this.onKeyUp(evt);
		this.boundOnBlur = () => this.releaseAllKeys();
		if (this.domElement.tabIndex < 0) this.domElement.tabIndex = 0;
		this.domElement.addEventListener("mousedown", this.boundOnMouseDown, false);
		this.domElement.addEventListener("wheel", this.boundOnMouseWheelMove, { passive: true });
		document.addEventListener("pointerlockchange", this.boundOnPointerlockChange, false);
		document.addEventListener("pointerlockerror", this.boundOnPointerlockError, false);
		this.domElement.addEventListener("keydown", this.boundOnKeyDown, false);
		this.domElement.addEventListener("keyup", this.boundOnKeyUp, false);
		window.addEventListener("blur", this.boundOnBlur, false);
		world.registerUpdatable(this);
	}
	update(timestep, unscaledTimeStep) {
		if (this.inputReceiver === void 0 && this.world !== void 0 && this.world.cameraOperator !== void 0) this.setInputReceiver(this.world.cameraOperator);
		this.inputReceiver?.inputReceiverUpdate(unscaledTimeStep);
	}
	setInputReceiver(receiver) {
		this.inputReceiver = receiver;
		this.inputReceiver.inputReceiverInit();
	}
	setPointerLock(enabled) {
		this.pointerLock = enabled;
	}
	onPointerlockChange(event) {
		if (document.pointerLockElement === this.domElement) {
			this.domElement.addEventListener("mousemove", this.boundOnMouseMove, false);
			this.domElement.addEventListener("mouseup", this.boundOnMouseUp, false);
			this.isLocked = true;
		} else {
			this.domElement.removeEventListener("mousemove", this.boundOnMouseMove, false);
			this.domElement.removeEventListener("mouseup", this.boundOnMouseUp, false);
			this.isLocked = false;
		}
	}
	onPointerlockError(event) {
		console.error("PointerLockControls: Unable to use Pointer Lock API");
	}
	onMouseDown(event) {
		if (this.pointerLock) this.domElement.requestPointerLock();
		else {
			this.domElement.addEventListener("mousemove", this.boundOnMouseMove, false);
			this.domElement.addEventListener("mouseup", this.boundOnMouseUp, false);
		}
		if (this.inputReceiver !== void 0) this.inputReceiver.handleMouseButton(event, "mouse" + event.button, true);
	}
	onMouseMove(event) {
		if (this.inputReceiver !== void 0) this.inputReceiver.handleMouseMove(event, event.movementX, event.movementY);
	}
	onMouseUp(event) {
		if (!this.pointerLock) {
			this.domElement.removeEventListener("mousemove", this.boundOnMouseMove, false);
			this.domElement.removeEventListener("mouseup", this.boundOnMouseUp, false);
		}
		if (this.inputReceiver !== void 0) this.inputReceiver.handleMouseButton(event, "mouse" + event.button, false);
	}
	onKeyDown(event) {
		this.pressed.add(event.code);
		if (InputManager.gameKeys.has(event.code)) event.preventDefault();
		if (this.inputReceiver !== void 0) this.inputReceiver.handleKeyboardEvent(event, event.code, true);
	}
	onKeyUp(event) {
		this.pressed.delete(event.code);
		if (this.inputReceiver !== void 0) this.inputReceiver.handleKeyboardEvent(event, event.code, false);
	}
	/**
	* Solta todas as teclas.
	*
	* Sem isso, trocar de aba com o acelerador pressionado deixaria a maquina
	* acelerando sozinha ate bater: o `keyup` nunca chega quando a janela
	* perde o foco.
	*/
	releaseAllKeys() {
		for (const code of this.pressed) this.inputReceiver?.handleKeyboardEvent(new KeyboardEvent("keyup", { code }), code, false);
		this.pressed.clear();
	}
	/**
	* Aciona um comando como se a tecla tivesse sido pressionada — e o que faz
	* os botoes na tela funcionarem em aparelho de toque, sem duplicar a
	* logica de nenhum comando.
	*/
	pressVirtual(code, pressed) {
		const event = new KeyboardEvent(pressed ? "keydown" : "keyup", { code });
		if (pressed) this.pressed.add(code);
		else this.pressed.delete(code);
		this.inputReceiver?.handleKeyboardEvent(event, code, pressed);
	}
	dispose() {
		this.releaseAllKeys();
		this.domElement.removeEventListener("mousedown", this.boundOnMouseDown, false);
		this.domElement.removeEventListener("wheel", this.boundOnMouseWheelMove);
		this.domElement.removeEventListener("keydown", this.boundOnKeyDown, false);
		this.domElement.removeEventListener("keyup", this.boundOnKeyUp, false);
		this.domElement.removeEventListener("mousemove", this.boundOnMouseMove, false);
		this.domElement.removeEventListener("mouseup", this.boundOnMouseUp, false);
		document.removeEventListener("pointerlockchange", this.boundOnPointerlockChange, false);
		document.removeEventListener("pointerlockerror", this.boundOnPointerlockError, false);
		window.removeEventListener("blur", this.boundOnBlur, false);
		if (document.pointerLockElement === this.domElement) document.exitPointerLock();
	}
	/** Teclas que nao podem rolar a pagina enquanto se dirige. */
	static gameKeys = /* @__PURE__ */ new Set([
		"KeyW",
		"KeyA",
		"KeyS",
		"KeyD",
		"KeyE",
		"KeyQ",
		"KeyF",
		"KeyV",
		"KeyR",
		"KeyC",
		"KeyX",
		"Space",
		"ShiftLeft",
		"ArrowUp",
		"ArrowDown",
		"ArrowLeft",
		"ArrowRight"
	]);
	onMouseWheelMove(event) {
		if (this.inputReceiver !== void 0) this.inputReceiver.handleMouseWheel(event, event.deltaY);
	}
};
var LoadingTrackerEntry = class {
	path;
	progress = 0;
	finished = false;
	constructor(path) {
		this.path = path;
	}
};
var UIManager = class UIManager {
	static ouvintes = /* @__PURE__ */ new Set();
	static estado = {
		progresso: 0,
		pronto: false,
		controles: []
	};
	/** Inscreve-se nas mudancas. Devolve a funcao que cancela a inscricao. */
	static assinar(ouvinte) {
		UIManager.ouvintes.add(ouvinte);
		ouvinte(UIManager.estado);
		return () => UIManager.ouvintes.delete(ouvinte);
	}
	static get atual() {
		return UIManager.estado;
	}
	static reportProgress(progresso) {
		UIManager.publicar({ progresso: Math.max(0, Math.min(1, progresso)) });
	}
	static reportReady() {
		UIManager.publicar({
			progresso: 1,
			pronto: true
		});
	}
	static reportControls(controles) {
		UIManager.publicar({ controles });
	}
	/** Zera entre montagens da tela, para o estado nao vazar de uma para outra. */
	static reset() {
		UIManager.estado = {
			progresso: 0,
			pronto: false,
			controles: []
		};
		UIManager.ouvintes.clear();
	}
	static publicar(parcial) {
		UIManager.estado = {
			...UIManager.estado,
			...parcial
		};
		for (const ouvinte of UIManager.ouvintes) ouvinte(UIManager.estado);
	}
};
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
var LoadingManager = class {
	firstLoad = true;
	onFinishedCallback;
	world;
	gltfLoader;
	loadingTracker = [];
	constructor(world) {
		this.world = world;
		this.gltfLoader = new GLTFLoader();
		this.world.setTimeScale(0);
		UIManager.reportProgress(0);
	}
	loadGLTF(path, onLoadingFinished) {
		let trackerEntry = this.addLoadingEntry(path);
		this.gltfLoader.load(path, (gltf) => {
			onLoadingFinished(gltf);
			this.doneLoading(trackerEntry);
		}, (xhr) => {
			if (xhr.lengthComputable) {
				trackerEntry.progress = xhr.loaded / xhr.total;
				UIManager.reportProgress(this.getLoadingPercentage() / 100);
			}
		}, (error) => {
			console.error(error);
		});
	}
	addLoadingEntry(path) {
		let entry = new LoadingTrackerEntry(path);
		this.loadingTracker.push(entry);
		return entry;
	}
	doneLoading(trackerEntry) {
		trackerEntry.finished = true;
		trackerEntry.progress = 1;
		UIManager.reportProgress(this.getLoadingPercentage() / 100);
		if (this.isLoadingDone()) {
			if (this.onFinishedCallback !== void 0) this.onFinishedCallback();
			else this.world.setTimeScale(1);
			UIManager.reportReady();
		}
	}
	createWelcomeScreenCallback(_scenario) {
		if (this.onFinishedCallback === void 0) this.onFinishedCallback = () => {
			this.world.update(1, 1);
			this.world.setTimeScale(1);
		};
	}
	getLoadingPercentage() {
		let total = 0;
		let finished = 0;
		for (const item of this.loadingTracker) {
			total++;
			finished += item.progress;
		}
		if (total === 0) return 100;
		return finished / total * 100;
	}
	isLoadingDone() {
		for (const entry of this.loadingTracker) if (!entry.finished) return false;
		return true;
	}
};
var InfoStackMessage = class {
	domElement;
	customConsole;
	elapsedTime = 0;
	removalTriggered = false;
	constructor(console, domElement) {
		this.customConsole = console;
		this.domElement = domElement;
	}
	update(timeStep) {
		this.elapsedTime += timeStep;
		if (this.elapsedTime > this.customConsole.messageDuration && !this.removalTriggered) this.triggerRemoval();
	}
	triggerRemoval() {
		this.removalTriggered = true;
		this.domElement.classList.remove(this.customConsole.entranceAnimation);
		this.domElement.classList.add(this.customConsole.exitAnimation);
		this.domElement.style.setProperty("--animate-duration", "1s");
		this.domElement.addEventListener("animationend", () => {
			this.domElement.parentNode.removeChild(this.domElement);
		});
	}
};
var EntityType = /* @__PURE__ */ function(EntityType) {
	EntityType[EntityType["Character"] = 0] = "Character";
	EntityType[EntityType["Airplane"] = 1] = "Airplane";
	EntityType[EntityType["Car"] = 2] = "Car";
	EntityType[EntityType["Helicopter"] = 3] = "Helicopter";
	EntityType[EntityType["Decoration"] = 4] = "Decoration";
	EntityType[EntityType["System"] = 5] = "System";
	return EntityType;
}({});
var InfoStack = class {
	updateOrder = 3;
	entityType = EntityType.System;
	messages = [];
	entranceAnimation = "animate__slideInLeft";
	exitAnimation = "animate__backOutDown";
	messageDuration = 3;
	addMessage(text) {
		let messageElement = document.createElement("div");
		messageElement.classList.add("console-message", "animate__animated", this.entranceAnimation);
		messageElement.style.setProperty("--animate-duration", "0.3s");
		let textElement = document.createTextNode(text);
		messageElement.appendChild(textElement);
		document.getElementById("console").prepend(messageElement);
		this.messages.push(new InfoStackMessage(this, messageElement));
	}
	update(timeStep) {
		for (const message of this.messages) message.update(timeStep);
	}
	addToWorld(world) {}
	removeFromWorld(world) {}
};
var PathNode = class {
	object;
	path;
	nextNode;
	previousNode;
	constructor(child, path) {
		this.object = child;
		this.path = path;
	}
};
var Path = class {
	nodes = {};
	rootNode;
	constructor(root) {
		this.rootNode = root;
		this.rootNode.traverse((child) => {
			this.addNode(child);
		});
		this.connectNodes();
	}
	addNode(child) {
		if (child.hasOwnProperty("userData") && child.userData.hasOwnProperty("data")) {
			if (child.userData.data === "pathNode") {
				let node = new PathNode(child, this);
				this.nodes[child.name] = node;
			}
		}
	}
	connectNodes() {
		for (const nodeName in this.nodes) if (this.nodes.hasOwnProperty(nodeName)) {
			const node = this.nodes[nodeName];
			node.nextNode = this.nodes[node.object.userData.nextNode];
			node.previousNode = this.nodes[node.object.userData.previousNode];
		}
	}
};
var CollisionGroups = /* @__PURE__ */ function(CollisionGroups) {
	CollisionGroups[CollisionGroups["Default"] = 1] = "Default";
	CollisionGroups[CollisionGroups["Characters"] = 2] = "Characters";
	CollisionGroups[CollisionGroups["TrimeshColliders"] = 4] = "TrimeshColliders";
	return CollisionGroups;
}({});
var BoxCollider = class {
	options;
	body;
	debugModel;
	constructor(options) {
		let defaults = {
			mass: 0,
			position: new Vector3(),
			size: new Vector3(.3, .3, .3),
			friction: .3
		};
		options = setDefaults(options, defaults);
		this.options = options;
		options.position = new Vec3(options.position.x, options.position.y, options.position.z);
		options.size = new Vec3(options.size.x, options.size.y, options.size.z);
		let mat = new Material("boxMat");
		mat.friction = options.friction;
		let shape = new Box(options.size);
		let physBox = new Body({
			mass: options.mass,
			position: options.position,
			shape
		});
		physBox.material = mat;
		this.body = physBox;
	}
};
/**
* Colisor de malha exata.
*
* O Sketchbook original delegava a conversao para a biblioteca
* `three-to-cannon`, que trabalhava com `THREE.Geometry` — classe removida do
* three moderno. Aqui a conversao e feita direto do `BufferGeometry`, que e o
* unico formato que o three usa hoje: posicoes viram vertices e o indice vira
* a lista de triangulos. O resultado e o mesmo `CANNON.Trimesh`.
*/
var TrimeshCollider = class TrimeshCollider {
	mesh;
	options;
	body;
	debugModel;
	constructor(mesh, options) {
		this.mesh = mesh.clone();
		let defaults = {
			mass: 0,
			position: mesh.position,
			rotation: mesh.quaternion,
			friction: .3
		};
		options = setDefaults(options, defaults);
		this.options = options;
		let mat = new Material("triMat");
		mat.friction = options.friction;
		const shape = TrimeshCollider.paraTrimesh(this.mesh.geometry);
		let physBox = new Body({
			mass: options.mass,
			position: new Vec3(options.position.x, options.position.y, options.position.z),
			quaternion: new Quaternion$1(options.rotation.x, options.rotation.y, options.rotation.z, options.rotation.w),
			shape
		});
		physBox.material = mat;
		this.body = physBox;
	}
	/** Converte qualquer `BufferGeometry` em `CANNON.Trimesh`. */
	static paraTrimesh(geometria) {
		const posicoes = geometria.attributes["position"];
		const vertices = [];
		for (let i = 0; i < posicoes.count; i++) vertices.push(posicoes.getX(i), posicoes.getY(i), posicoes.getZ(i));
		let indices;
		if (geometria.index) indices = Array.from(geometria.index.array);
		else {
			indices = [];
			for (let i = 0; i < posicoes.count; i++) indices.push(i);
		}
		return new Trimesh(vertices, indices);
	}
};
var VehicleDoor = class {
	vehicle;
	seat;
	doorObject;
	doorVelocity = 0;
	doorWorldPos = new Vector3();
	lastTrailerPos = new Vector3();
	lastTrailerVel = new Vector3();
	rotation = 0;
	achievingTargetRotation = false;
	physicsEnabled = false;
	targetRotation = 0;
	rotationSpeed = 5;
	lastVehicleVel = new Vector3();
	lastVehiclePos = new Vector3();
	sideMultiplier;
	constructor(seat, object) {
		this.seat = seat;
		this.vehicle = seat.vehicle;
		this.doorObject = object;
		const side = detectRelativeSide(this.seat.seatPointObject, this.doorObject);
		if (side === Side.Left) this.sideMultiplier = -1;
		else if (side === Side.Right) this.sideMultiplier = 1;
		else this.sideMultiplier = 0;
	}
	update(timestep) {
		if (this.achievingTargetRotation) {
			if (this.rotation < this.targetRotation) {
				this.rotation += timestep * this.rotationSpeed;
				if (this.rotation > this.targetRotation) {
					this.rotation = this.targetRotation;
					this.achievingTargetRotation = false;
					this.physicsEnabled = true;
				}
			} else if (this.rotation > this.targetRotation) {
				this.rotation -= timestep * this.rotationSpeed;
				if (this.rotation < this.targetRotation) {
					this.rotation = this.targetRotation;
					this.achievingTargetRotation = false;
					this.physicsEnabled = false;
				}
			}
		}
		this.doorObject.setRotationFromEuler(new Euler(0, this.sideMultiplier * this.rotation, 0));
	}
	preStepCallback() {
		if (this.physicsEnabled && !this.achievingTargetRotation) {
			this.doorObject.getWorldPosition(this.doorWorldPos);
			let vehicleVel = threeVector(this.vehicle.rayCastVehicle.chassisBody.velocity);
			let vehicleVelDiff = vehicleVel.clone().sub(this.lastVehicleVel);
			const quat = threeQuat(this.vehicle.rayCastVehicle.chassisBody.quaternion);
			const back = new Vector3(0, 0, -1).applyQuaternion(quat);
			const up = new Vector3(0, 1, 0).applyQuaternion(quat);
			let trailerPos = back.clone().applyAxisAngle(up, this.sideMultiplier * this.rotation).add(this.doorWorldPos);
			let trailerPushedPos = trailerPos.clone().sub(vehicleVelDiff);
			this.lastVehicleVel.copy(vehicleVel);
			this.lastTrailerPos.copy(trailerPos);
			let angle = getSignedAngleBetweenVectors(trailerPos.clone().sub(this.doorWorldPos).normalize(), trailerPushedPos.clone().sub(this.doorWorldPos).normalize(), up);
			this.doorVelocity += this.sideMultiplier * angle * .05;
			this.rotation += this.doorVelocity;
			if (this.rotation < 0) {
				this.rotation = 0;
				if (this.doorVelocity < -.08) {
					this.close();
					this.doorVelocity = 0;
				} else this.doorVelocity = -this.doorVelocity / 2;
			}
			if (this.rotation > 1) {
				this.rotation = 1;
				this.doorVelocity = -this.doorVelocity / 2;
			}
			this.doorVelocity = this.doorVelocity * .98;
		}
	}
	open() {
		this.achievingTargetRotation = true;
		this.targetRotation = 1;
	}
	close() {
		this.achievingTargetRotation = true;
		this.targetRotation = 0;
	}
	resetPhysTrailer() {
		this.doorObject.getWorldPosition(this.doorWorldPos);
		this.lastVehicleVel = new Vector3();
		const quat = threeQuat(this.vehicle.rayCastVehicle.chassisBody.quaternion);
		const back = new Vector3(0, 0, -1).applyQuaternion(quat);
		this.lastTrailerPos.copy(back.add(this.doorWorldPos));
	}
};
var VehicleSeat = class {
	vehicle;
	seatPointObject;
	connectedSeatsString;
	connectedSeats = [];
	type;
	entryPoints = [];
	door;
	occupiedBy = null;
	constructor(vehicle, object, gltf) {
		this.vehicle = vehicle;
		this.seatPointObject = object;
		if (object.hasOwnProperty("userData") && object.userData.hasOwnProperty("data")) {
			if (object.userData.hasOwnProperty("door_object")) this.door = new VehicleDoor(this, gltf.scene.getObjectByName(object.userData.door_object));
			if (object.userData.hasOwnProperty("entry_points")) {
				let entry_points = object.userData.entry_points.split(";");
				for (const entry_point of entry_points) if (entry_point.length > 0) this.entryPoints.push(gltf.scene.getObjectByName(entry_point));
			} else console.error("Seat object " + object + " has no entry point reference property.");
			if (object.userData.hasOwnProperty("seat_type")) this.type = object.userData.seat_type;
			else console.error("Seat object " + object + " has no seat type property.");
			if (object.userData.hasOwnProperty("connected_seats")) this.connectedSeatsString = object.userData.connected_seats;
		}
	}
	update(timeStep) {
		if (this.door !== void 0) this.door.update(timeStep);
	}
};
var Wheel = class {
	wheelObject;
	position;
	steering = false;
	drive;
	rayCastWheelInfoIndex;
	constructor(wheelObject) {
		this.wheelObject = wheelObject;
		this.position = wheelObject.position;
		if (wheelObject.hasOwnProperty("userData") && wheelObject.userData.hasOwnProperty("data")) {
			if (wheelObject.userData.hasOwnProperty("steering")) this.steering = wheelObject.userData.steering === "true";
			if (wheelObject.userData.hasOwnProperty("drive")) this.drive = wheelObject.userData.drive;
		}
	}
};
var CharacterStateBase = class {
	character;
	timer;
	animationLength;
	canFindVehiclesToEnter;
	canEnterVehicles;
	canLeaveVehicles;
	constructor(character) {
		this.character = character;
		this.character.velocitySimulator.damping = this.character.defaultVelocitySimulatorDamping;
		this.character.velocitySimulator.mass = this.character.defaultVelocitySimulatorMass;
		this.character.rotationSimulator.damping = this.character.defaultRotationSimulatorDamping;
		this.character.rotationSimulator.mass = this.character.defaultRotationSimulatorMass;
		this.character.arcadeVelocityIsAdditive = false;
		this.character.setArcadeVelocityInfluence(1, 0, 1);
		this.canFindVehiclesToEnter = true;
		this.canEnterVehicles = false;
		this.canLeaveVehicles = true;
		this.timer = 0;
	}
	update(timeStep) {
		this.timer += timeStep;
	}
	onInputChange() {
		if (this.canFindVehiclesToEnter && this.character.actions.enter.justPressed) this.character.findVehicleToEnter(true);
		else if (this.canFindVehiclesToEnter && this.character.actions.enter_passenger.justPressed) this.character.findVehicleToEnter(false);
		else if (this.canEnterVehicles && this.character.vehicleEntryInstance !== null) {
			if (this.character.actions.up.justPressed || this.character.actions.down.justPressed || this.character.actions.left.justPressed || this.character.actions.right.justPressed) {
				this.character.vehicleEntryInstance = null;
				this.character.actions.up.isPressed = false;
			}
		}
	}
	noDirection() {
		return !this.character.actions.up.isPressed && !this.character.actions.down.isPressed && !this.character.actions.left.isPressed && !this.character.actions.right.isPressed;
	}
	anyDirection() {
		return this.character.actions.up.isPressed || this.character.actions.down.isPressed || this.character.actions.left.isPressed || this.character.actions.right.isPressed;
	}
	fallInAir() {
		if (!this.character.rayHasHit) this.character.setState(new Falling(this.character));
	}
	animationEnded(timeStep) {
		if (this.character.mixer !== void 0) if (this.animationLength === void 0) {
			console.error(this.constructor.name + "Error: Set this.animationLength in state constructor!");
			return false;
		} else return this.timer > this.animationLength - timeStep;
		else return true;
	}
	setAppropriateDropState() {
		if (this.character.groundImpactData.velocity.y < -6) this.character.setState(new DropRolling(this.character));
		else if (this.anyDirection()) if (this.character.groundImpactData.velocity.y < -2) this.character.setState(new DropRunning(this.character));
		else if (this.character.actions.run.isPressed) this.character.setState(new Sprint(this.character));
		else this.character.setState(new Walk(this.character));
		else this.character.setState(new DropIdle(this.character));
	}
	setAppropriateStartWalkState() {
		let range = Math.PI;
		let angle = getSignedAngleBetweenVectors(this.character.orientation, this.character.getCameraRelativeMovementVector());
		if (angle > range * .8) this.character.setState(new StartWalkBackLeft(this.character));
		else if (angle < -range * .8) this.character.setState(new StartWalkBackRight(this.character));
		else if (angle > range * .3) this.character.setState(new StartWalkLeft(this.character));
		else if (angle < -range * .3) this.character.setState(new StartWalkRight(this.character));
		else this.character.setState(new StartWalkForward(this.character));
	}
	playAnimation(animName, fadeIn) {
		this.animationLength = this.character.setAnimation(animName, fadeIn);
	}
};
var DropIdle = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.velocitySimulator.damping = .5;
		this.character.velocitySimulator.mass = 7;
		this.character.setArcadeVelocityTarget(0);
		this.playAnimation("drop_idle", .1);
		if (this.anyDirection()) this.character.setState(new StartWalkForward(character));
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		if (this.animationEnded(timeStep)) this.character.setState(new Idle(this.character));
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpIdle(this.character));
		if (this.anyDirection()) this.character.setState(new StartWalkForward(this.character));
	}
};
var DropRolling = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.velocitySimulator.mass = 1;
		this.character.velocitySimulator.damping = .6;
		this.character.setArcadeVelocityTarget(.8);
		this.playAnimation("drop_running_roll", .03);
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		if (this.animationEnded(timeStep)) if (this.anyDirection()) this.character.setState(new Walk(this.character));
		else this.character.setState(new EndWalk(this.character));
	}
};
var DropRunning = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.setArcadeVelocityTarget(.8);
		this.playAnimation("drop_running", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		if (this.animationEnded(timeStep)) this.character.setState(new Walk(this.character));
	}
	onInputChange() {
		super.onInputChange();
		if (this.noDirection()) this.character.setState(new EndWalk(this.character));
		if (this.anyDirection() && this.character.actions.run.justPressed) this.character.setState(new Sprint(this.character));
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpRunning(this.character));
	}
};
var EndWalk = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.setArcadeVelocityTarget(0);
		this.animationLength = character.setAnimation("stop", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) this.character.setState(new Idle(this.character));
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpIdle(this.character));
		if (this.anyDirection()) if (this.character.actions.run.isPressed) this.character.setState(new Sprint(this.character));
		else if (this.character.velocity.length() > .5) this.character.setState(new Walk(this.character));
		else this.setAppropriateStartWalkState();
	}
};
var Falling = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.velocitySimulator.mass = 100;
		this.character.rotationSimulator.damping = .3;
		this.character.arcadeVelocityIsAdditive = true;
		this.character.setArcadeVelocityInfluence(.05, 0, .05);
		this.playAnimation("falling", .3);
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		this.character.setArcadeVelocityTarget(this.anyDirection() ? .8 : 0);
		if (this.character.rayHasHit) this.setAppropriateDropState();
	}
};
var Idle = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.velocitySimulator.damping = .6;
		this.character.velocitySimulator.mass = 10;
		this.character.setArcadeVelocityTarget(0);
		this.playAnimation("idle", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpIdle(this.character));
		if (this.anyDirection()) if (this.character.velocity.length() > .5) this.character.setState(new Walk(this.character));
		else this.setAppropriateStartWalkState();
	}
};
var IdleRotateLeft = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.rotationSimulator.mass = 30;
		this.character.rotationSimulator.damping = .6;
		this.character.velocitySimulator.damping = .6;
		this.character.velocitySimulator.mass = 10;
		this.character.setArcadeVelocityTarget(0);
		this.playAnimation("rotate_left", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) this.character.setState(new Idle(this.character));
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpIdle(this.character));
		if (this.anyDirection()) if (this.character.velocity.length() > .5) this.character.setState(new Walk(this.character));
		else this.setAppropriateStartWalkState();
	}
};
var IdleRotateRight = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.character.rotationSimulator.mass = 30;
		this.character.rotationSimulator.damping = .6;
		this.character.velocitySimulator.damping = .6;
		this.character.velocitySimulator.mass = 10;
		this.character.setArcadeVelocityTarget(0);
		this.playAnimation("rotate_right", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) this.character.setState(new Idle(this.character));
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpIdle(this.character));
		if (this.anyDirection()) if (this.character.velocity.length() > .5) this.character.setState(new Walk(this.character));
		else this.setAppropriateStartWalkState();
	}
};
var JumpIdle = class extends CharacterStateBase {
	alreadyJumped;
	constructor(character) {
		super(character);
		this.character.velocitySimulator.mass = 50;
		this.character.setArcadeVelocityTarget(0);
		this.playAnimation("jump_idle", .1);
		this.alreadyJumped = false;
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.alreadyJumped) {
			this.character.setCameraRelativeOrientationTarget();
			this.character.setArcadeVelocityTarget(this.anyDirection() ? .8 : 0);
		}
		if (this.timer > .2 && !this.alreadyJumped) {
			this.character.jump();
			this.alreadyJumped = true;
			this.character.velocitySimulator.mass = 100;
			this.character.rotationSimulator.damping = .3;
			if (this.character.rayResult.body.velocity.length() > 0) this.character.setArcadeVelocityInfluence(0, 0, 0);
			else this.character.setArcadeVelocityInfluence(.3, 0, .3);
		} else if (this.timer > .3 && this.character.rayHasHit) this.setAppropriateDropState();
		else if (this.animationEnded(timeStep)) this.character.setState(new Falling(this.character));
	}
};
var JumpRunning = class extends CharacterStateBase {
	alreadyJumped;
	constructor(character) {
		super(character);
		this.character.velocitySimulator.mass = 100;
		this.playAnimation("jump_running", .03);
		this.alreadyJumped = false;
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		if (this.alreadyJumped) this.character.setArcadeVelocityTarget(this.anyDirection() ? .8 : 0);
		if (this.timer > .13 && !this.alreadyJumped) {
			this.character.jump(4);
			this.alreadyJumped = true;
			this.character.rotationSimulator.damping = .3;
			this.character.arcadeVelocityIsAdditive = true;
			this.character.setArcadeVelocityInfluence(.05, 0, .05);
		} else if (this.timer > .24 && this.character.rayHasHit) this.setAppropriateDropState();
		else if (this.animationEnded(timeStep)) this.character.setState(new Falling(this.character));
	}
};
var Sprint = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.canEnterVehicles = true;
		this.character.velocitySimulator.mass = 10;
		this.character.rotationSimulator.damping = .8;
		this.character.rotationSimulator.mass = 50;
		this.character.setArcadeVelocityTarget(1.4);
		this.playAnimation("sprint", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (!this.character.actions.run.isPressed) this.character.setState(new Walk(this.character));
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpRunning(this.character));
		if (this.noDirection()) this.character.setState(new EndWalk(this.character));
	}
};
var StartWalkBase = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.canEnterVehicles = true;
		this.character.rotationSimulator.mass = 20;
		this.character.rotationSimulator.damping = .7;
		this.character.setArcadeVelocityTarget(.8);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) this.character.setState(new Walk(this.character));
		this.character.setCameraRelativeOrientationTarget();
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpRunning(this.character));
		if (this.noDirection()) if (this.timer < .1) {
			let angle = getSignedAngleBetweenVectors(this.character.orientation, this.character.orientationTarget);
			if (angle > Math.PI * .4) this.character.setState(new IdleRotateLeft(this.character));
			else if (angle < -Math.PI * .4) this.character.setState(new IdleRotateRight(this.character));
			else this.character.setState(new Idle(this.character));
		} else this.character.setState(new Idle(this.character));
		if (this.character.actions.run.justPressed) this.character.setState(new Sprint(this.character));
	}
};
var StartWalkBackLeft = class extends StartWalkBase {
	constructor(character) {
		super(character);
		this.animationLength = character.setAnimation("start_back_left", .1);
	}
};
var StartWalkBackRight = class extends StartWalkBase {
	constructor(character) {
		super(character);
		this.animationLength = character.setAnimation("start_back_right", .1);
	}
};
var StartWalkForward = class extends StartWalkBase {
	constructor(character) {
		super(character);
		this.animationLength = character.setAnimation("start_forward", .1);
	}
};
var StartWalkLeft = class extends StartWalkBase {
	constructor(character) {
		super(character);
		this.animationLength = character.setAnimation("start_left", .1);
	}
};
var StartWalkRight = class extends StartWalkBase {
	constructor(character) {
		super(character);
		this.animationLength = character.setAnimation("start_right", .1);
	}
};
var Walk = class extends CharacterStateBase {
	constructor(character) {
		super(character);
		this.canEnterVehicles = true;
		this.character.setArcadeVelocityTarget(.8);
		this.playAnimation("run", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		this.character.setCameraRelativeOrientationTarget();
		this.fallInAir();
	}
	onInputChange() {
		super.onInputChange();
		if (this.noDirection()) this.character.setState(new EndWalk(this.character));
		if (this.character.actions.run.isPressed) this.character.setState(new Sprint(this.character));
		if (this.character.actions.run.justPressed) this.character.setState(new Sprint(this.character));
		if (this.character.actions.jump.justPressed) this.character.setState(new JumpRunning(this.character));
		if (this.noDirection()) if (this.character.velocity.length() > 1) this.character.setState(new EndWalk(this.character));
		else this.character.setState(new Idle(this.character));
	}
};
var SeatType = /* @__PURE__ */ function(SeatType) {
	SeatType["Driver"] = "driver";
	SeatType["Passenger"] = "passenger";
	return SeatType;
}({});
var Sitting = class extends CharacterStateBase {
	seat;
	constructor(character, seat) {
		super(character);
		this.seat = seat;
		this.canFindVehiclesToEnter = false;
		this.character.world.updateControls([{
			keys: ["X"],
			desc: "Switch seats"
		}, {
			keys: ["F"],
			desc: "Leave seat"
		}]);
		this.playAnimation("sitting", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (!this.seat.door?.achievingTargetRotation && this.seat.door?.rotation > 0 && this.noDirection()) this.character.setState(new CloseVehicleDoorInside(this.character, this.seat));
		else if (this.character.vehicleEntryInstance !== null) if (this.character.vehicleEntryInstance.wantsToDrive) {
			for (const possibleDriverSeat of this.seat.connectedSeats) if (possibleDriverSeat.type === SeatType.Driver) {
				if (this.seat.door?.rotation > 0) this.seat.door.physicsEnabled = true;
				this.character.setState(new SwitchingSeats(this.character, this.seat, possibleDriverSeat));
				break;
			}
		} else this.character.vehicleEntryInstance = null;
	}
	onInputChange() {
		if (this.character.actions.seat_switch.justPressed && this.seat.connectedSeats.length > 0) this.character.setState(new SwitchingSeats(this.character, this.seat, this.seat.connectedSeats[0]));
		if (this.character.actions.enter.justPressed) {
			this.character.exitVehicle();
			this.character.displayControls();
		}
	}
};
var CloseVehicleDoorInside = class extends CharacterStateBase {
	seat;
	hasClosedDoor = false;
	constructor(character, seat) {
		super(character);
		this.seat = seat;
		this.canFindVehiclesToEnter = false;
		this.canLeaveVehicles = false;
		const side = detectRelativeSide(seat.seatPointObject, seat.door.doorObject);
		if (side === Side.Left) this.playAnimation("close_door_sitting_left", .1);
		else if (side === Side.Right) this.playAnimation("close_door_sitting_right", .1);
		this.seat.door?.open();
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.timer > .4 && !this.hasClosedDoor) {
			this.hasClosedDoor = true;
			this.seat.door?.close();
		}
		if (this.animationEnded(timeStep)) {
			if (this.seat.type === SeatType.Driver) this.character.setState(new Driving(this.character, this.seat));
			else if (this.seat.type === SeatType.Passenger) this.character.setState(new Sitting(this.character, this.seat));
		}
	}
};
var Driving = class extends CharacterStateBase {
	seat;
	constructor(character, seat) {
		super(character);
		this.seat = seat;
		this.canFindVehiclesToEnter = false;
		this.playAnimation("driving", .1);
		this.character.startControllingVehicle(seat.vehicle, this.seat);
		this.seat.vehicle.onInputChange();
		this.character.vehicleEntryInstance = null;
	}
	update(timeStep) {
		super.update(timeStep);
		if (!this.seat.door?.achievingTargetRotation && this.seat.door?.rotation > 0 && this.seat.vehicle.noDirectionPressed()) this.character.setState(new CloseVehicleDoorInside(this.character, this.seat));
	}
};
var SwitchingSeats = class extends CharacterStateBase {
	toSeat;
	startPosition = new Vector3();
	endPosition = new Vector3();
	startRotation = new Quaternion();
	endRotation = new Quaternion();
	constructor(character, fromSeat, toSeat) {
		super(character);
		this.toSeat = toSeat;
		this.canFindVehiclesToEnter = false;
		this.canLeaveVehicles = false;
		character.leaveSeat();
		this.character.occupySeat(toSeat);
		const right = getRight(fromSeat.seatPointObject, Space.Local);
		const viewVector = toSeat.seatPointObject.position.clone().sub(fromSeat.seatPointObject.position).normalize();
		const side = right.dot(viewVector) > 0 ? Side.Left : Side.Right;
		if (side === Side.Left) this.playAnimation("sitting_shift_left", .1);
		else if (side === Side.Right) this.playAnimation("sitting_shift_right", .1);
		this.startPosition.copy(fromSeat.seatPointObject.position);
		this.startPosition.y += .6;
		this.endPosition.copy(toSeat.seatPointObject.position);
		this.endPosition.y += .6;
		this.startRotation.copy(fromSeat.seatPointObject.quaternion);
		this.endRotation.copy(toSeat.seatPointObject.quaternion);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) {
			if (this.toSeat.type === SeatType.Driver) this.character.setState(new Driving(this.character, this.toSeat));
			else if (this.toSeat.type === SeatType.Passenger) this.character.setState(new Sitting(this.character, this.toSeat));
		} else {
			let sineFactor = easeInOutSine(this.timer / this.animationLength);
			let lerpPosition = new Vector3().lerpVectors(this.startPosition, this.endPosition, sineFactor);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, sineFactor);
		}
	}
};
var Vehicle = class extends Object3D {
	updateOrder = 2;
	controllingCharacter;
	actions = {};
	rayCastVehicle;
	seats = [];
	wheels = [];
	drive;
	camera;
	world;
	help;
	collision;
	materials = [];
	spawnPoint;
	modelContainer;
	firstPerson = false;
	constructor(gltf, handlingSetup) {
		super();
		if (handlingSetup === void 0) handlingSetup = {};
		handlingSetup.chassisConnectionPointLocal = new Vec3(), handlingSetup.axleLocal = new Vec3(-1, 0, 0);
		handlingSetup.directionLocal = new Vec3(0, -1, 0);
		let mat = new Material("Mat");
		mat.friction = .01;
		this.collision = new Body({ mass: 50 });
		this.collision.material = mat;
		this.readVehicleData(gltf);
		this.modelContainer = new Group();
		this.add(this.modelContainer);
		this.modelContainer.add(gltf.scene);
		this.rayCastVehicle = new RaycastVehicle({
			chassisBody: this.collision,
			indexUpAxis: 1,
			indexRightAxis: 0,
			indexForwardAxis: 2
		});
		this.wheels.forEach((wheel) => {
			handlingSetup.chassisConnectionPointLocal.set(wheel.position.x, wheel.position.y + .2, wheel.position.z);
			wheel.rayCastWheelInfoIndex = this.rayCastVehicle.addWheel(handlingSetup);
		});
		this.help = new AxesHelper(2);
	}
	noDirectionPressed() {
		return true;
	}
	update(timeStep) {
		this.position.set(this.collision.interpolatedPosition.x, this.collision.interpolatedPosition.y, this.collision.interpolatedPosition.z);
		this.quaternion.set(this.collision.interpolatedQuaternion.x, this.collision.interpolatedQuaternion.y, this.collision.interpolatedQuaternion.z, this.collision.interpolatedQuaternion.w);
		this.seats.forEach((seat) => {
			seat.update(timeStep);
		});
		for (let i = 0; i < this.rayCastVehicle.wheelInfos.length; i++) {
			this.rayCastVehicle.updateWheelTransform(i);
			let transform = this.rayCastVehicle.wheelInfos[i].worldTransform;
			let wheelObject = this.wheels[i].wheelObject;
			wheelObject.position.copy(threeVector(transform.position));
			wheelObject.quaternion.copy(threeQuat(transform.quaternion));
		}
		this.updateMatrixWorld();
	}
	forceCharacterOut() {
		this.controllingCharacter.modelContainer.visible = true;
		this.controllingCharacter.exitVehicle();
	}
	onInputChange() {
		if (this.actions.seat_switch.justPressed && this.controllingCharacter?.occupyingSeat?.connectedSeats.length > 0) {
			this.controllingCharacter.modelContainer.visible = true;
			this.controllingCharacter.setState(new SwitchingSeats(this.controllingCharacter, this.controllingCharacter.occupyingSeat, this.controllingCharacter.occupyingSeat.connectedSeats[0]));
			this.controllingCharacter.stopControllingVehicle();
		}
	}
	resetControls() {
		for (const action in this.actions) if (this.actions.hasOwnProperty(action)) this.triggerAction(action, false);
	}
	allowSleep(value) {
		this.collision.allowSleep = value;
		if (value === false) this.collision.wakeUp();
	}
	handleKeyboardEvent(event, code, pressed) {
		if (code === "KeyC" && pressed === true && event.shiftKey === true) {
			this.resetControls();
			this.world.cameraOperator.characterCaller = this.controllingCharacter;
			this.world.inputManager.setInputReceiver(this.world.cameraOperator);
		} else if (code === "KeyR" && pressed === true && event.shiftKey === true) this.world.restartScenario();
		else for (const action in this.actions) if (this.actions.hasOwnProperty(action)) {
			if (this.actions[action].eventCodes.includes(code)) this.triggerAction(action, pressed);
		}
	}
	setFirstPersonView(value) {
		this.firstPerson = value;
		if (this.controllingCharacter !== void 0) this.controllingCharacter.modelContainer.visible = !value;
		if (value) this.world.cameraOperator.setRadius(0, true);
		else this.world.cameraOperator.setRadius(3, true);
	}
	toggleFirstPersonView() {
		this.setFirstPersonView(!this.firstPerson);
	}
	triggerAction(actionName, value) {
		let action = this.actions[actionName];
		if (action.isPressed !== value) {
			action.isPressed = value;
			action.justPressed = false;
			action.justReleased = false;
			if (value) action.justPressed = true;
			else action.justReleased = true;
			this.onInputChange();
			action.justPressed = false;
			action.justReleased = false;
		}
	}
	handleMouseButton(event, code, pressed) {}
	handleMouseMove(event, deltaX, deltaY) {
		this.world.cameraOperator.move(deltaX, deltaY);
	}
	handleMouseWheel(event, value) {
		this.world.scrollTheTimeScale(value);
	}
	inputReceiverInit() {
		this.collision.allowSleep = false;
		this.setFirstPersonView(false);
	}
	inputReceiverUpdate(timeStep) {
		if (this.firstPerson) {
			let temp = new Vector3().copy(this.camera.position);
			temp.applyQuaternion(this.quaternion);
			this.world.cameraOperator.target.copy(temp.add(this.position));
		} else this.world.cameraOperator.target.set(this.position.x, this.position.y + .5, this.position.z);
	}
	setPosition(x, y, z) {
		this.collision.position.x = x;
		this.collision.position.y = y;
		this.collision.position.z = z;
	}
	setSteeringValue(val) {
		this.wheels.forEach((wheel) => {
			if (wheel.steering) this.rayCastVehicle.setSteeringValue(val, wheel.rayCastWheelInfoIndex);
		});
	}
	applyEngineForce(force) {
		this.wheels.forEach((wheel) => {
			if (this.drive === wheel.drive || this.drive === "awd") this.rayCastVehicle.applyEngineForce(force, wheel.rayCastWheelInfoIndex);
		});
	}
	setBrake(brakeForce, driveFilter) {
		this.wheels.forEach((wheel) => {
			if (driveFilter === void 0 || driveFilter === wheel.drive) this.rayCastVehicle.setBrake(brakeForce, wheel.rayCastWheelInfoIndex);
		});
	}
	addToWorld(world) {
		if (world.vehicles.includes(this)) console.warn("Adding character to a world in which it already exists.");
		else if (this.rayCastVehicle === void 0) console.error("Trying to create vehicle without raycastVehicleComponent");
		else {
			this.world = world;
			world.vehicles.push(this);
			world.graphicsWorld.add(this);
			this.rayCastVehicle.addToWorld(world.physicsWorld);
			this.wheels.forEach((wheel) => {
				world.graphicsWorld.attach(wheel.wheelObject);
			});
			this.materials.forEach((mat) => {
				world.sky.csm.setupMaterial(mat);
			});
		}
	}
	removeFromWorld(world) {
		if (!world.vehicles.includes(this)) console.warn("Removing character from a world in which it isn't present.");
		else {
			this.world = void 0;
			pull(world.vehicles, this);
			world.graphicsWorld.remove(this);
			this.rayCastVehicle.removeFromWorld(world.physicsWorld);
			this.wheels.forEach((wheel) => {
				world.graphicsWorld.remove(wheel.wheelObject);
			});
		}
	}
	readVehicleData(gltf) {
		gltf.scene.traverse((child) => {
			if (child.isMesh) {
				setupMeshProperties(child);
				if (child.material !== void 0) this.materials.push(child.material);
			}
			if (child.hasOwnProperty("userData")) {
				if (child.userData.hasOwnProperty("data")) {
					if (child.userData.data === "seat") this.seats.push(new VehicleSeat(this, child, gltf));
					if (child.userData.data === "camera") this.camera = child;
					if (child.userData.data === "wheel") this.wheels.push(new Wheel(child));
					if (child.userData.data === "collision") {
						if (child.userData.shape === "box") {
							child.visible = false;
							let phys = new Box(new Vec3(child.scale.x, child.scale.y, child.scale.z));
							phys.collisionFilterMask = ~CollisionGroups.TrimeshColliders;
							this.collision.addShape(phys, new Vec3(child.position.x, child.position.y, child.position.z));
						} else if (child.userData.shape === "sphere") {
							child.visible = false;
							let phys = new Sphere(child.scale.x);
							phys.collisionFilterGroup = CollisionGroups.TrimeshColliders;
							this.collision.addShape(phys, new Vec3(child.position.x, child.position.y, child.position.z));
						}
					}
					if (child.userData.data === "navmesh") child.visible = false;
				}
			}
		});
		if (this.collision.shapes.length === 0) console.warn("Vehicle " + typeof this + " has no collision data.");
		if (this.seats.length === 0) console.warn("Vehicle " + typeof this + " has no seats.");
		else this.connectSeats();
	}
	connectSeats() {
		for (const firstSeat of this.seats) if (firstSeat.connectedSeatsString !== void 0) {
			let conn_seat_names = firstSeat.connectedSeatsString.split(";");
			for (const conn_seat_name of conn_seat_names) if (conn_seat_name.length > 0) {
				for (const secondSeat of this.seats) if (secondSeat.seatPointObject.name === conn_seat_name) firstSeat.connectedSeats.push(secondSeat);
			}
		}
	}
};
var Helicopter = class extends Vehicle {
	entityType = EntityType.Helicopter;
	rotors = [];
	enginePower = 0;
	constructor(gltf) {
		super(gltf);
		this.readHelicopterData(gltf);
		this.collision.preStep = (body) => {
			this.physicsPreStep(body, this);
		};
		this.actions = {
			"ascend": new KeyBinding("ShiftLeft"),
			"descend": new KeyBinding("Space"),
			"pitchUp": new KeyBinding("KeyS"),
			"pitchDown": new KeyBinding("KeyW"),
			"yawLeft": new KeyBinding("KeyQ"),
			"yawRight": new KeyBinding("KeyE"),
			"rollLeft": new KeyBinding("KeyA"),
			"rollRight": new KeyBinding("KeyD"),
			"exitVehicle": new KeyBinding("KeyF"),
			"seat_switch": new KeyBinding("KeyX"),
			"view": new KeyBinding("KeyV")
		};
	}
	noDirectionPressed() {
		return !this.actions.ascend.isPressed && !this.actions.descend.isPressed;
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.controllingCharacter !== void 0) {
			if (this.enginePower < 1) this.enginePower += timeStep * .2;
			if (this.enginePower > 1) this.enginePower = 1;
		} else {
			if (this.enginePower > 0) this.enginePower -= timeStep * .06;
			if (this.enginePower < 0) this.enginePower = 0;
		}
		this.rotors.forEach((rotor) => {
			rotor.rotateX(this.enginePower * timeStep * 30);
		});
	}
	onInputChange() {
		super.onInputChange();
		if (this.actions.exitVehicle.justPressed && this.controllingCharacter !== void 0) this.forceCharacterOut();
		if (this.actions.view.justPressed) this.toggleFirstPersonView();
	}
	physicsPreStep(body, heli) {
		let quat = threeQuat(body.quaternion);
		let right = new Vector3(1, 0, 0).applyQuaternion(quat);
		let globalUp = new Vector3(0, 1, 0);
		let up = new Vector3(0, 1, 0).applyQuaternion(quat);
		let forward = new Vector3(0, 0, 1).applyQuaternion(quat);
		if (heli.actions.ascend.isPressed) {
			body.velocity.x += up.x * .15 * this.enginePower;
			body.velocity.y += up.y * .15 * this.enginePower;
			body.velocity.z += up.z * .15 * this.enginePower;
		}
		if (heli.actions.descend.isPressed) {
			body.velocity.x -= up.x * .15 * this.enginePower;
			body.velocity.y -= up.y * .15 * this.enginePower;
			body.velocity.z -= up.z * .15 * this.enginePower;
		}
		let gravity = heli.world.physicsWorld.gravity;
		let gravityCompensation = new Vec3(-gravity.x, -gravity.y, -gravity.z).length();
		gravityCompensation *= heli.world.physicsFrameTime;
		gravityCompensation *= .98;
		let dot = globalUp.dot(up);
		gravityCompensation *= Math.sqrt(MathUtils.clamp(dot, 0, 1));
		let vertDamping = new Vector3(0, body.velocity.y, 0).multiplyScalar(-.01);
		let vertStab = up.clone();
		vertStab.multiplyScalar(gravityCompensation);
		vertStab.add(vertDamping);
		vertStab.multiplyScalar(heli.enginePower);
		body.velocity.x += vertStab.x;
		body.velocity.y += vertStab.y;
		body.velocity.z += vertStab.z;
		body.velocity.x *= MathUtils.lerp(1, .995, this.enginePower);
		body.velocity.z *= MathUtils.lerp(1, .995, this.enginePower);
		if (this.controllingCharacter !== void 0) {
			let rotStabVelocity = new Quaternion().setFromUnitVectors(up, globalUp);
			rotStabVelocity.x *= .3;
			rotStabVelocity.y *= .3;
			rotStabVelocity.z *= .3;
			rotStabVelocity.w *= .3;
			let rotStabEuler = new Euler().setFromQuaternion(rotStabVelocity);
			body.angularVelocity.x += rotStabEuler.x * this.enginePower;
			body.angularVelocity.y += rotStabEuler.y * this.enginePower;
			body.angularVelocity.z += rotStabEuler.z * this.enginePower;
		}
		if (heli.actions.pitchUp.isPressed) {
			body.angularVelocity.x -= right.x * .07 * this.enginePower;
			body.angularVelocity.y -= right.y * .07 * this.enginePower;
			body.angularVelocity.z -= right.z * .07 * this.enginePower;
		}
		if (heli.actions.pitchDown.isPressed) {
			body.angularVelocity.x += right.x * .07 * this.enginePower;
			body.angularVelocity.y += right.y * .07 * this.enginePower;
			body.angularVelocity.z += right.z * .07 * this.enginePower;
		}
		if (heli.actions.yawLeft.isPressed) {
			body.angularVelocity.x += up.x * .07 * this.enginePower;
			body.angularVelocity.y += up.y * .07 * this.enginePower;
			body.angularVelocity.z += up.z * .07 * this.enginePower;
		}
		if (heli.actions.yawRight.isPressed) {
			body.angularVelocity.x -= up.x * .07 * this.enginePower;
			body.angularVelocity.y -= up.y * .07 * this.enginePower;
			body.angularVelocity.z -= up.z * .07 * this.enginePower;
		}
		if (heli.actions.rollLeft.isPressed) {
			body.angularVelocity.x -= forward.x * .07 * this.enginePower;
			body.angularVelocity.y -= forward.y * .07 * this.enginePower;
			body.angularVelocity.z -= forward.z * .07 * this.enginePower;
		}
		if (heli.actions.rollRight.isPressed) {
			body.angularVelocity.x += forward.x * .07 * this.enginePower;
			body.angularVelocity.y += forward.y * .07 * this.enginePower;
			body.angularVelocity.z += forward.z * .07 * this.enginePower;
		}
		body.angularVelocity.x *= .97;
		body.angularVelocity.y *= .97;
		body.angularVelocity.z *= .97;
	}
	readHelicopterData(gltf) {
		gltf.scene.traverse((child) => {
			if (child.hasOwnProperty("userData")) {
				if (child.userData.hasOwnProperty("data")) {
					if (child.userData.data === "rotor") this.rotors.push(child);
				}
			}
		});
	}
	inputReceiverInit() {
		super.inputReceiverInit();
		this.world.updateControls([
			{
				keys: ["Shift"],
				desc: "Ascend"
			},
			{
				keys: ["Space"],
				desc: "Descend"
			},
			{
				keys: ["W", "S"],
				desc: "Pitch"
			},
			{
				keys: ["Q", "E"],
				desc: "Yaw"
			},
			{
				keys: ["A", "D"],
				desc: "Roll"
			},
			{
				keys: ["V"],
				desc: "View select"
			},
			{
				keys: ["F"],
				desc: "Exit vehicle"
			},
			{
				keys: [
					"Shift",
					"+",
					"R"
				],
				desc: "Respawn"
			},
			{
				keys: [
					"Shift",
					"+",
					"C"
				],
				desc: "Free camera"
			}
		]);
	}
};
var SimulatorBase = class {
	mass;
	damping;
	frameTime;
	offset;
	constructor(fps, mass, damping) {
		this.mass = mass;
		this.damping = damping;
		this.frameTime = 1 / fps;
		this.offset = 0;
	}
	setFPS(value) {
		this.frameTime = 1 / value;
	}
	lastFrame() {
		return this.cache[this.cache.length - 1];
	}
	/**
	* Generates frames between last simulation call and the current one
	* @param {timeStep} timeStep 
	*/
	generateFrames(timeStep) {
		let totalTimeStep = this.offset + timeStep;
		let framesToGenerate = Math.floor(totalTimeStep / this.frameTime);
		this.offset = totalTimeStep % this.frameTime;
		if (framesToGenerate > 0) {
			for (let i = 0; i < framesToGenerate; i++) this.cache.push(this.getFrame(i + 1 === framesToGenerate));
			this.cache = this.cache.slice(-2);
		}
	}
};
var SpringSimulator = class extends SimulatorBase {
	position;
	velocity;
	target;
	cache;
	constructor(fps, mass, damping, startPosition = 0, startVelocity = 0) {
		super(fps, mass, damping);
		this.position = startPosition;
		this.velocity = startVelocity;
		this.target = 0;
		this.cache = [];
		for (let i = 0; i < 2; i++) this.cache.push(new SimulationFrame(startPosition, startVelocity));
	}
	/**
	* Advances the simulation by given time step
	* @param {number} timeStep 
	*/
	simulate(timeStep) {
		this.generateFrames(timeStep);
		this.position = MathUtils.lerp(this.cache[0].position, this.cache[1].position, this.offset / this.frameTime);
		this.velocity = MathUtils.lerp(this.cache[0].velocity, this.cache[1].velocity, this.offset / this.frameTime);
	}
	/**
	* Gets another simulation frame
	*/
	getFrame(isLastFrame) {
		return spring(this.lastFrame().position, this.target, this.lastFrame().velocity, this.mass, this.damping);
	}
};
var Airplane = class extends Vehicle {
	entityType = EntityType.Airplane;
	rotor;
	leftAileron;
	rightAileron;
	elevators = [];
	rudder;
	steeringSimulator;
	aileronSimulator;
	elevatorSimulator;
	rudderSimulator;
	enginePower = 0;
	lastDrag = 0;
	constructor(gltf) {
		super(gltf, {
			radius: .12,
			suspensionStiffness: 150,
			suspensionRestLength: .25,
			dampingRelaxation: 5,
			dampingCompression: 5,
			directionLocal: new Vec3(0, -1, 0),
			axleLocal: new Vec3(-1, 0, 0),
			chassisConnectionPointLocal: new Vec3()
		});
		this.readAirplaneData(gltf);
		this.collision.preStep = (body) => {
			this.physicsPreStep(body, this);
		};
		this.actions = {
			"throttle": new KeyBinding("ShiftLeft"),
			"brake": new KeyBinding("Space"),
			"wheelBrake": new KeyBinding("KeyB"),
			"pitchUp": new KeyBinding("KeyS"),
			"pitchDown": new KeyBinding("KeyW"),
			"yawLeft": new KeyBinding("KeyQ"),
			"yawRight": new KeyBinding("KeyE"),
			"rollLeft": new KeyBinding("KeyA"),
			"rollRight": new KeyBinding("KeyD"),
			"exitVehicle": new KeyBinding("KeyF"),
			"seat_switch": new KeyBinding("KeyX"),
			"view": new KeyBinding("KeyV")
		};
		this.steeringSimulator = new SpringSimulator(60, 10, .6);
		this.aileronSimulator = new SpringSimulator(60, 5, .6);
		this.elevatorSimulator = new SpringSimulator(60, 7, .6);
		this.rudderSimulator = new SpringSimulator(60, 10, .6);
	}
	noDirectionPressed() {
		return !this.actions.throttle.isPressed && !this.actions.brake.isPressed && !this.actions.yawLeft.isPressed && !this.actions.yawRight.isPressed && !this.actions.rollLeft.isPressed && !this.actions.rollRight.isPressed;
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.controllingCharacter !== void 0) {
			if (this.enginePower < 1) this.enginePower += timeStep * .4;
			if (this.enginePower > 1) this.enginePower = 1;
		} else {
			if (this.enginePower > 0) this.enginePower -= timeStep * .12;
			if (this.enginePower < 0) this.enginePower = 0;
		}
		this.rotor.rotateX(this.enginePower * timeStep * 60);
		if (this.rayCastVehicle.numWheelsOnGround > 0) if ((this.actions.yawLeft.isPressed || this.actions.rollLeft.isPressed) && !this.actions.yawRight.isPressed && !this.actions.rollRight.isPressed) this.steeringSimulator.target = .8;
		else if ((this.actions.yawRight.isPressed || this.actions.rollRight.isPressed) && !this.actions.yawLeft.isPressed && !this.actions.rollLeft.isPressed) this.steeringSimulator.target = -.8;
		else this.steeringSimulator.target = 0;
		else this.steeringSimulator.target = 0;
		this.steeringSimulator.simulate(timeStep);
		this.setSteeringValue(this.steeringSimulator.position);
		const partsRotationAmount = .7;
		if (this.actions.rollLeft.isPressed && !this.actions.rollRight.isPressed) this.aileronSimulator.target = partsRotationAmount;
		else if (!this.actions.rollLeft.isPressed && this.actions.rollRight.isPressed) this.aileronSimulator.target = -.7;
		else this.aileronSimulator.target = 0;
		if (this.actions.pitchUp.isPressed && !this.actions.pitchDown.isPressed) this.elevatorSimulator.target = partsRotationAmount;
		else if (!this.actions.pitchUp.isPressed && this.actions.pitchDown.isPressed) this.elevatorSimulator.target = -.7;
		else this.elevatorSimulator.target = 0;
		if (this.actions.yawLeft.isPressed && !this.actions.yawRight.isPressed) this.rudderSimulator.target = partsRotationAmount;
		else if (!this.actions.yawLeft.isPressed && this.actions.yawRight.isPressed) this.rudderSimulator.target = -.7;
		else this.rudderSimulator.target = 0;
		this.aileronSimulator.simulate(timeStep);
		this.elevatorSimulator.simulate(timeStep);
		this.rudderSimulator.simulate(timeStep);
		this.leftAileron.rotation.y = this.aileronSimulator.position;
		this.rightAileron.rotation.y = -this.aileronSimulator.position;
		this.elevators.forEach((elevator) => {
			elevator.rotation.y = this.elevatorSimulator.position;
		});
		this.rudder.rotation.y = this.rudderSimulator.position;
	}
	physicsPreStep(body, plane) {
		let quat = threeQuat(body.quaternion);
		let right = new Vector3(1, 0, 0).applyQuaternion(quat);
		let up = new Vector3(0, 1, 0).applyQuaternion(quat);
		let forward = new Vector3(0, 0, 1).applyQuaternion(quat);
		const velocity = new Vec3().copy(this.collision.velocity);
		let velLength1 = body.velocity.length();
		const currentSpeed = velocity.dot(cannonVector(forward));
		let flightModeInfluence = currentSpeed / 10;
		flightModeInfluence = MathUtils.clamp(flightModeInfluence, 0, 1);
		let lowerMassInfluence = currentSpeed / 10;
		lowerMassInfluence = MathUtils.clamp(lowerMassInfluence, 0, 1);
		this.collision.mass = 50 * (1 - lowerMassInfluence * .6);
		let lookVelocity = body.velocity.clone();
		lookVelocity.normalize();
		let rotStabVelocity = new Quaternion().setFromUnitVectors(forward, threeVector(lookVelocity));
		rotStabVelocity.x *= .3;
		rotStabVelocity.y *= .3;
		rotStabVelocity.z *= .3;
		rotStabVelocity.w *= .3;
		let rotStabEuler = new Euler().setFromQuaternion(rotStabVelocity);
		let rotStabInfluence = MathUtils.clamp(velLength1 - 1, 0, .1);
		rotStabInfluence *= this.rayCastVehicle.numWheelsOnGround > 0 && currentSpeed < 0 ? 0 : 1;
		let loopFix = this.actions.throttle.isPressed && currentSpeed > 0 ? 0 : 1;
		body.angularVelocity.x += rotStabEuler.x * rotStabInfluence * loopFix;
		body.angularVelocity.y += rotStabEuler.y * rotStabInfluence;
		body.angularVelocity.z += rotStabEuler.z * rotStabInfluence * loopFix;
		if (plane.actions.pitchUp.isPressed) {
			body.angularVelocity.x -= right.x * .04 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y -= right.y * .04 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z -= right.z * .04 * flightModeInfluence * this.enginePower;
		}
		if (plane.actions.pitchDown.isPressed) {
			body.angularVelocity.x += right.x * .04 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y += right.y * .04 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z += right.z * .04 * flightModeInfluence * this.enginePower;
		}
		if (plane.actions.yawLeft.isPressed) {
			body.angularVelocity.x += up.x * .02 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y += up.y * .02 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z += up.z * .02 * flightModeInfluence * this.enginePower;
		}
		if (plane.actions.yawRight.isPressed) {
			body.angularVelocity.x -= up.x * .02 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y -= up.y * .02 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z -= up.z * .02 * flightModeInfluence * this.enginePower;
		}
		if (plane.actions.rollLeft.isPressed) {
			body.angularVelocity.x -= forward.x * .055 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y -= forward.y * .055 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z -= forward.z * .055 * flightModeInfluence * this.enginePower;
		}
		if (plane.actions.rollRight.isPressed) {
			body.angularVelocity.x += forward.x * .055 * flightModeInfluence * this.enginePower;
			body.angularVelocity.y += forward.y * .055 * flightModeInfluence * this.enginePower;
			body.angularVelocity.z += forward.z * .055 * flightModeInfluence * this.enginePower;
		}
		let speedModifier = .02;
		if (plane.actions.throttle.isPressed && !plane.actions.brake.isPressed) speedModifier = .06;
		else if (!plane.actions.throttle.isPressed && plane.actions.brake.isPressed) speedModifier = -.05;
		else if (this.rayCastVehicle.numWheelsOnGround > 0) speedModifier = 0;
		body.velocity.x += (velLength1 * this.lastDrag + speedModifier) * forward.x * this.enginePower;
		body.velocity.y += (velLength1 * this.lastDrag + speedModifier) * forward.y * this.enginePower;
		body.velocity.z += (velLength1 * this.lastDrag + speedModifier) * forward.z * this.enginePower;
		let velLength2 = body.velocity.length();
		const drag = Math.pow(velLength2, 1) * .003 * this.enginePower;
		body.velocity.x -= body.velocity.x * drag;
		body.velocity.y -= body.velocity.y * drag;
		body.velocity.z -= body.velocity.z * drag;
		this.lastDrag = drag;
		let lift = Math.pow(velLength2, 1) * .005 * this.enginePower;
		lift = MathUtils.clamp(lift, 0, .05);
		body.velocity.x += up.x * lift;
		body.velocity.y += up.y * lift;
		body.velocity.z += up.z * lift;
		body.angularVelocity.x = MathUtils.lerp(body.angularVelocity.x, body.angularVelocity.x * .98, flightModeInfluence);
		body.angularVelocity.y = MathUtils.lerp(body.angularVelocity.y, body.angularVelocity.y * .98, flightModeInfluence);
		body.angularVelocity.z = MathUtils.lerp(body.angularVelocity.z, body.angularVelocity.z * .98, flightModeInfluence);
	}
	onInputChange() {
		super.onInputChange();
		const brakeForce = 100;
		if (this.actions.exitVehicle.justPressed && this.controllingCharacter !== void 0) this.forceCharacterOut();
		if (this.actions.wheelBrake.justPressed) this.setBrake(brakeForce);
		if (this.actions.wheelBrake.justReleased) this.setBrake(0);
		if (this.actions.view.justPressed) this.toggleFirstPersonView();
	}
	readAirplaneData(gltf) {
		gltf.scene.traverse((child) => {
			if (child.hasOwnProperty("userData")) {
				if (child.userData.hasOwnProperty("data")) {
					if (child.userData.data === "rotor") this.rotor = child;
					if (child.userData.data === "rudder") this.rudder = child;
					if (child.userData.data === "elevator") this.elevators.push(child);
					if (child.userData.data === "aileron") {
						if (child.userData.hasOwnProperty("side")) {
							if (child.userData.side === "left") this.leftAileron = child;
							else if (child.userData.side === "right") this.rightAileron = child;
						}
					}
				}
			}
		});
	}
	inputReceiverInit() {
		super.inputReceiverInit();
		this.world.updateControls([
			{
				keys: ["Shift"],
				desc: "Accelerate"
			},
			{
				keys: ["Space"],
				desc: "Decelerate"
			},
			{
				keys: ["W", "S"],
				desc: "Elevators"
			},
			{
				keys: ["A", "D"],
				desc: "Ailerons"
			},
			{
				keys: ["Q", "E"],
				desc: "Rudder / Steering"
			},
			{
				keys: ["B"],
				desc: "Brake"
			},
			{
				keys: ["V"],
				desc: "View select"
			},
			{
				keys: ["F"],
				desc: "Exit vehicle"
			},
			{
				keys: [
					"Shift",
					"+",
					"R"
				],
				desc: "Respawn"
			},
			{
				keys: [
					"Shift",
					"+",
					"C"
				],
				desc: "Free camera"
			}
		]);
	}
};
var Car = class extends Vehicle {
	entityType = EntityType.Car;
	drive = "awd";
	get speed() {
		return this._speed;
	}
	_speed = 0;
	steeringWheel;
	airSpinTimer = 0;
	steeringSimulator;
	gear = 1;
	shiftTimer;
	timeToShift = .2;
	engineForce = 500;
	maxGears = 5;
	gearsMaxSpeeds = {
		"R": -4,
		"0": 0,
		"1": 5,
		"2": 9,
		"3": 13,
		"4": 17,
		"5": 22
	};
	/** Esterco maximo, em radianos. */
	maxSteerVal = .8;
	canTiltForwards = false;
	characterWantsToExit = false;
	constructor(gltf) {
		super(gltf, {
			radius: .25,
			suspensionStiffness: 20,
			suspensionRestLength: .35,
			maxSuspensionTravel: 1,
			frictionSlip: .8,
			dampingRelaxation: 2,
			dampingCompression: 2,
			rollInfluence: .8
		});
		this.readCarData(gltf);
		this.collision.preStep = (body) => {
			this.physicsPreStep(body, this);
		};
		this.actions = {
			"throttle": new KeyBinding("KeyW"),
			"reverse": new KeyBinding("KeyS"),
			"brake": new KeyBinding("Space"),
			"left": new KeyBinding("KeyA"),
			"right": new KeyBinding("KeyD"),
			"exitVehicle": new KeyBinding("KeyF"),
			"seat_switch": new KeyBinding("KeyX"),
			"view": new KeyBinding("KeyV")
		};
		this.steeringSimulator = new SpringSimulator(60, 10, .6);
	}
	noDirectionPressed() {
		return !this.actions.throttle.isPressed && !this.actions.reverse.isPressed && !this.actions.left.isPressed && !this.actions.right.isPressed;
	}
	update(timeStep) {
		super.update(timeStep);
		if (!(this.rayCastVehicle.numWheelsOnGround > 0)) {
			this.airSpinTimer += timeStep;
			if (!this.actions.throttle.isPressed) this.canTiltForwards = true;
		} else {
			this.canTiltForwards = false;
			this.airSpinTimer = 0;
		}
		const engineForce = this.engineForce;
		const maxGears = this.maxGears;
		const gearsMaxSpeeds = this.gearsMaxSpeeds;
		if (this.shiftTimer > 0) {
			this.shiftTimer -= timeStep;
			if (this.shiftTimer < 0) this.shiftTimer = 0;
		} else if (this.actions.reverse.isPressed) {
			const powerFactor = (gearsMaxSpeeds["R"] - this.speed) / Math.abs(gearsMaxSpeeds["R"]);
			const force = engineForce / this.gear * Math.abs(powerFactor) ** 1;
			this.applyEngineForce(force);
		} else {
			const powerFactor = (gearsMaxSpeeds[this.gear] - this.speed) / (gearsMaxSpeeds[this.gear] - gearsMaxSpeeds[this.gear - 1]);
			if (powerFactor < .1 && this.gear < maxGears) this.shiftUp();
			else if (this.gear > 1 && powerFactor > 1.2) this.shiftDown();
			else if (this.actions.throttle.isPressed) {
				const force = engineForce / this.gear * powerFactor ** 1;
				this.applyEngineForce(-force);
			}
		}
		this.steeringSimulator.simulate(timeStep);
		this.setSteeringValue(this.steeringSimulator.position);
		if (this.steeringWheel !== void 0) this.steeringWheel.rotation.z = -this.steeringSimulator.position * 2;
		if (this.rayCastVehicle.numWheelsOnGround < 3 && Math.abs(this.collision.velocity.length()) < .5) this.collision.quaternion.copy(this.collision.initQuaternion);
		if (this.characterWantsToExit && this.controllingCharacter !== void 0 && this.controllingCharacter.charState.canLeaveVehicles) {
			let speed = this.collision.velocity.length();
			if (speed > .1 && speed < 4) this.triggerAction("brake", true);
			else this.forceCharacterOut();
		}
	}
	shiftUp() {
		this.gear++;
		this.shiftTimer = this.timeToShift;
		this.applyEngineForce(0);
	}
	shiftDown() {
		this.gear--;
		this.shiftTimer = this.timeToShift;
		this.applyEngineForce(0);
	}
	physicsPreStep(body, car) {
		const quat = threeQuat(body.quaternion);
		const forward = new Vector3(0, 0, 1).applyQuaternion(quat);
		const right = new Vector3(1, 0, 0).applyQuaternion(quat);
		const up = new Vector3(0, 1, 0).applyQuaternion(quat);
		this._speed = this.collision.velocity.dot(cannonVector(forward));
		let airSpinInfluence = MathUtils.clamp(this.airSpinTimer / 2, 0, 1);
		airSpinInfluence *= MathUtils.clamp(this.speed, 0, 1);
		const flipOverInfluence = MathUtils.clamp(1 - this.speed, 0, 1) * (up.dot(new Vector3(0, -1, 0)) / 2 + .5) * 3;
		const maxAirSpinMagnitude = 2;
		const airSpinAcceleration = .15;
		const angVel = this.collision.angularVelocity;
		const spinVectorForward = cannonVector(forward.clone());
		const spinVectorRight = cannonVector(right.clone());
		const effectiveSpinVectorForward = cannonVector(forward.clone().multiplyScalar(airSpinAcceleration * (airSpinInfluence + flipOverInfluence)));
		const effectiveSpinVectorRight = cannonVector(right.clone().multiplyScalar(airSpinAcceleration * airSpinInfluence));
		if (this.actions.right.isPressed && !this.actions.left.isPressed) {
			if (angVel.dot(spinVectorForward) < maxAirSpinMagnitude) angVel.vadd(effectiveSpinVectorForward, angVel);
		} else if (this.actions.left.isPressed && !this.actions.right.isPressed) {
			if (angVel.dot(spinVectorForward) > -2) angVel.vsub(effectiveSpinVectorForward, angVel);
		}
		if (this.canTiltForwards && this.actions.throttle.isPressed && !this.actions.reverse.isPressed) {
			if (angVel.dot(spinVectorRight) < maxAirSpinMagnitude) angVel.vadd(effectiveSpinVectorRight, angVel);
		} else if (this.actions.reverse.isPressed && !this.actions.throttle.isPressed) {
			if (angVel.dot(spinVectorRight) > -2) angVel.vsub(effectiveSpinVectorRight, angVel);
		}
		const velocity = new Vec3().copy(this.collision.velocity);
		velocity.normalize();
		let driftCorrection = getSignedAngleBetweenVectors(threeVector(velocity), forward);
		const maxSteerVal = this.maxSteerVal;
		let speedFactor = MathUtils.clamp(this.speed * .3, 1, Number.MAX_VALUE);
		if (this.actions.right.isPressed) {
			let steering = Math.min(-maxSteerVal / speedFactor, -driftCorrection);
			this.steeringSimulator.target = MathUtils.clamp(steering, -maxSteerVal, maxSteerVal);
		} else if (this.actions.left.isPressed) {
			let steering = Math.max(maxSteerVal / speedFactor, -driftCorrection);
			this.steeringSimulator.target = MathUtils.clamp(steering, -maxSteerVal, maxSteerVal);
		} else this.steeringSimulator.target = 0;
		this.seats.forEach((seat) => {
			seat.door?.preStepCallback();
		});
	}
	onInputChange() {
		super.onInputChange();
		const brakeForce = 1e6;
		if (this.actions.exitVehicle.justPressed) this.characterWantsToExit = true;
		if (this.actions.exitVehicle.justReleased) {
			this.characterWantsToExit = false;
			this.triggerAction("brake", false);
		}
		if (this.actions.throttle.justReleased || this.actions.reverse.justReleased) this.applyEngineForce(0);
		if (this.actions.brake.justPressed) this.setBrake(brakeForce, "rwd");
		if (this.actions.brake.justReleased) this.setBrake(0, "rwd");
		if (this.actions.view.justPressed) this.toggleFirstPersonView();
	}
	inputReceiverInit() {
		super.inputReceiverInit();
		this.world.updateControls([
			{
				keys: ["W", "S"],
				desc: "Accelerate, Brake / Reverse"
			},
			{
				keys: ["A", "D"],
				desc: "Steering"
			},
			{
				keys: ["Space"],
				desc: "Handbrake"
			},
			{
				keys: ["V"],
				desc: "View select"
			},
			{
				keys: ["F"],
				desc: "Exit vehicle"
			},
			{
				keys: [
					"Shift",
					"+",
					"R"
				],
				desc: "Respawn"
			},
			{
				keys: [
					"Shift",
					"+",
					"C"
				],
				desc: "Free camera"
			}
		]);
	}
	readCarData(gltf) {
		gltf.scene.traverse((child) => {
			if (child.hasOwnProperty("userData")) {
				if (child.userData.hasOwnProperty("data")) {
					if (child.userData.data === "steering_wheel") this.steeringWheel = child;
				}
			}
		});
	}
};
var SimulationFrameVector = class {
	position;
	velocity;
	constructor(position, velocity) {
		this.position = position;
		this.velocity = velocity;
	}
};
var VectorSpringSimulator = class extends SimulatorBase {
	position;
	velocity;
	target;
	cache;
	constructor(fps, mass, damping) {
		super(fps, mass, damping);
		this.init();
	}
	init() {
		this.position = new Vector3();
		this.velocity = new Vector3();
		this.target = new Vector3();
		this.cache = [];
		for (let i = 0; i < 2; i++) this.cache.push(new SimulationFrameVector(new Vector3(), new Vector3()));
	}
	/**
	* Advances the simulation by given time step
	* @param {number} timeStep 
	*/
	simulate(timeStep) {
		this.generateFrames(timeStep);
		this.position.lerpVectors(this.cache[0].position, this.cache[1].position, this.offset / this.frameTime);
		this.velocity.lerpVectors(this.cache[0].velocity, this.cache[1].velocity, this.offset / this.frameTime);
	}
	/**
	* Gets another simulation frame
	*/
	getFrame(isLastFrame) {
		let newSpring = new SimulationFrameVector(this.lastFrame().position.clone(), this.lastFrame().velocity.clone());
		springV(newSpring.position, this.target, newSpring.velocity, this.mass, this.damping);
		return newSpring;
	}
};
var RelativeSpringSimulator = class extends SimulatorBase {
	position;
	velocity;
	target;
	lastLerp;
	cache;
	constructor(fps, mass, damping, startPosition = 0, startVelocity = 0) {
		super(fps, mass, damping);
		this.position = startPosition;
		this.velocity = startVelocity;
		this.target = 0;
		this.lastLerp = 0;
		this.cache = [];
		for (let i = 0; i < 2; i++) this.cache.push({
			position: startPosition,
			velocity: startVelocity
		});
	}
	/**
	* Advances the simulation by given time step
	* @param {number} timeStep 
	*/
	simulate(timeStep) {
		this.generateFrames(timeStep);
		let lerp = MathUtils.lerp(0, this.cache[1].position, this.offset / this.frameTime);
		this.position = lerp - this.lastLerp;
		this.lastLerp = lerp;
		this.velocity = MathUtils.lerp(this.cache[0].velocity, this.cache[1].velocity, this.offset / this.frameTime);
	}
	/**
	* Gets another simulation frame
	*/
	getFrame(isLastFrame) {
		let newFrame = Object.assign({}, this.lastFrame());
		if (isLastFrame) {
			newFrame.position = 0;
			this.lastLerp = this.lastLerp - this.lastFrame().position;
		}
		return spring(newFrame.position, this.target, newFrame.velocity, this.mass, this.damping);
	}
};
var EnteringVehicle = class extends CharacterStateBase {
	vehicle;
	animData;
	seat;
	initialPositionOffset = new Vector3();
	startPosition = new Vector3();
	endPosition = new Vector3();
	startRotation = new Quaternion();
	endRotation = new Quaternion();
	factorSimulator;
	constructor(character, seat, entryPoint) {
		super(character);
		this.canFindVehiclesToEnter = false;
		this.vehicle = seat.vehicle;
		this.seat = seat;
		const side = detectRelativeSide(entryPoint, seat.seatPointObject);
		this.animData = this.getEntryAnimations(seat.vehicle.entityType);
		this.playAnimation(this.animData[side], .1);
		this.character.resetVelocity();
		this.character.tiltContainer.rotation.z = 0;
		this.character.setPhysicsEnabled(false);
		this.seat.vehicle.attach(this.character);
		this.startPosition.copy(entryPoint.position);
		this.startPosition.y += .53;
		this.endPosition.copy(seat.seatPointObject.position);
		this.endPosition.y += .6;
		this.initialPositionOffset.copy(this.startPosition).sub(this.character.position);
		this.startRotation.copy(this.character.quaternion);
		this.endRotation.copy(this.seat.seatPointObject.quaternion);
		this.factorSimulator = new SpringSimulator(60, 10, .5);
		this.factorSimulator.target = 1;
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) {
			this.character.occupySeat(this.seat);
			this.character.setPosition(this.endPosition.x, this.endPosition.y, this.endPosition.z);
			if (this.seat.type === SeatType.Driver) {
				if (this.seat.door) this.seat.door.physicsEnabled = true;
				this.character.setState(new Driving(this.character, this.seat));
			} else if (this.seat.type === SeatType.Passenger) this.character.setState(new Sitting(this.character, this.seat));
		} else {
			if (this.seat.door) {
				this.seat.door.physicsEnabled = false;
				this.seat.door.rotation = 1;
			}
			let sineFactor = easeInOutSine(MathUtils.clamp(this.timer / (this.animationLength - this.animData.end_early), 0, 1));
			this.factorSimulator.simulate(timeStep);
			let currentPosOffset = new Vector3().lerpVectors(this.initialPositionOffset, new Vector3(), this.factorSimulator.position);
			let lerpPosition = new Vector3().lerpVectors(this.startPosition.clone().sub(currentPosOffset), this.endPosition, sineFactor);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, this.factorSimulator.position);
		}
	}
	getEntryAnimations(type) {
		switch (type) {
			case EntityType.Airplane: return {
				[Side.Left]: "enter_airplane_left",
				[Side.Right]: "enter_airplane_right",
				end_early: .3
			};
			default: return {
				[Side.Left]: "sit_down_left",
				[Side.Right]: "sit_down_right",
				end_early: 0
			};
		}
	}
};
var CloseVehicleDoorOutside = class extends CharacterStateBase {
	seat;
	hasClosedDoor = false;
	constructor(character, seat) {
		super(character);
		this.seat = seat;
		this.canFindVehiclesToEnter = false;
		const side = detectRelativeSide(seat.seatPointObject, seat.door.doorObject);
		if (side === Side.Left) this.playAnimation("close_door_standing_right", .1);
		else if (side === Side.Right) this.playAnimation("close_door_standing_left", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.timer > .3 && !this.hasClosedDoor) {
			this.hasClosedDoor = true;
			this.seat.door.close();
		}
		if (this.animationEnded(timeStep)) {
			this.character.setState(new Idle(this.character));
			this.character.leaveSeat();
		}
	}
};
var ExitingStateBase = class extends CharacterStateBase {
	vehicle;
	seat;
	startPosition = new Vector3();
	endPosition = new Vector3();
	startRotation = new Quaternion();
	endRotation = new Quaternion();
	exitPoint;
	dummyObj;
	constructor(character, seat) {
		super(character);
		this.canFindVehiclesToEnter = false;
		this.seat = seat;
		this.vehicle = seat.vehicle;
		this.seat.door?.open();
		this.startPosition.copy(this.character.position);
		this.startRotation.copy(this.character.quaternion);
		this.dummyObj = new Object3D();
	}
	detachCharacterFromVehicle() {
		this.character.controlledObject = void 0;
		this.character.resetOrientation();
		this.character.world.graphicsWorld.attach(this.character);
		this.character.resetVelocity();
		this.character.setPhysicsEnabled(true);
		this.character.setPosition(this.character.position.x, this.character.position.y, this.character.position.z);
		this.character.inputReceiverUpdate(0);
		this.character.characterCapsule.body.velocity.copy(this.vehicle.rayCastVehicle.chassisBody.velocity);
		this.character.feetRaycast();
	}
	updateEndRotation() {
		const forward = getForward(this.exitPoint);
		forward.y = 0;
		forward.normalize();
		this.character.world.graphicsWorld.attach(this.dummyObj);
		this.exitPoint.getWorldPosition(this.dummyObj.position);
		let target = this.dummyObj.position.clone().add(forward);
		this.dummyObj.lookAt(target);
		this.seat.seatPointObject.parent.attach(this.dummyObj);
		this.endRotation.copy(this.dummyObj.quaternion);
	}
};
var ExitingVehicle = class extends ExitingStateBase {
	constructor(character, seat) {
		super(character, seat);
		this.exitPoint = seat.entryPoints[0];
		this.endPosition.copy(this.exitPoint.position);
		this.endPosition.y += .52;
		const side = detectRelativeSide(seat.seatPointObject, this.exitPoint);
		if (side === Side.Left) this.playAnimation("stand_up_left", .1);
		else if (side === Side.Right) this.playAnimation("stand_up_right", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) {
			this.detachCharacterFromVehicle();
			this.seat.door.physicsEnabled = true;
			if (!this.character.rayHasHit) {
				this.character.setState(new Falling(this.character));
				this.character.leaveSeat();
			} else if (this.vehicle.collision.velocity.length() > 1) {
				this.character.setState(new DropRolling(this.character));
				this.character.leaveSeat();
			} else if (this.anyDirection() || this.seat.door === void 0) {
				this.character.setState(new Idle(this.character));
				this.character.leaveSeat();
			} else this.character.setState(new CloseVehicleDoorOutside(this.character, this.seat));
		} else {
			if (this.seat.door) this.seat.door.physicsEnabled = false;
			let smoothFactor = easeInOutSine(this.timer / this.animationLength);
			let lerpPosition = new Vector3().lerpVectors(this.startPosition, this.endPosition, smoothFactor);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);
			this.updateEndRotation();
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, smoothFactor);
		}
	}
};
var OpenVehicleDoor = class extends CharacterStateBase {
	seat;
	entryPoint;
	hasOpenedDoor = false;
	startPosition = new Vector3();
	endPosition = new Vector3();
	startRotation = new Quaternion();
	endRotation = new Quaternion();
	factorSimluator;
	constructor(character, seat, entryPoint) {
		super(character);
		this.canFindVehiclesToEnter = false;
		this.seat = seat;
		this.entryPoint = entryPoint;
		const side = detectRelativeSide(entryPoint, seat.seatPointObject);
		if (side === Side.Left) this.playAnimation("open_door_standing_left", .1);
		else if (side === Side.Right) this.playAnimation("open_door_standing_right", .1);
		this.character.resetVelocity();
		this.character.rotateModel();
		this.character.setPhysicsEnabled(false);
		this.character.setPhysicsEnabled(false);
		this.seat.vehicle.attach(this.character);
		this.startPosition.copy(this.character.position);
		this.endPosition.copy(this.entryPoint.position);
		this.endPosition.y += .53;
		this.startRotation.copy(this.character.quaternion);
		this.endRotation.copy(this.entryPoint.quaternion);
		this.factorSimluator = new SpringSimulator(60, 10, .5);
		this.factorSimluator.target = 1;
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.timer > .3 && !this.hasOpenedDoor) {
			this.hasOpenedDoor = true;
			this.seat.door?.open();
		}
		if (this.animationEnded(timeStep)) if (this.anyDirection()) {
			this.character.vehicleEntryInstance = null;
			this.character.world.graphicsWorld.attach(this.character);
			this.character.setPhysicsEnabled(true);
			this.character.setState(new Idle(this.character));
		} else this.character.setState(new EnteringVehicle(this.character, this.seat, this.entryPoint));
		else {
			this.factorSimluator.simulate(timeStep);
			let lerpPosition = new Vector3().lerpVectors(this.startPosition, this.endPosition, this.factorSimluator.position);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, this.factorSimluator.position);
		}
	}
};
var ExitingAirplane = class extends ExitingStateBase {
	constructor(character, seat) {
		super(character, seat);
		this.endPosition.copy(this.startPosition);
		this.endPosition.y += 1;
		const quat = threeQuat(seat.vehicle.collision.quaternion);
		const forward = new Vector3(0, 0, 1).applyQuaternion(quat);
		this.exitPoint = new Object3D();
		this.exitPoint.lookAt(forward);
		this.exitPoint.position.copy(this.endPosition);
		this.playAnimation("jump_idle", .1);
	}
	update(timeStep) {
		super.update(timeStep);
		if (this.animationEnded(timeStep)) {
			this.detachCharacterFromVehicle();
			this.character.setState(new Falling(this.character));
			this.character.leaveSeat();
		} else {
			let beginningCutoff = .3;
			let smoothFactor = easeOutQuad(MathUtils.clamp((this.timer / this.animationLength - beginningCutoff) * (1 / (1 - beginningCutoff)), 0, 1));
			let lerpPosition = new Vector3().lerpVectors(this.startPosition, this.endPosition, smoothFactor);
			this.character.setPosition(lerpPosition.x, lerpPosition.y, lerpPosition.z);
			this.updateEndRotation();
			this.character.quaternion.slerpQuaternions(this.startRotation, this.endRotation, smoothFactor);
		}
	}
};
var CapsuleCollider = class {
	options;
	body;
	constructor(options) {
		let defaults = {
			mass: 0,
			position: new Vec3(),
			height: .5,
			radius: .3,
			segments: 8,
			friction: .3
		};
		options = setDefaults(options, defaults);
		this.options = options;
		let mat = new Material("capsuleMat");
		mat.friction = options.friction;
		let capsuleBody = new Body({
			mass: options.mass,
			position: options.position
		});
		let sphereShape = new Sphere(options.radius);
		capsuleBody.material = mat;
		capsuleBody.addShape(sphereShape, new Vec3(0, 0, 0));
		capsuleBody.addShape(sphereShape, new Vec3(0, options.height / 2, 0));
		capsuleBody.addShape(sphereShape, new Vec3(0, -options.height / 2, 0));
		this.body = capsuleBody;
	}
};
var VehicleEntryInstance = class {
	character;
	targetSeat;
	entryPoint;
	wantsToDrive = false;
	constructor(character) {
		this.character = character;
	}
	update(timeStep) {
		let entryPointWorldPos = new Vector3();
		this.entryPoint.getWorldPosition(entryPointWorldPos);
		let viewVector = new Vector3().subVectors(entryPointWorldPos, this.character.position);
		this.character.setOrientation(viewVector);
		let heightDifference = viewVector.y;
		viewVector.y = 0;
		if (this.character.charState.canEnterVehicles && viewVector.length() < .2 && heightDifference < 2) this.character.enterVehicle(this.targetSeat, this.entryPoint);
	}
};
var GroundImpactData = class {
	velocity = new Vector3();
};
var ClosestObjectFinder = class {
	closestObject;
	closestDistance = Number.POSITIVE_INFINITY;
	referencePosition;
	maxDistance = Number.POSITIVE_INFINITY;
	constructor(referencePosition, maxDistance) {
		this.referencePosition = referencePosition;
		if (maxDistance !== void 0) this.maxDistance = maxDistance;
	}
	consider(object, objectPosition) {
		let distance = this.referencePosition.distanceTo(objectPosition);
		if (distance < this.maxDistance && distance < this.closestDistance) {
			this.closestDistance = distance;
			this.closestObject = object;
		}
	}
};
var Character = class extends Object3D {
	updateOrder = 1;
	entityType = EntityType.Character;
	height = 0;
	tiltContainer;
	modelContainer;
	materials = [];
	mixer;
	animations = [];
	acceleration = new Vector3();
	velocity = new Vector3();
	arcadeVelocityInfluence = new Vector3();
	velocityTarget = new Vector3();
	arcadeVelocityIsAdditive = false;
	defaultVelocitySimulatorDamping = .8;
	defaultVelocitySimulatorMass = 50;
	velocitySimulator;
	moveSpeed = 4;
	angularVelocity = 0;
	orientation = new Vector3(0, 0, 1);
	orientationTarget = new Vector3(0, 0, 1);
	defaultRotationSimulatorDamping = .5;
	defaultRotationSimulatorMass = 10;
	rotationSimulator;
	viewVector;
	actions;
	characterCapsule;
	rayResult = new RaycastResult();
	rayHasHit = false;
	rayCastLength = .57;
	raySafeOffset = .03;
	wantsToJump = false;
	initJumpSpeed = -1;
	groundImpactData = new GroundImpactData();
	raycastBox;
	world;
	charState;
	behaviour;
	controlledObject;
	occupyingSeat = null;
	vehicleEntryInstance = null;
	physicsEnabled = true;
	constructor(gltf) {
		super();
		this.readCharacterData(gltf);
		this.setAnimations(gltf.animations);
		this.tiltContainer = new Group();
		this.add(this.tiltContainer);
		this.modelContainer = new Group();
		this.modelContainer.position.y = -.57;
		this.tiltContainer.add(this.modelContainer);
		this.modelContainer.add(gltf.scene);
		this.mixer = new AnimationMixer(gltf.scene);
		this.velocitySimulator = new VectorSpringSimulator(60, this.defaultVelocitySimulatorMass, this.defaultVelocitySimulatorDamping);
		this.rotationSimulator = new RelativeSpringSimulator(60, this.defaultRotationSimulatorMass, this.defaultRotationSimulatorDamping);
		this.viewVector = new Vector3();
		this.actions = {
			"up": new KeyBinding("KeyW"),
			"down": new KeyBinding("KeyS"),
			"left": new KeyBinding("KeyA"),
			"right": new KeyBinding("KeyD"),
			"run": new KeyBinding("ShiftLeft"),
			"jump": new KeyBinding("Space"),
			"use": new KeyBinding("KeyE"),
			"enter": new KeyBinding("KeyF"),
			"enter_passenger": new KeyBinding("KeyG"),
			"seat_switch": new KeyBinding("KeyX"),
			"primary": new KeyBinding("Mouse0"),
			"secondary": new KeyBinding("Mouse1")
		};
		this.characterCapsule = new CapsuleCollider({
			mass: 1,
			position: new Vec3(),
			height: .5,
			radius: .25,
			segments: 8,
			friction: 0
		});
		this.characterCapsule.body.shapes.forEach((shape) => {
			shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders;
		});
		this.characterCapsule.body.allowSleep = false;
		this.characterCapsule.body.collisionFilterGroup = 2;
		this.characterCapsule.body.fixedRotation = true;
		this.characterCapsule.body.updateMassProperties();
		const boxGeo = new BoxGeometry(.1, .1, .1);
		const boxMat = new MeshLambertMaterial({ color: 16711680 });
		this.raycastBox = new Mesh(boxGeo, boxMat);
		this.raycastBox.visible = false;
		this.characterCapsule.body.preStep = (body) => {
			this.physicsPreStep(body, this);
		};
		this.characterCapsule.body.postStep = (body) => {
			this.physicsPostStep(body, this);
		};
		this.setState(new Idle(this));
	}
	setAnimations(animations) {
		this.animations = animations;
	}
	setArcadeVelocityInfluence(x, y = x, z = x) {
		this.arcadeVelocityInfluence.set(x, y, z);
	}
	setViewVector(vector) {
		this.viewVector.copy(vector).normalize();
	}
	/**
	* Set state to the player. Pass state class (function) name.
	* @param {function} State 
	*/
	setState(state) {
		this.charState = state;
		this.charState.onInputChange();
	}
	setPosition(x, y, z) {
		if (this.physicsEnabled) {
			this.characterCapsule.body.previousPosition = new Vec3(x, y, z);
			this.characterCapsule.body.position = new Vec3(x, y, z);
			this.characterCapsule.body.interpolatedPosition = new Vec3(x, y, z);
		} else {
			this.position.x = x;
			this.position.y = y;
			this.position.z = z;
		}
	}
	resetVelocity() {
		this.velocity.x = 0;
		this.velocity.y = 0;
		this.velocity.z = 0;
		this.characterCapsule.body.velocity.x = 0;
		this.characterCapsule.body.velocity.y = 0;
		this.characterCapsule.body.velocity.z = 0;
		this.velocitySimulator.init();
	}
	setArcadeVelocityTarget(velZ, velX = 0, velY = 0) {
		this.velocityTarget.z = velZ;
		this.velocityTarget.x = velX;
		this.velocityTarget.y = velY;
	}
	setOrientation(vector, instantly = false) {
		let lookVector = new Vector3().copy(vector).setY(0).normalize();
		this.orientationTarget.copy(lookVector);
		if (instantly) this.orientation.copy(lookVector);
	}
	resetOrientation() {
		const forward = getForward(this);
		this.setOrientation(forward, true);
	}
	setBehaviour(behaviour) {
		behaviour.character = this;
		this.behaviour = behaviour;
	}
	setPhysicsEnabled(value) {
		this.physicsEnabled = value;
		if (value === true) this.world.physicsWorld.addBody(this.characterCapsule.body);
		else this.world.physicsWorld.removeBody(this.characterCapsule.body);
	}
	readCharacterData(gltf) {
		gltf.scene.traverse((child) => {
			if (child.isMesh) {
				setupMeshProperties(child);
				if (child.material !== void 0) this.materials.push(child.material);
			}
		});
	}
	handleKeyboardEvent(event, code, pressed) {
		if (this.controlledObject !== void 0) this.controlledObject.handleKeyboardEvent(event, code, pressed);
		else if (code === "KeyC" && pressed === true && event.shiftKey === true) {
			this.resetControls();
			this.world.cameraOperator.characterCaller = this;
			this.world.inputManager.setInputReceiver(this.world.cameraOperator);
		} else if (code === "KeyR" && pressed === true && event.shiftKey === true) this.world.restartScenario();
		else for (const action in this.actions) if (this.actions.hasOwnProperty(action)) {
			if (this.actions[action].eventCodes.includes(code)) this.triggerAction(action, pressed);
		}
	}
	handleMouseButton(event, code, pressed) {
		if (this.controlledObject !== void 0) this.controlledObject.handleMouseButton(event, code, pressed);
		else for (const action in this.actions) if (this.actions.hasOwnProperty(action)) {
			if (this.actions[action].eventCodes.includes(code)) this.triggerAction(action, pressed);
		}
	}
	handleMouseMove(event, deltaX, deltaY) {
		if (this.controlledObject !== void 0) this.controlledObject.handleMouseMove(event, deltaX, deltaY);
		else this.world.cameraOperator.move(deltaX, deltaY);
	}
	handleMouseWheel(event, value) {
		if (this.controlledObject !== void 0) this.controlledObject.handleMouseWheel(event, value);
		else this.world.scrollTheTimeScale(value);
	}
	triggerAction(actionName, value) {
		let action = this.actions[actionName];
		if (action.isPressed !== value) {
			action.isPressed = value;
			action.justPressed = false;
			action.justReleased = false;
			if (value) action.justPressed = true;
			else action.justReleased = true;
			this.charState.onInputChange();
			action.justPressed = false;
			action.justReleased = false;
		}
	}
	takeControl() {
		if (this.world !== void 0) this.world.inputManager.setInputReceiver(this);
		else console.warn("Attempting to take control of a character that doesn't belong to a world.");
	}
	resetControls() {
		for (const action in this.actions) if (this.actions.hasOwnProperty(action)) this.triggerAction(action, false);
	}
	update(timeStep) {
		this.behaviour?.update(timeStep);
		this.vehicleEntryInstance?.update(timeStep);
		this.charState?.update(timeStep);
		if (this.physicsEnabled) this.springMovement(timeStep);
		if (this.physicsEnabled) this.springRotation(timeStep);
		if (this.physicsEnabled) this.rotateModel();
		if (this.mixer !== void 0) this.mixer.update(timeStep);
		if (this.physicsEnabled) this.position.set(this.characterCapsule.body.interpolatedPosition.x, this.characterCapsule.body.interpolatedPosition.y, this.characterCapsule.body.interpolatedPosition.z);
		else {
			let newPos = new Vector3();
			this.getWorldPosition(newPos);
			this.characterCapsule.body.position.copy(cannonVector(newPos));
			this.characterCapsule.body.interpolatedPosition.copy(cannonVector(newPos));
		}
		this.updateMatrixWorld();
	}
	inputReceiverInit() {
		if (this.controlledObject !== void 0) {
			this.controlledObject.inputReceiverInit();
			return;
		}
		this.world.cameraOperator.setRadius(1.6, true);
		this.world.cameraOperator.followMode = false;
		this.displayControls();
	}
	displayControls() {
		this.world.updateControls([
			{
				keys: [
					"W",
					"A",
					"S",
					"D"
				],
				desc: "Movement"
			},
			{
				keys: ["Shift"],
				desc: "Sprint"
			},
			{
				keys: ["Space"],
				desc: "Jump"
			},
			{
				keys: [
					"F",
					"or",
					"G"
				],
				desc: "Enter vehicle"
			},
			{
				keys: [
					"Shift",
					"+",
					"R"
				],
				desc: "Respawn"
			},
			{
				keys: [
					"Shift",
					"+",
					"C"
				],
				desc: "Free camera"
			}
		]);
	}
	inputReceiverUpdate(timeStep) {
		if (this.controlledObject !== void 0) this.controlledObject.inputReceiverUpdate(timeStep);
		else {
			this.viewVector = new Vector3().subVectors(this.position, this.world.camera.position);
			this.getWorldPosition(this.world.cameraOperator.target);
		}
	}
	setAnimation(clipName, fadeIn) {
		if (this.mixer !== void 0) {
			let clip = AnimationClip.findByName(this.animations, clipName);
			if (clip === null || clip === void 0) {
				console.error(`Animation ${clipName} not found!`);
				return 0;
			}
			let action = this.mixer.clipAction(clip);
			if (action === null) {
				console.error(`Animation ${clipName} not found!`);
				return 0;
			}
			this.mixer.stopAllAction();
			action.fadeIn(fadeIn);
			action.play();
			return action.getClip().duration;
		}
	}
	springMovement(timeStep) {
		this.velocitySimulator.target.copy(this.velocityTarget);
		this.velocitySimulator.simulate(timeStep);
		this.velocity.copy(this.velocitySimulator.position);
		this.acceleration.copy(this.velocitySimulator.velocity);
	}
	springRotation(timeStep) {
		let angle = getSignedAngleBetweenVectors(this.orientation, this.orientationTarget);
		this.rotationSimulator.target = angle;
		this.rotationSimulator.simulate(timeStep);
		let rot = this.rotationSimulator.position;
		this.orientation.applyAxisAngle(new Vector3(0, 1, 0), rot);
		this.angularVelocity = this.rotationSimulator.velocity;
	}
	getLocalMovementDirection() {
		const positiveX = this.actions.right.isPressed ? -1 : 0;
		const negativeX = this.actions.left.isPressed ? 1 : 0;
		const positiveZ = this.actions.up.isPressed ? 1 : 0;
		const negativeZ = this.actions.down.isPressed ? -1 : 0;
		return new Vector3(positiveX + negativeX, 0, positiveZ + negativeZ).normalize();
	}
	getCameraRelativeMovementVector() {
		const localDirection = this.getLocalMovementDirection();
		return appplyVectorMatrixXZ(new Vector3(this.viewVector.x, 0, this.viewVector.z).normalize(), localDirection);
	}
	setCameraRelativeOrientationTarget() {
		if (this.vehicleEntryInstance === null) {
			let moveVector = this.getCameraRelativeMovementVector();
			if (moveVector.x === 0 && moveVector.y === 0 && moveVector.z === 0) this.setOrientation(this.orientation);
			else this.setOrientation(moveVector);
		}
	}
	rotateModel() {
		this.lookAt(this.position.x + this.orientation.x, this.position.y + this.orientation.y, this.position.z + this.orientation.z);
		this.tiltContainer.rotation.z = -this.angularVelocity * 2.3 * this.velocity.length();
		this.tiltContainer.position.setY(Math.cos(Math.abs(this.angularVelocity * 2.3 * this.velocity.length())) / 2 - .5);
	}
	jump(initJumpSpeed = -1) {
		this.wantsToJump = true;
		this.initJumpSpeed = initJumpSpeed;
	}
	findVehicleToEnter(wantsToDrive) {
		let worldPos = new Vector3();
		let vehicleFinder = new ClosestObjectFinder(this.position, 10);
		this.world.vehicles.forEach((vehicle) => {
			vehicleFinder.consider(vehicle, vehicle.position);
		});
		if (vehicleFinder.closestObject !== void 0) {
			let vehicle = vehicleFinder.closestObject;
			let vehicleEntryInstance = new VehicleEntryInstance(this);
			vehicleEntryInstance.wantsToDrive = wantsToDrive;
			let seatFinder = new ClosestObjectFinder(this.position);
			for (const seat of vehicle.seats) if (wantsToDrive) {
				if (seat.type === SeatType.Driver) {
					seat.seatPointObject.getWorldPosition(worldPos);
					seatFinder.consider(seat, worldPos);
				} else if (seat.type === SeatType.Passenger) {
					for (const connSeat of seat.connectedSeats) if (connSeat.type === SeatType.Driver) {
						seat.seatPointObject.getWorldPosition(worldPos);
						seatFinder.consider(seat, worldPos);
						break;
					}
				}
			} else if (seat.type === SeatType.Passenger) {
				seat.seatPointObject.getWorldPosition(worldPos);
				seatFinder.consider(seat, worldPos);
			}
			if (seatFinder.closestObject !== void 0) {
				let targetSeat = seatFinder.closestObject;
				vehicleEntryInstance.targetSeat = targetSeat;
				let entryPointFinder = new ClosestObjectFinder(this.position);
				for (const point of targetSeat.entryPoints) {
					point.getWorldPosition(worldPos);
					entryPointFinder.consider(point, worldPos);
				}
				if (entryPointFinder.closestObject !== void 0) {
					vehicleEntryInstance.entryPoint = entryPointFinder.closestObject;
					this.triggerAction("up", true);
					this.vehicleEntryInstance = vehicleEntryInstance;
				}
			}
		}
	}
	enterVehicle(seat, entryPoint) {
		this.resetControls();
		if (seat.door?.rotation < .5) this.setState(new OpenVehicleDoor(this, seat, entryPoint));
		else this.setState(new EnteringVehicle(this, seat, entryPoint));
	}
	teleportToVehicle(vehicle, seat) {
		this.resetVelocity();
		this.rotateModel();
		this.setPhysicsEnabled(false);
		vehicle.attach(this);
		this.setPosition(seat.seatPointObject.position.x, seat.seatPointObject.position.y + .6, seat.seatPointObject.position.z);
		this.quaternion.copy(seat.seatPointObject.quaternion);
		this.occupySeat(seat);
		this.setState(new Driving(this, seat));
		this.startControllingVehicle(vehicle, seat);
	}
	startControllingVehicle(vehicle, seat) {
		if (this.controlledObject !== vehicle) {
			this.transferControls(vehicle);
			this.resetControls();
			this.controlledObject = vehicle;
			this.controlledObject.allowSleep(false);
			vehicle.inputReceiverInit();
			vehicle.controllingCharacter = this;
		}
	}
	transferControls(entity) {
		for (const action1 in this.actions) if (this.actions.hasOwnProperty(action1)) {
			for (const action2 in entity.actions) if (entity.actions.hasOwnProperty(action2)) {
				let a1 = this.actions[action1];
				let a2 = entity.actions[action2];
				a1.eventCodes.forEach((code1) => {
					a2.eventCodes.forEach((code2) => {
						if (code1 === code2) entity.triggerAction(action2, a1.isPressed);
					});
				});
			}
		}
	}
	stopControllingVehicle() {
		if (this.controlledObject?.controllingCharacter === this) {
			this.controlledObject.allowSleep(true);
			this.controlledObject.controllingCharacter = void 0;
			this.controlledObject.resetControls();
			this.controlledObject = void 0;
			this.inputReceiverInit();
		}
	}
	exitVehicle() {
		if (this.occupyingSeat !== null) {
			if (this.occupyingSeat.vehicle.entityType === EntityType.Airplane) this.setState(new ExitingAirplane(this, this.occupyingSeat));
			else this.setState(new ExitingVehicle(this, this.occupyingSeat));
			this.stopControllingVehicle();
		}
	}
	occupySeat(seat) {
		this.occupyingSeat = seat;
		seat.occupiedBy = this;
	}
	leaveSeat() {
		if (this.occupyingSeat !== null) {
			this.occupyingSeat.occupiedBy = null;
			this.occupyingSeat = null;
		}
	}
	physicsPreStep(body, character) {
		character.feetRaycast();
		if (character.rayHasHit) {
			if (character.raycastBox.visible) {
				character.raycastBox.position.x = character.rayResult.hitPointWorld.x;
				character.raycastBox.position.y = character.rayResult.hitPointWorld.y;
				character.raycastBox.position.z = character.rayResult.hitPointWorld.z;
			}
		} else if (character.raycastBox.visible) character.raycastBox.position.set(body.position.x, body.position.y - character.rayCastLength - character.raySafeOffset, body.position.z);
	}
	feetRaycast() {
		let body = this.characterCapsule.body;
		const start = new Vec3(body.position.x, body.position.y, body.position.z);
		const end = new Vec3(body.position.x, body.position.y - this.rayCastLength - this.raySafeOffset, body.position.z);
		const rayCastOptions = {
			collisionFilterMask: CollisionGroups.Default,
			skipBackfaces: true
		};
		this.rayHasHit = this.world.physicsWorld.raycastClosest(start, end, rayCastOptions, this.rayResult);
	}
	physicsPostStep(body, character) {
		let simulatedVelocity = new Vector3(body.velocity.x, body.velocity.y, body.velocity.z);
		let arcadeVelocity = new Vector3().copy(character.velocity).multiplyScalar(character.moveSpeed);
		arcadeVelocity = appplyVectorMatrixXZ(character.orientation, arcadeVelocity);
		let newVelocity = new Vector3();
		if (character.arcadeVelocityIsAdditive) {
			newVelocity.copy(simulatedVelocity);
			let globalVelocityTarget = appplyVectorMatrixXZ(character.orientation, character.velocityTarget);
			let add = new Vector3().copy(arcadeVelocity).multiply(character.arcadeVelocityInfluence);
			if (Math.abs(simulatedVelocity.x) < Math.abs(globalVelocityTarget.x * character.moveSpeed) || haveDifferentSigns(simulatedVelocity.x, arcadeVelocity.x)) newVelocity.x += add.x;
			if (Math.abs(simulatedVelocity.y) < Math.abs(globalVelocityTarget.y * character.moveSpeed) || haveDifferentSigns(simulatedVelocity.y, arcadeVelocity.y)) newVelocity.y += add.y;
			if (Math.abs(simulatedVelocity.z) < Math.abs(globalVelocityTarget.z * character.moveSpeed) || haveDifferentSigns(simulatedVelocity.z, arcadeVelocity.z)) newVelocity.z += add.z;
		} else newVelocity = new Vector3(MathUtils.lerp(simulatedVelocity.x, arcadeVelocity.x, character.arcadeVelocityInfluence.x), MathUtils.lerp(simulatedVelocity.y, arcadeVelocity.y, character.arcadeVelocityInfluence.y), MathUtils.lerp(simulatedVelocity.z, arcadeVelocity.z, character.arcadeVelocityInfluence.z));
		if (character.rayHasHit) {
			newVelocity.y = 0;
			if (character.rayResult.body.mass > 0) {
				let pointVelocity = new Vec3();
				character.rayResult.body.getVelocityAtWorldPoint(character.rayResult.hitPointWorld, pointVelocity);
				newVelocity.add(threeVector(pointVelocity));
			}
			let up = new Vector3(0, 1, 0);
			let normal = new Vector3(character.rayResult.hitNormalWorld.x, character.rayResult.hitNormalWorld.y, character.rayResult.hitNormalWorld.z);
			let q = new Quaternion().setFromUnitVectors(up, normal);
			let m = new Matrix4().makeRotationFromQuaternion(q);
			newVelocity.applyMatrix4(m);
			body.velocity.x = newVelocity.x;
			body.velocity.y = newVelocity.y;
			body.velocity.z = newVelocity.z;
			body.position.y = character.rayResult.hitPointWorld.y + character.rayCastLength + newVelocity.y / character.world.physicsFrameRate;
		} else {
			body.velocity.x = newVelocity.x;
			body.velocity.y = newVelocity.y;
			body.velocity.z = newVelocity.z;
			character.groundImpactData.velocity.x = body.velocity.x;
			character.groundImpactData.velocity.y = body.velocity.y;
			character.groundImpactData.velocity.z = body.velocity.z;
		}
		if (character.wantsToJump) {
			if (character.initJumpSpeed > -1) {
				body.velocity.y = 0;
				let speed = Math.max(character.velocitySimulator.position.length() * 4, character.initJumpSpeed);
				body.velocity = cannonVector(character.orientation.clone().multiplyScalar(speed));
			} else {
				let add = new Vec3();
				character.rayResult.body.getVelocityAtWorldPoint(character.rayResult.hitPointWorld, add);
				body.velocity.vsub(add, body.velocity);
			}
			body.velocity.y += 4;
			body.position.y += character.raySafeOffset * 2;
			character.wantsToJump = false;
		}
	}
	addToWorld(world) {
		if (world.characters.includes(this)) console.warn("Adding character to a world in which it already exists.");
		else {
			this.world = world;
			world.characters.push(this);
			world.physicsWorld.addBody(this.characterCapsule.body);
			world.graphicsWorld.add(this);
			world.graphicsWorld.add(this.raycastBox);
			this.materials.forEach((mat) => {
				world.sky.csm.setupMaterial(mat);
			});
		}
	}
	removeFromWorld(world) {
		if (!world.characters.includes(this)) console.warn("Removing character from a world in which it isn't present.");
		else {
			if (world.inputManager.inputReceiver === this) world.inputManager.inputReceiver = void 0;
			this.world = void 0;
			pull(world.characters, this);
			world.physicsWorld.removeBody(this.characterCapsule.body);
			world.graphicsWorld.remove(this);
			world.graphicsWorld.remove(this.raycastBox);
		}
	}
};
var FollowTarget = class {
	character;
	isTargetReached;
	target;
	stopDistance;
	constructor(target, stopDistance = 1.3) {
		this.target = target;
		this.stopDistance = stopDistance;
	}
	setTarget(target) {
		this.target = target;
	}
	update(timeStep) {
		if (this.character.controlledObject !== void 0) {
			let source = new Vector3();
			let target = new Vector3();
			this.character.getWorldPosition(source);
			this.target.getWorldPosition(target);
			let viewVector = new Vector3().subVectors(target, source);
			if (viewVector.length() > this.stopDistance) this.isTargetReached = false;
			else this.isTargetReached = true;
			let forward = new Vector3(0, 0, 1).applyQuaternion(this.character.controlledObject.quaternion);
			viewVector.y = 0;
			viewVector.normalize();
			let angle = getSignedAngleBetweenVectors(forward, viewVector);
			let goingForward = forward.dot(threeVector(this.character.controlledObject.collision.velocity)) > 0;
			this.character.controlledObject.collision.velocity.length();
			if (forward.dot(viewVector) < 0) {
				this.character.controlledObject.triggerAction("reverse", true);
				this.character.controlledObject.triggerAction("throttle", false);
			} else {
				this.character.controlledObject.triggerAction("throttle", true);
				this.character.controlledObject.triggerAction("reverse", false);
			}
			if (Math.abs(angle) > .15) if (forward.dot(viewVector) > 0 || goingForward) if (angle > 0) {
				this.character.controlledObject.triggerAction("left", true);
				this.character.controlledObject.triggerAction("right", false);
			} else {
				this.character.controlledObject.triggerAction("right", true);
				this.character.controlledObject.triggerAction("left", false);
			}
			else if (angle > 0) {
				this.character.controlledObject.triggerAction("right", true);
				this.character.controlledObject.triggerAction("left", false);
			} else {
				this.character.controlledObject.triggerAction("left", true);
				this.character.controlledObject.triggerAction("right", false);
			}
			else {
				this.character.controlledObject.triggerAction("left", false);
				this.character.controlledObject.triggerAction("right", false);
			}
		} else {
			let viewVector = new Vector3().subVectors(this.target.position, this.character.position);
			this.character.setViewVector(viewVector);
			if (viewVector.length() > this.stopDistance) {
				this.isTargetReached = false;
				this.character.triggerAction("up", true);
			} else {
				this.isTargetReached = true;
				this.character.triggerAction("up", false);
				this.character.setOrientation(viewVector);
			}
		}
	}
};
var FollowPath = class extends FollowTarget {
	nodeRadius;
	reverse = false;
	staleTimer = 0;
	targetNode;
	constructor(firstNode, nodeRadius) {
		super(firstNode.object, 0);
		this.nodeRadius = nodeRadius;
		this.targetNode = firstNode;
	}
	update(timeStep) {
		super.update(timeStep);
		let source = new Vector3();
		let target = new Vector3();
		this.character.getWorldPosition(source);
		this.target.getWorldPosition(target);
		let viewVector = new Vector3().subVectors(target, source);
		viewVector.y = 0;
		let targetToNextNode = this.targetNode.nextNode.object.position.clone().sub(this.targetNode.object.position);
		targetToNextNode.y = 0;
		targetToNextNode.normalize();
		let slowDownAngle = viewVector.clone().normalize().dot(targetToNextNode);
		let speed = this.character.controlledObject.collision.velocity.length();
		if (slowDownAngle < .7 && viewVector.length() < 50 && speed > 10) {
			this.character.controlledObject.triggerAction("reverse", true);
			this.character.controlledObject.triggerAction("throttle", false);
		}
		if (speed < 1 || this.character.controlledObject.rayCastVehicle.numWheelsOnGround === 0) this.staleTimer += timeStep;
		else this.staleTimer = 0;
		if (this.staleTimer > 5) {
			let worldPos = new Vector3();
			this.targetNode.object.getWorldPosition(worldPos);
			worldPos.y += 3;
			this.character.controlledObject.collision.position = cannonVector(worldPos);
			this.character.controlledObject.collision.interpolatedPosition = cannonVector(worldPos);
			this.character.controlledObject.collision.angularVelocity = new Vec3();
			this.character.controlledObject.collision.quaternion.copy(this.character.controlledObject.collision.initQuaternion);
			this.staleTimer = 0;
		}
		if (viewVector.length() < this.nodeRadius) if (this.reverse) {
			super.setTarget(this.targetNode.previousNode.object);
			this.targetNode = this.targetNode.previousNode;
		} else {
			super.setTarget(this.targetNode.nextNode.object);
			this.targetNode = this.targetNode.nextNode;
		}
	}
};
var VehicleSpawnPoint = class {
	type;
	driver;
	firstAINode;
	object;
	constructor(object) {
		this.object = object;
	}
	spawn(loadingManager, world) {
		loadingManager.loadGLTF("build/assets/" + this.type + ".glb", (model) => {
			let vehicle = this.getNewVehicleByType(model, this.type);
			vehicle.spawnPoint = this.object;
			let worldPos = new Vector3();
			let worldQuat = new Quaternion();
			this.object.getWorldPosition(worldPos);
			this.object.getWorldQuaternion(worldQuat);
			vehicle.setPosition(worldPos.x, worldPos.y + 1, worldPos.z);
			vehicle.collision.quaternion.copy(cannonQuat(worldQuat));
			world.add(vehicle);
			if (this.driver !== void 0) loadingManager.loadGLTF("build/assets/boxman.glb", (charModel) => {
				let character = new Character(charModel);
				world.add(character);
				character.teleportToVehicle(vehicle, vehicle.seats[0]);
				if (this.driver === "player") character.takeControl();
				else if (this.driver === "ai") {
					if (this.firstAINode !== void 0) {
						let nodeFound = false;
						for (const pathName in world.paths) if (world.paths.hasOwnProperty(pathName)) {
							const path = world.paths[pathName];
							for (const nodeName in path.nodes) if (Object.prototype.hasOwnProperty.call(path.nodes, nodeName)) {
								const node = path.nodes[nodeName];
								if (node.object.name === this.firstAINode) {
									character.setBehaviour(new FollowPath(node, 10));
									nodeFound = true;
								}
							}
						}
						if (!nodeFound) console.error("Path node " + this.firstAINode + "not found.");
					}
				}
			});
		});
	}
	getNewVehicleByType(model, type) {
		switch (type) {
			case "car": return new Car(model);
			case "heli": return new Helicopter(model);
			case "airplane": return new Airplane(model);
			default: return new Car(model);
		}
	}
};
var CharacterSpawnPoint = class {
	object;
	constructor(object) {
		this.object = object;
	}
	spawn(loadingManager, world) {
		loadingManager.loadGLTF("build/assets/boxman.glb", (model) => {
			let player = new Character(model);
			let worldPos = new Vector3();
			this.object.getWorldPosition(worldPos);
			player.setPosition(worldPos.x, worldPos.y, worldPos.z);
			let forward = getForward(this.object);
			player.setOrientation(forward, true);
			world.add(player);
			player.takeControl();
		});
	}
};
var Scenario = class {
	id;
	name;
	spawnAlways = false;
	default = false;
	world;
	descriptionTitle;
	descriptionContent;
	rootNode;
	spawnPoints = [];
	invisible = false;
	initialCameraAngle;
	constructor(root, world) {
		this.rootNode = root;
		this.world = world;
		this.id = root.name;
		if (root.userData.hasOwnProperty("name")) this.name = root.userData.name;
		if (root.userData.hasOwnProperty("default") && root.userData.default === "true") this.default = true;
		if (root.userData.hasOwnProperty("spawn_always") && root.userData.spawn_always === "true") this.spawnAlways = true;
		if (root.userData.hasOwnProperty("invisible") && root.userData.invisible === "true") this.invisible = true;
		if (root.userData.hasOwnProperty("desc_title")) this.descriptionTitle = root.userData.desc_title;
		if (root.userData.hasOwnProperty("desc_content")) this.descriptionContent = root.userData.desc_content;
		if (root.userData.hasOwnProperty("camera_angle")) this.initialCameraAngle = root.userData.camera_angle;
		if (!this.invisible) this.createLaunchLink();
		root.traverse((child) => {
			if (child.hasOwnProperty("userData") && child.userData.hasOwnProperty("data")) {
				if (child.userData.data === "spawn") {
					if (child.userData.type === "car" || child.userData.type === "airplane" || child.userData.type === "heli") {
						let sp = new VehicleSpawnPoint(child);
						if (child.userData.hasOwnProperty("type")) sp.type = child.userData.type;
						if (child.userData.hasOwnProperty("driver")) {
							sp.driver = child.userData.driver;
							if (child.userData.driver === "ai" && child.userData.hasOwnProperty("first_node")) sp.firstAINode = child.userData.first_node;
						}
						this.spawnPoints.push(sp);
					} else if (child.userData.type === "player") {
						let sp = new CharacterSpawnPoint(child);
						this.spawnPoints.push(sp);
					}
				}
			}
		});
	}
	createLaunchLink() {
		this.world.params[this.name] = () => {
			this.world.launchScenario(this.id);
		};
	}
	launch(loadingManager, world) {
		this.spawnPoints.forEach((sp) => {
			sp.spawn(loadingManager, world);
		});
		if (!this.spawnAlways) {
			loadingManager.createWelcomeScreenCallback(this);
			world.cameraOperator.theta = this.initialCameraAngle;
			world.cameraOperator.phi = 15;
		}
	}
};
/**
* Based on "A Practical Analytic Model for Daylight"
* aka The Preetham Model, the de facto standard analytic skydome model
* http://www.cs.utah.edu/~shirley/papers/sunsky/sunsky.pdf
*
* First implemented by Simon Wallner
* http://www.simonwallner.at/projects/atmospheric-scattering
*
* Improved by Martin Upitis
* http://blenderartists.org/forum/showthread.php?245954-preethams-sky-impementation-HDR
*
* Three.js integration by zz85 http://twitter.com/blurspline
* Node.js module implementation by Danila Loginov https://loginov.rocks
*/
var SkyShader = {
	uniforms: {
		luminance: { value: 1 },
		turbidity: { value: 2 },
		rayleigh: { value: 1 },
		mieCoefficient: { value: .005 },
		mieDirectionalG: { value: .8 },
		sunPosition: { value: new Vector3() },
		cameraPos: { value: new Vector3() }
	},
	vertexShader: `
      uniform vec3 sunPosition;
      uniform float rayleigh;
      uniform float turbidity;
      uniform float mieCoefficient;
  
      varying vec3 vWorldPosition;
      varying vec3 vSunDirection;
      varying float vSunfade;
      varying vec3 vBetaR;
      varying vec3 vBetaM;
      varying float vSunE;
  
      const vec3 up = vec3( 0.0, 1.0, 0.0 );
  
      // constants for atmospheric scattering
      const float e = 2.71828182845904523536028747135266249775724709369995957;
      const float pi = 3.141592653589793238462643383279502884197169;
  
      // wavelength of used primaries, according to preetham
      const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
      // this pre-calcuation replaces older TotalRayleigh(vec3 lambda) function:
      // (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
      const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );
  
      // mie stuff
      // K coefficient for the primaries
      const float v = 4.0;
      const vec3 K = vec3( 0.686, 0.678, 0.666 );
      // MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
      const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );
  
      // earth shadow hack
      // cutoffAngle = pi / 1.95;
      const float cutoffAngle = 1.6110731556870734;
      const float steepness = 1.5;
      const float EE = 1000.0;
  
      float sunIntensity( float zenithAngleCos ) {
      	zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
      	return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
      }
  
      vec3 totalMie( float T ) {
      	float c = ( 0.2 * T ) * 10E-18;
      	return 0.434 * c * MieConst;
      }
  
      void main() {
  
      	vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
      	vWorldPosition = worldPosition.xyz;
  
      	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  
      	vSunDirection = normalize( sunPosition );
  
      	vSunE = sunIntensity( dot( vSunDirection, up ) );
  
      	vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );
  
      	float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );
  
      // extinction (absorbtion + out scattering)
      // rayleigh coefficients
      	vBetaR = totalRayleigh * rayleighCoefficient;
  
      // mie coefficients
      	vBetaM = totalMie( turbidity ) * mieCoefficient;
  
      }
    `,
	fragmentShader: `
      varying vec3 vWorldPosition;
      varying vec3 vSunDirection;
      varying float vSunfade;
      varying vec3 vBetaR;
      varying vec3 vBetaM;
      varying float vSunE;
  
      uniform float luminance;
      uniform float mieDirectionalG;
      uniform vec3 cameraPos;
  
      // constants for atmospheric scattering
      const float pi = 3.141592653589793238462643383279502884197169;
  
      const float n = 1.0003; // refractive index of air
      const float N = 2.545E25; // number of molecules per unit volume for air at
      // 288.15K and 1013mb (sea level -45 celsius)
  
      // optical length at zenith for molecules
      const float rayleighZenithLength = 8.4E3;
      const float mieZenithLength = 1.25E3;
      const vec3 up = vec3( 0.0, 1.0, 0.0 );
      // 66 arc seconds -> degrees, and the cosine of that
      const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;
  
      // 3.0 / ( 16.0 * pi )
      const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
      // 1.0 / ( 4.0 * pi )
      const float ONE_OVER_FOURPI = 0.07957747154594767;
  
      float rayleighPhase( float cosTheta ) {
      	return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
      }
  
      float hgPhase( float cosTheta, float g ) {
      	float g2 = pow( g, 2.0 );
      	float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
      	return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
      }
  
      // Filmic ToneMapping http://filmicgames.com/archives/75
      const float A = 0.15;
      const float B = 0.50;
      const float C = 0.10;
      const float D = 0.20;
      const float E = 0.02;
      const float F = 0.30;
  
      const float whiteScale = 1.0748724675633854; // 1.0 / Uncharted2Tonemap(1000.0)
  
      vec3 Uncharted2Tonemap( vec3 x ) {
      	return ( ( x * ( A * x + C * B ) + D * E ) / ( x * ( A * x + B ) + D * F ) ) - E / F;
      }
  
      void main() {
      // optical length
      // cutoff angle at 90 to avoid singularity in next formula.
      	float zenithAngle = acos( max( 0.0, dot( up, normalize( vWorldPosition - cameraPos ) ) ) );
      	float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
      	float sR = rayleighZenithLength * inverse;
      	float sM = mieZenithLength * inverse;
  
      // combined extinction factor
      	vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );
  
      // in scattering
      	float cosTheta = dot( normalize( vWorldPosition - cameraPos ), vSunDirection );
  
      	float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
      	vec3 betaRTheta = vBetaR * rPhase;
  
      	float mPhase = hgPhase( cosTheta, mieDirectionalG );
      	vec3 betaMTheta = vBetaM * mPhase;
  
      	vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
      	Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );
  
      // nightsky
      	vec3 direction = normalize( vWorldPosition - cameraPos );
      	float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
      	float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
      	vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
      	vec3 L0 = vec3( 0.1 ) * Fex;
  
      // composition + solar disc
      	float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
      	L0 += ( vSunE * 19000.0 * Fex ) * sundisk;
  
      	vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );
  
      	//vec3 curr = Uncharted2Tonemap( ( log2( 2.0 / pow( luminance, 4.0 ) ) ) * texColor );
        // vec3 color = texColor * whiteScale;
        vec3 color = texColor * 0.3;
  
      	vec3 retColor = pow( color, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );
  
      	gl_FragColor = vec4( retColor, 1.0 );
  
        #if defined( TONE_MAPPING )
          gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
        #endif
      } `
};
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
var Sky = class Sky extends Object3D {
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
	static LUZ_LEGADA = Math.PI;
	/** Sol a pino: o `lightIntensity: 2.5` do Sketchbook, convertido. */
	static SOL_ZENITE = 2.5 * Sky.LUZ_LEGADA;
	updateOrder = 5;
	sunPosition = new Vector3();
	csm;
	set theta(value) {
		this._theta = value;
		this.refreshSunPosition();
	}
	get theta() {
		return this._theta;
	}
	set phi(value) {
		this._phi = value;
		this.refreshSunPosition();
		this.refreshHemiIntensity();
		this.refreshSunColor();
	}
	get phi() {
		return this._phi;
	}
	/** 0 = seco, 1 = temporal. Engrossa a atmosfera e apaga o sol. */
	set rain(value) {
		this._rain = MathUtils.clamp(value, 0, 1);
		this.refreshSunPosition();
		this.refreshHemiIntensity();
		this.refreshSunColor();
		this.refreshFog();
	}
	get rain() {
		return this._rain;
	}
	/** Exposicao da cena. 1 = a do Sketchbook original. */
	set brilho(value) {
		this._brilho = MathUtils.clamp(value, .3, 2.5);
		this.refreshSunColor();
	}
	get brilho() {
		return this._brilho;
	}
	_phi = 50;
	_theta = 145;
	_rain = 0;
	_brilho = 1;
	hemiLight;
	maxHemiIntensity = .9 * Sky.LUZ_LEGADA;
	minHemiIntensity = .3 * Sky.LUZ_LEGADA;
	skyMesh;
	skyMaterial;
	fog;
	pmrem;
	ambiente = null;
	world;
	constructor(world) {
		super();
		this.world = world;
		this.skyMaterial = new ShaderMaterial({
			uniforms: UniformsUtils.clone(SkyShader.uniforms),
			fragmentShader: SkyShader.fragmentShader,
			vertexShader: SkyShader.vertexShader,
			side: 1
		});
		this.skyMesh = new Mesh(new SphereGeometry(1e3, 24, 12), this.skyMaterial);
		this.attach(this.skyMesh);
		this.hemiLight = new HemisphereLight(16777215, 16777215, 1);
		this.refreshHemiIntensity();
		this.hemiLight.color.setHSL(.59, .4, .6);
		this.hemiLight.groundColor.setHSL(.095, .2, .75);
		this.hemiLight.position.set(0, 50, 0);
		this.world.graphicsWorld.add(this.hemiLight);
		this.fog = new FogExp2(11125976, .0013);
		this.world.graphicsWorld.fog = this.fog;
		const splitsCallback = (amount, _near, _far, target) => {
			for (let i = amount - 1; i >= 0; i--) target.push(Math.pow(1 / 4, i));
		};
		this.csm = new CSM({
			maxFar: 320,
			lightIntensity: Sky.SOL_ZENITE,
			cascades: 3,
			shadowMapSize: 2048,
			camera: world.camera,
			parent: world.graphicsWorld,
			mode: "custom",
			lightMargin: 240,
			lightFar: 900,
			customSplitsCallback: splitsCallback
		});
		this.csm.fade = true;
		this.pmrem = new PMREMGenerator(world.renderer);
		this.refreshSunPosition();
		this.refreshSunColor();
		this.refreshFog();
		this.refreshEnvironment();
		world.graphicsWorld.add(this);
		world.registerUpdatable(this);
	}
	update(_timeScale) {
		this.position.copy(this.world.camera.position);
		this.refreshSunPosition();
		this.csm.update();
	}
	dispose() {
		this.pmrem.dispose();
		this.ambiente?.dispose();
		this.world.graphicsWorld.environment = null;
		this.csm.dispose();
		this.skyMesh.geometry.dispose();
		this.skyMaterial.dispose();
		this.world.graphicsWorld.remove(this.hemiLight);
		this.hemiLight.dispose();
	}
	refreshSunPosition() {
		const sunDistance = 10;
		this.sunPosition.x = sunDistance * Math.sin(this._theta * Math.PI / 180) * Math.cos(this._phi * Math.PI / 180);
		this.sunPosition.y = sunDistance * Math.sin(this._phi * Math.PI / 180);
		this.sunPosition.z = sunDistance * Math.cos(this._theta * Math.PI / 180) * Math.cos(this._phi * Math.PI / 180);
		const u = this.skyMaterial.uniforms;
		u["sunPosition"].value.copy(this.sunPosition);
		u["cameraPos"].value.copy(this.world.camera.position);
		u["turbidity"].value = 2.4 + this._rain * 9;
		u["rayleigh"].value = Math.max(.35, 2.2 - this._rain * 1.7);
		this.csm.lightDirection.set(-this.sunPosition.x, -this.sunPosition.y, -this.sunPosition.z).normalize();
	}
	refreshHemiIntensity() {
		this.hemiLight.intensity = this.minHemiIntensity + Math.pow(1 - Math.abs(this._phi - 90) / 90, .25) * (this.maxHemiIntensity - this.minHemiIntensity);
		this.hemiLight.intensity *= 1 + this._rain * .2;
	}
	/** Sol quente e fraco no horizonte, branco e forte no pino, cinza na chuva. */
	refreshSunColor() {
		const altura = Math.max(0, Math.sin(this._phi * Math.PI / 180));
		const cor = new Color(16756838).lerp(new Color(16774368), Math.min(1, altura * 1.8));
		if (this._rain > 0) cor.lerp(new Color(10465469), this._rain * .7);
		const intensidade = Sky.SOL_ZENITE * (.25 + altura * .75) * (1 - this._rain * .55);
		for (const luz of this.csm.lights) {
			luz.color.copy(cor);
			luz.intensity = intensidade;
		}
		this.world.renderer.toneMappingExposure = this._brilho * (1 - this._rain * .15);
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
	refreshEnvironment() {
		if (this.pmrem === void 0) return;
		const copia = new Mesh(new SphereGeometry(10, 16, 8), new ShaderMaterial({
			uniforms: UniformsUtils.clone(this.skyMaterial.uniforms),
			fragmentShader: SkyShader.fragmentShader,
			vertexShader: SkyShader.vertexShader,
			side: 1
		}));
		const cena = new Scene();
		cena.add(copia);
		const alvo = this.pmrem.fromScene(cena);
		this.ambiente?.dispose();
		this.ambiente = alvo.texture;
		this.world.graphicsWorld.environment = alvo.texture;
		this.world.graphicsWorld.environmentIntensity = .5;
		copia.geometry.dispose();
		copia.material.dispose();
	}
	refreshFog() {
		const altura = Math.max(0, Math.sin(this._phi * Math.PI / 180));
		this.fog.density = .0011 + this._rain * .0052 + (1 - altura) * .001;
		this.fog.color.setRGB(.66, .74, .82);
		if (this._rain > 0) this.fog.color.lerp(new Color(8884892), this._rain * .8);
	}
};
/**
* Ocean shader for three.js
* 
* Created by Jonathan Blaire https://codepen.io/knoland
* Original pen https://codepen.io/knoland/pen/XKxAJb
* 
* Adapted for Sketchbook by Jan Bláha
* https://github.com/swift502/Sketchbook
*/
var WaterShader = {
	uniforms: {
		iGlobalTime: {
			type: "f",
			value: .1
		},
		iResolution: {
			type: "v2",
			value: new Vector2()
		},
		cameraPos: { value: new Vector3() },
		lightDir: { value: new Vector3() }
	},
	vertexShader: `

    varying vec3 vWorldPosition;
    varying vec2 vTexCoord;

    void main()	{
        vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
        vWorldPosition = worldPosition.xyz;

        vTexCoord = uv;

        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }
    `,
	fragmentShader: `
    uniform float iGlobalTime;
    uniform vec2 iResolution;
    uniform vec3 cameraPos;
    uniform vec3 lightDir;

    varying vec3 vWorldPosition;
    varying vec2 vTexCoord;
  
    const int NUM_STEPS = 8;
    const float PI	 	= 3.1415;
    const float EPSILON	= 1e-3;
  
    // sea variables
    const int ITER_GEOMETRY = 3;
    const int ITER_FRAGMENT = 5;
    const float SEA_HEIGHT = 0.6;
    const float SEA_CHOPPY = 1.0;
    const float SEA_SPEED = 1.0;
    const float SEA_FREQ = 0.16;
    const vec3 SEA_BASE = vec3(0.1,0.19,0.22);
    const vec3 SEA_WATER_COLOR = vec3(0.8,0.9,0.6);
    mat2 octave_m = mat2(1.6,1.2,-1.2,1.6);
  
    mat3 fromEuler(vec3 ang) {
      vec2 a1 = vec2(sin(ang.x),cos(ang.x));
      vec2 a2 = vec2(sin(ang.y),cos(ang.y));
      vec2 a3 = vec2(sin(ang.z),cos(ang.z));
      mat3 m;
      m[0] = vec3(
          a1.y*a3.y+a1.x*a2.x*a3.x,
          a1.y*a2.x*a3.x+a3.y*a1.x,
          -a2.y*a3.x
      );
      m[1] = vec3(-a2.y*a1.x,a1.y*a2.y,a2.x);
      m[2] = vec3(
          a3.y*a1.x*a2.x+a1.y*a3.x,
        a1.x*a3.x-a1.y*a3.y*a2.x,
        a2.y*a3.y
      );
      return m;
    }
  
    float hash( vec2 p ) {
      float h = dot(p,vec2(127.1,311.7));	
      return fract(sin(h)*43758.5453123);
    }
  
    float noise( in vec2 p ) {
      vec2 i = floor(p);
      vec2 f = fract(p);	
      vec2 u = f * f * (3.0 - 2.0 * f);
      return -1.0 + 2.0 * mix(
          mix(
            hash(i + vec2(0.0,0.0)
        ), 
          hash(i + vec2(1.0,0.0)), u.x),
          mix(hash(i + vec2(0.0,1.0) ), 
          hash(i + vec2(1.0,1.0) ), u.x), 
        u.y
      );
    }
  
    float diffuse(vec3 n,vec3 l,float p) {
      return pow(dot(n,l) * 0.4 + 0.6,p);
    }
  
    float specular(vec3 n,vec3 l,vec3 e,float s) {    
      float nrm = (s + 8.0) / (3.1415 * 8.0);
      return pow(max(dot(reflect(e,n),l),0.0),s) * nrm;
    }
  
    vec3 getSkyColor(vec3 e) {
      e.y = max(e.y, 0.0);
      vec3 ret;
      ret.x = pow(1.0 - e.y, 2.0);
      ret.y = 1.0 - e.y;
      ret.z = 0.6+(1.0 - e.y) * 0.4;
      return ret;
    }
  
  
    float sea_octave(vec2 uv, float choppy) {
      uv += noise(uv);         
      vec2 wv = 1.0 - abs(sin(uv));
      vec2 swv = abs(cos(uv));    
      wv = mix(wv, swv, wv);
      return pow(1.0 - pow(wv.x * wv.y, 0.65), choppy);
    }
  
    float map(vec3 p) {
      float freq = SEA_FREQ;
      float amp = SEA_HEIGHT ;
      float choppy = SEA_CHOPPY;
      vec2 uv = p.xz; 
      uv.x *= 0.75;
  
	  float SEA_TIME = iGlobalTime * SEA_SPEED;
      float d, h = 0.0;    
      for(int i = 0; i < ITER_GEOMETRY; i++) {        
        d = sea_octave((uv + SEA_TIME) * freq, choppy);
        d += sea_octave((uv - SEA_TIME) * freq, choppy);
        h += d * amp;        
        uv *= octave_m;
        freq *= 1.9; 
        amp *= 0.22;
        choppy = mix(choppy, 1.0, 0.2);
      }
      return p.y - h;
    }
  
    float map_detailed(vec3 p) {
        float freq = SEA_FREQ;
        float amp = SEA_HEIGHT;
        float choppy = SEA_CHOPPY;
        vec2 uv = p.xz;
        uv.x *= 0.75;
  
		float SEA_TIME = iGlobalTime * SEA_SPEED;
        float d, h = 0.0;    
        for(int i = 0; i < ITER_FRAGMENT; i++) {        
          d = sea_octave((uv+SEA_TIME) * freq, choppy);
          d += sea_octave((uv-SEA_TIME) * freq, choppy);
          h += d * amp;        
          uv *= octave_m;
          freq *= 1.9; 
          amp *= 0.22;
          choppy = mix(choppy,1.0,0.2);
        }
        return p.y - h;
    }
  
    vec3 getSeaColor(
        vec3 p,
      vec3 n, 
      vec3 l, 
      vec3 eye, 
      vec3 dist
    ) {  
      float fresnel = 1.0 - max(dot(n,-eye),0.0);
      fresnel = pow(fresnel,3.0) * 0.65;
  
      vec3 reflected = getSkyColor(reflect(eye,n));    
      vec3 refracted = SEA_BASE + diffuse(n,l,80.0) * SEA_WATER_COLOR * 0.12; 
  
      vec3 color = mix(refracted,reflected,fresnel);
  
      float atten = max(1.0 - dot(dist,dist) * 0.001, 0.0);
      color += SEA_WATER_COLOR * (p.y - SEA_HEIGHT) * 0.18 * atten;
  
      float night = dot(l, vec3(0.0, 1.0, 0.0));
      night = clamp(night + 0.1, 0.0, 0.5) * 2.0;
      color *= vec3(night);

      color += vec3(specular(n,l,eye,60.0));
  
      return color;
    }
  
    // tracing
    vec3 getNormal(vec3 p, float eps) {
      vec3 n;
      n.y = map_detailed(p);    
      n.x = map_detailed(vec3(p.x+eps,p.y,p.z)) - n.y;
      n.z = map_detailed(vec3(p.x,p.y,p.z+eps)) - n.y;
      n.y = eps;
      return normalize(n);
    }
  
    float heightMapTracing(vec3 ori, vec3 dir, out vec3 p) {  

      vec3 oriComp = ori;
      oriComp.y -= vWorldPosition.y - SEA_HEIGHT;

      float tm = 0.0;
      float tx = 1000.0;
      float hx = map(oriComp + dir * tx);

      if(hx > 0.0) {
        return tx;   
      }
  
      float hm = map(oriComp + dir * tm);    
      float tmid = 0.0;
      for(int i = 0; i < NUM_STEPS; i++) {
        tmid = mix(tm,tx, hm/(hm-hx));                   
        p = oriComp + dir * tmid;   
        float hmid = map(p);
        if(hmid < 0.0) {
          tx = tmid;
          hx = hmid;
        } else {
          tm = tmid;
          hm = hmid;
         }
      }

      return tmid;
    }
  
    void main() {
      float time = iGlobalTime * 0.3;
  
      // ray
      vec3 ang = vec3(
        sin(time*3.0)*0.1,sin(time)*0.2+0.3,time
      );    

      vec3 dir = normalize( vWorldPosition - cameraPos );
  
      // tracing
      vec3 p;
      heightMapTracing(cameraPos,dir,p);
	  vec3 dist = vWorldPosition - cameraPos;
	  float EPSILON_NRM	= 0.1 / iResolution.x;
      vec3 n = getNormal(
        p,
        dot(dist,dist) * EPSILON_NRM
      );
  
      // color
      vec3 color = mix(
        getSkyColor(dir),
        getSeaColor(p,n,lightDir,dir,dist),
        pow(smoothstep(0.0,-0.05,dir.y),0.3)
      );
  
      // post
      gl_FragColor = vec4(pow(color,vec3(0.8)), 1.0) * 1.2;

      float fogfac = clamp(length(dist), 300.0, 600.0);
      fogfac -= 300.0;
      fogfac /= 300.0;
      gl_FragColor.a = 1.0 - fogfac;

      #if defined( TONE_MAPPING )
        gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
      #endif
    }
    `
};
var Ocean = class {
	updateOrder = 10;
	material;
	world;
	constructor(object, world) {
		this.world = world;
		let uniforms = UniformsUtils.clone(WaterShader.uniforms);
		uniforms.iResolution.value.x = window.innerWidth;
		uniforms.iResolution.value.y = window.innerHeight;
		this.material = new ShaderMaterial({
			uniforms,
			fragmentShader: WaterShader.fragmentShader,
			vertexShader: WaterShader.vertexShader
		});
		object.material = this.material;
		object.material.transparent = true;
	}
	update(timeStep) {
		this.material.uniforms.cameraPos.value.copy(this.world.camera.position);
		this.material.uniforms.lightDir.value.copy(new Vector3().copy(this.world.sky.sunPosition).normalize());
		this.material.uniforms.iGlobalTime.value += timeStep;
	}
};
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
*  - O `cannon.js` virou `cannon-es`, que nao chama mais `body.preStep` /
*    `body.postStep` sozinho. O laco de fisica passou a chamar, porque o
*    personagem e os veiculos do Sketchbook dependem desses ganchos.
*  - Existe `dispose()`: a tela do React monta e desmonta, e sem descarte
*    cada visita vazaria um contexto WebGL.
*/
var World = class {
	renderer;
	camera;
	composer;
	graphicsWorld;
	sky;
	physicsWorld;
	parallelPairs;
	physicsFrameRate;
	physicsFrameTime;
	physicsMaxPrediction;
	clock;
	renderDelta;
	logicDelta;
	requestDelta = 0;
	sinceLastFrame;
	justRendered;
	params;
	inputManager;
	cameraOperator;
	timeScaleTarget = 1;
	console;
	scenarios = [];
	characters = [];
	vehicles = [];
	paths = [];
	updatables = [];
	/** Elemento que hospeda o canvas — normalmente uma `div` do React. */
	container;
	/** Materiais de contato usados pelo cenario da fazenda. */
	groundMaterial = new Material("ground");
	lastScenarioID;
	running = false;
	disposed = false;
	fxaaPass;
	resizeObserver;
	constructor(container, worldScenePath) {
		this.container = container;
		this.renderer = new WebGLRenderer({
			antialias: true,
			powerPreference: "high-performance"
		});
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		this.renderer.toneMapping = 4;
		this.renderer.toneMappingExposure = 1;
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = 2;
		this.renderer.domElement.style.display = "block";
		this.renderer.domElement.style.width = "100%";
		this.renderer.domElement.style.height = "100%";
		this.renderer.domElement.style.outline = "none";
		container.appendChild(this.renderer.domElement);
		this.graphicsWorld = new Scene();
		this.camera = new PerspectiveCamera(80, 1, .25, 3e3);
		const renderPass = new RenderPass(this.graphicsWorld, this.camera);
		this.fxaaPass = new ShaderPass(FXAAShader);
		this.composer = new EffectComposer(this.renderer);
		this.composer.addPass(renderPass);
		this.composer.addPass(this.fxaaPass);
		this.physicsWorld = new World$1({ gravity: new Vec3(0, -9.81, 0) });
		this.physicsWorld.broadphase = new SAPBroadphase(this.physicsWorld);
		this.physicsWorld.solver.iterations = 10;
		this.physicsWorld.allowSleep = true;
		this.parallelPairs = [];
		this.physicsFrameRate = 60;
		this.physicsFrameTime = 1 / this.physicsFrameRate;
		this.physicsMaxPrediction = this.physicsFrameRate;
		this.clock = new Clock();
		this.renderDelta = 0;
		this.logicDelta = 0;
		this.sinceLastFrame = 0;
		this.justRendered = false;
		this.params = {
			Pointer_Lock: true,
			Mouse_Sensitivity: .3,
			Time_Scale: 1,
			Shadows: true,
			FXAA: true,
			Debug_Physics: false,
			Debug_FPS: false,
			Sun_Elevation: 50,
			Sun_Rotation: 145
		};
		this.console = new InfoStack();
		this.inputManager = new InputManager(this, this.renderer.domElement);
		this.cameraOperator = new CameraOperator(this, this.camera, this.params.Mouse_Sensitivity);
		this.sky = new Sky(this);
		this.resizeObserver = new ResizeObserver(() => this.onWindowResize());
		this.resizeObserver.observe(container);
		this.onWindowResize();
		if (worldScenePath !== void 0) {
			const loadingManager = new LoadingManager(this);
			loadingManager.onFinishedCallback = () => {
				this.update(1, 1);
				this.setTimeScale(1);
				UIManager.reportReady();
			};
			loadingManager.loadGLTF(worldScenePath, (gltf) => this.loadScene(loadingManager, gltf));
		}
		this.start();
	}
	onWindowResize() {
		const width = Math.max(1, this.container.clientWidth);
		const height = Math.max(1, this.container.clientHeight);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(width, height, false);
		const pixelRatio = this.renderer.getPixelRatio();
		this.fxaaPass.material.uniforms["resolution"].value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
		this.composer.setSize(width * pixelRatio, height * pixelRatio);
	}
	start() {
		if (this.running || this.disposed) return;
		this.running = true;
		this.clock.getDelta();
		this.render(this);
	}
	pause() {
		this.running = false;
	}
	dispose() {
		this.disposed = true;
		this.running = false;
		this.resizeObserver.disconnect();
		this.inputManager.dispose();
		this.sky.dispose();
		this.composer.dispose();
		this.renderer.dispose();
		this.renderer.domElement.remove();
	}
	update(timeStep, unscaledTimeStep) {
		this.updatePhysics(timeStep);
		this.updatables.forEach((entity) => {
			entity.update(timeStep, unscaledTimeStep);
		});
		this.params.Time_Scale = MathUtils.lerp(this.params.Time_Scale, this.timeScaleTarget, .2);
	}
	updatePhysics(timeStep) {
		for (const body of this.physicsWorld.bodies) body.preStep?.(body);
		this.physicsWorld.step(this.physicsFrameTime, timeStep, this.physicsMaxPrediction);
		for (const body of this.physicsWorld.bodies) body.postStep?.(body);
		this.characters.forEach((char) => {
			if (this.isOutOfBounds(char.characterCapsule.body.position)) this.outOfBoundsRespawn(char.characterCapsule.body);
		});
		this.vehicles.forEach((vehicle) => {
			if (this.isOutOfBounds(vehicle.rayCastVehicle.chassisBody.position)) {
				let worldPos = new Vector3();
				vehicle.spawnPoint.getWorldPosition(worldPos);
				worldPos.y += 1;
				this.outOfBoundsRespawn(vehicle.rayCastVehicle.chassisBody, cannonVector(worldPos));
			}
		});
	}
	/**
	* Limites do campo.
	*
	* No original os numeros eram os do `world.glb`. Aqui sao os da fazenda:
	* 800 m de lado, e qualquer coisa que desca abaixo do leito do lago sumiu.
	*/
	isOutOfBounds(position) {
		return !(position.x > -420 && position.x < 420 && position.z > -420 && position.z < 420 && position.y > -40);
	}
	outOfBoundsRespawn(body, position) {
		let newPos = position || new Vec3(0, 16, 0);
		let newQuat = new Quaternion$1(0, 0, 0, 1);
		body.position.copy(newPos);
		body.interpolatedPosition.copy(newPos);
		body.quaternion.copy(newQuat);
		body.interpolatedQuaternion.copy(newQuat);
		body.velocity.setZero();
		body.angularVelocity.setZero();
	}
	/**
	* Rendering loop.
	* Implements fps limiter and frame-skipping
	* Calls world's "update" function before rendering.
	*/
	render(world) {
		if (!this.running) return;
		this.requestDelta = this.clock.getDelta();
		requestAnimationFrame(() => {
			world.render(world);
		});
		let unscaledTimeStep = this.requestDelta + this.renderDelta + this.logicDelta;
		unscaledTimeStep = Math.min(unscaledTimeStep, 1 / 30);
		let timeStep = unscaledTimeStep * this.params.Time_Scale;
		world.update(timeStep, unscaledTimeStep);
		this.logicDelta = this.clock.getDelta();
		let interval = 1 / 60;
		this.sinceLastFrame += this.requestDelta + this.renderDelta + this.logicDelta;
		this.sinceLastFrame %= interval;
		if (this.params.FXAA) this.composer.render();
		else this.renderer.render(this.graphicsWorld, this.camera);
		this.renderDelta = this.clock.getDelta();
	}
	setTimeScale(value) {
		this.params.Time_Scale = value;
		this.timeScaleTarget = value;
	}
	add(worldEntity) {
		worldEntity.addToWorld(this);
		this.registerUpdatable(worldEntity);
	}
	registerUpdatable(registree) {
		this.updatables.push(registree);
		this.updatables.sort((a, b) => a.updateOrder > b.updateOrder ? 1 : -1);
	}
	remove(worldEntity) {
		worldEntity.removeFromWorld(this);
		this.unregisterUpdatable(worldEntity);
	}
	unregisterUpdatable(registree) {
		pull(this.updatables, registree);
	}
	loadScene(loadingManager, gltf) {
		gltf.scene.traverse((child) => {
			if (child.hasOwnProperty("userData")) {
				if (child.type === "Mesh") {
					setupMeshProperties(child);
					this.sky.csm.setupMaterial(child.material);
					if (child.material.name === "ocean") this.registerUpdatable(new Ocean(child, this));
				}
				if (child.userData.hasOwnProperty("data")) {
					if (child.userData.data === "physics") {
						if (child.userData.hasOwnProperty("type")) {
							if (child.userData.type === "box") {
								let phys = new BoxCollider({ size: new Vector3(child.scale.x, child.scale.y, child.scale.z) });
								phys.body.position.copy(cannonVector(child.position));
								phys.body.quaternion.copy(cannonQuat(child.quaternion));
								phys.body.updateAABB();
								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders;
								});
								this.physicsWorld.addBody(phys.body);
							} else if (child.userData.type === "trimesh") {
								let phys = new TrimeshCollider(child, {});
								this.physicsWorld.addBody(phys.body);
							}
							child.visible = false;
						}
					}
					if (child.userData.data === "path") this.paths.push(new Path(child));
					if (child.userData.data === "scenario") this.scenarios.push(new Scenario(child, this));
				}
			}
		});
		this.graphicsWorld.add(gltf.scene);
		let defaultScenarioID;
		for (const scenario of this.scenarios) if (scenario.default) {
			defaultScenarioID = scenario.id;
			break;
		}
		if (defaultScenarioID !== void 0) this.launchScenario(defaultScenarioID, loadingManager);
	}
	launchScenario(scenarioID, loadingManager) {
		this.lastScenarioID = scenarioID;
		this.clearEntities();
		if (!loadingManager) loadingManager = new LoadingManager(this);
		for (const scenario of this.scenarios) if (scenario.id === scenarioID || scenario.spawnAlways) scenario.launch(loadingManager, this);
	}
	restartScenario() {
		if (this.lastScenarioID !== void 0) {
			document.exitPointerLock();
			this.launchScenario(this.lastScenarioID);
		} else console.warn("Can't restart scenario. Last scenarioID is undefined.");
	}
	clearEntities() {
		for (let i = 0; i < this.characters.length; i++) {
			this.remove(this.characters[i]);
			i--;
		}
		for (let i = 0; i < this.vehicles.length; i++) {
			this.remove(this.vehicles[i]);
			i--;
		}
	}
	scrollTheTimeScale(scrollAmount) {
		const timeScaleBottomLimit = .003;
		const timeScaleChangeSpeed = 1.3;
		if (scrollAmount > 0) {
			this.timeScaleTarget /= timeScaleChangeSpeed;
			if (this.timeScaleTarget < timeScaleBottomLimit) this.timeScaleTarget = 0;
		} else {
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
	updateControls(controls) {
		UIManager.reportControls(controls);
	}
};
var G = 9.80665;
/**
* Máquina agrícola dirigível — o `Car` do Sketchbook, especializado.
*
* POR QUE HERDAR EM VEZ DE REESCREVER
* O `Car` do Sketchbook já resolve o que é difícil: veículo de raycast com
* quatro suspensões, esterçamento amortecido por mola com correção de deriva,
* controle de atitude no ar, troca de marcha com tempo morto, bancos, portas e
* a entrada e saída do personagem. Nada disso precisa ser refeito. O que falta
* para o produto é o que esta classe acrescenta:
*
*   1. TERRENO. O atrito de cada roda passa a ser lido do solo a cada passo da
*      física (`atritoEm`). Barro devolve ~18% do que terra firme devolve, e é
*      isso que faz a roda girar sem a máquina sair do lugar. Atolar deixa de
*      ser animação e vira consequência.
*   2. PESO E PORTE. O `Car` nasce com 50 kg e roda de 25 cm. Uma máquina
*      agrícola tem toneladas, rodas de 78 cm e centro de gravidade alto — e é
*      exatamente o centro alto que faz TOMBAR numa curva em declive.
*   3. MOTOR DIESEL. A tabela de marchas vem das relações reais de
*      transmissão, então a rotação publicada na telemetria é a rotação que o
*      eixo teria de verdade.
*   4. TELEMETRIA. A cada quadro a máquina publica um `EstadoVeiculo`, que é o
*      contrato que `sensores.ts` traduz em leituras de DS18B20, DHT22,
*      MPU6050 e transdutor de pressão — e daí para o pacote REV J.
*/
var MaquinaAgricola = class extends Car {
	estado = criarEstadoVeiculo();
	modelo;
	/** Posições locais das rodas, guardadas antes de o motor sobrescrevê-las. */
	ancoras = [];
	raioRoda;
	implementoLigado = false;
	luzesLigadas = false;
	/** Teto de impulso do freio de serviço pedido pelo operador (N·s por roda). */
	freioComandadoNs = 0;
	velocidadeAnterior = new Vec3();
	aceleracaoFiltrada = new Vector3(0, G, 0);
	tempoTombado = 0;
	patinagemAtual = 0;
	cargaAtual = 0;
	rpmAtual;
	constructor(modelo) {
		super(modelo);
		this.modelo = modelo;
		const esp = modelo.especificacao;
		this.rpmAtual = esp.motor.rpmMinimo;
		this.raioRoda = .5;
		this.collision.mass = esp.massaKg;
		this.collision.updateMassProperties();
		this.collision.angularDamping = .12;
		this.collision.linearDamping = .01;
		this.collision.allowSleep = false;
		const s = esp.suspensao;
		for (let i = 0; i < this.wheels.length; i++) {
			const roda = this.wheels[i];
			const info = this.rayCastVehicle.wheelInfos[roda.rayCastWheelInfoIndex];
			this.ancoras.push(roda.position.clone());
			const caixa = new Box3().setFromObject(roda.wheelObject);
			const raio = Math.max(caixa.max.y - caixa.min.y, caixa.max.z - caixa.min.z) / 2;
			this.raioRoda = Math.max(this.raioRoda, raio);
			info.radius = raio;
			info.suspensionStiffness = s.rigidez;
			info.suspensionRestLength = s.cursoRepouso;
			info.maxSuspensionTravel = s.cursoMax;
			info.dampingCompression = s.amortCompressao;
			info.dampingRelaxation = s.amortRelaxamento;
			info.frictionSlip = s.atritoBase;
			info.rollInfluence = s.influenciaRolagem;
			info.maxSuspensionForce = 1e7;
			info.useCustomSlidingRotationalSpeed = true;
			info.customSlidingRotationalSpeed = -30;
			info.chassisConnectionPointLocal.set(roda.position.x, roda.position.y + s.cursoRepouso, roda.position.z);
		}
		const omegaPotencia = esp.motor.rpmPotenciaMax * 2 * Math.PI / 60;
		const velocidadeDe = (relacao) => relacao === 0 ? 0 : omegaPotencia / Math.abs(relacao) * this.raioRoda;
		const tabela = {
			R: -velocidadeDe(esp.marchas[0]),
			"0": 0
		};
		for (let i = 2; i < esp.marchas.length; i++) tabela[String(i - 1)] = velocidadeDe(esp.marchas[i]);
		this.gearsMaxSpeeds = tabela;
		this.maxGears = esp.marchas.length - 2;
		this.engineForce = esp.massaKg * 9;
		this.maxSteerVal = esp.estercoMaxRad;
	}
	/**
	* Freio de serviço — guardado aqui, aplicado no passo da física.
	*
	* Duas coisas precisavam mudar em relação ao que o `Car` faz.
	*
	* O FILTRO. O carro de demonstração do Sketchbook freia com
	* `setBrake(força, "rwd")`, porque ele tem tração traseira. Aqui nenhuma
	* roda é `rwd`: o catálogo marca cada roda como `awd` (motriz) ou `none`.
	* O filtro não casava com nenhuma roda de nenhuma máquina, então o pedal
	* não chegava a lugar algum — enquanto `update()` seguia publicando
	* `freio: 1` e `travado: true` na telemetria. O pacote REV J afirmava uma
	* frenagem que a física nunca viu. O filtro é ignorado de propósito: o
	* freio de uma máquina agrícola age nas rodas do eixo motriz, que são
	* exatamente as que interessam aqui.
	*
	* O DESTINO. O valor não vai direto para `wheelInfos`, porque
	* `physicsPreStep` reescreve `brake` a cada passo para cobrar a resistência
	* ao rolamento. Guardar o comando e somá-lo lá é o que faz as duas coisas
	* conviverem: o solo cobra sempre, o operador cobra quando pisa.
	*/
	setBrake(forca, _filtroTracao) {
		this.freioComandadoNs = forca;
	}
	/**
	* Antes de cada passo: o solo decide quanta força a roda consegue devolver.
	*
	* É o gancho que o Sketchbook já usava para o esterçamento; aqui ele ganha o
	* terreno. Sem isso, lama e terra firme seriam a mesma coisa.
	*/
	physicsPreStep(body, car) {
		super.physicsPreStep(body, car);
		const esp = this.modelo.especificacao;
		const dt = this.world?.physicsFrameTime ?? 1 / 60;
		for (const info of this.rayCastVehicle.wheelInfos) {
			const contato = info.raycastResult.hitPointWorld;
			const noChao = info.raycastResult.body != null;
			const x = noChao ? contato.x : body.position.x;
			const z = noChao ? contato.z : body.position.z;
			info.frictionSlip = esp.suspensao.atritoBase * atritoEm(x, z);
			const arrasto = rolamentoEm(x, z) * info.suspensionForce * dt;
			info.brake = this.freioComandadoNs + arrasto;
		}
		const fundo = body.position.y - esp.alturaCgM;
		const submerso = distanciaAguaM(body.position.x, body.position.z) <= .5 ? Math.max(0, NIVEL_AGUA - fundo) : 0;
		if (submerso > 0) {
			const fracao = Math.min(1, submerso / 1.6);
			body.applyForce(new Vec3(0, esp.massaKg * G * .55 * fracao, 0), new Vec3(0, 0, 0));
			body.linearDamping = .01 + fracao * .65;
			body.angularDamping = .12 + fracao * .5;
		} else {
			body.linearDamping = .01;
			body.angularDamping = .12;
		}
		this.estado.submersoM = submerso;
	}
	update(timeStep) {
		super.update(timeStep);
		const esp = this.modelo.especificacao;
		const e = this.estado;
		const q = this.quaternion;
		const euler = new Euler().setFromQuaternion(q, "YXZ");
		e.guinada = euler.y;
		e.arfagem = euler.x;
		e.rolagem = euler.z;
		const angLocal = this.collision.vectorToLocalFrame(this.collision.angularVelocity, new Vec3());
		e.velRolagem = angLocal.z;
		e.velArfagem = angLocal.x;
		e.velGuinada = angLocal.y;
		e.x = this.collision.position.x;
		e.y = this.collision.position.y;
		e.z = this.collision.position.z;
		e.vx = this.collision.velocity.x;
		e.vy = this.collision.velocity.y;
		e.vz = this.collision.velocity.z;
		e.velocidadeFrenteMs = this.speed;
		e.rodas.length = 0;
		let piorAderencia = 1;
		for (let i = 0; i < this.wheels.length; i++) {
			const roda = this.wheels[i];
			const info = this.rayCastVehicle.wheelInfos[roda.rayCastWheelInfoIndex];
			const noChao = info.raycastResult.body != null;
			const ancora = this.ancoras[i] ?? new Vector3();
			e.rodas.push({
				ancoraX: ancora.x,
				ancoraY: ancora.y,
				ancoraZ: ancora.z,
				raioM: info.radius,
				motriz: roda.drive === "awd",
				direcional: roda.steering,
				compressaoM: info.suspensionRestLength - info.suspensionLength,
				velCompressao: -info.suspensionRelativeVelocity,
				cargaN: info.suspensionForce,
				omega: info.deltaRotation / Math.max(1e-6, timeStep),
				slip: 1 - Math.min(1, info.skidInfo),
				deriva: 0,
				noChao,
				contatoX: info.raycastResult.hitPointWorld.x,
				contatoY: info.raycastResult.hitPointWorld.y,
				contatoZ: info.raycastResult.hitPointWorld.z,
				atrito: info.frictionSlip / Math.max(.001, esp.suspensao.atritoBase),
				giro: info.rotation
			});
			if (roda.drive === "awd") piorAderencia = Math.min(piorAderencia, info.skidInfo);
		}
		this.patinagemAtual = 1 - piorAderencia;
		e.patinagem = this.patinagemAtual;
		const emRe = this.speed < -.15;
		const marchaAtual = emRe ? 0 : this.gear;
		const relacao = emRe ? esp.marchas[0] : esp.marchas[this.gear + 1] ?? esp.marchas[2];
		const rpmDaRoda = Math.abs(this.speed) / this.raioRoda * Math.abs(relacao) * (60 / (2 * Math.PI));
		const acelerando = this.actions["throttle"]?.isPressed || this.actions["reverse"]?.isPressed;
		const alvo = Math.max(esp.motor.rpmMinimo + (acelerando ? 350 : 0), rpmDaRoda);
		this.rpmAtual = MathUtils.clamp(MathUtils.lerp(this.rpmAtual, alvo, Math.min(1, timeStep * 7)), esp.motor.rpmMinimo, esp.motor.rpmCorte);
		e.rpm = this.rpmAtual;
		const parado = Math.abs(this.speed) < .35;
		e.marcha = emRe ? 0 : parado && !acelerando ? 1 : 1 + marchaAtual;
		e.acelerador = acelerando ? 1 : 0;
		e.freio = this.actions["brake"]?.isPressed ? 1 : 0;
		e.travado = this.actions["brake"]?.isPressed ?? false;
		e.esterco = this.steeringSimulator.position;
		e.implemento = this.implementoLigado;
		const torqueDisponivel = fracaoTorque(this.rpmAtual, esp.motor);
		this.cargaAtual = Math.min(1, (acelerando ? torqueDisponivel : .08) + (this.implementoLigado ? esp.cargaImplemento : 0) + this.patinagemAtual * .18) * (acelerando || this.implementoLigado ? 1 : .35);
		e.carga = this.cargaAtual;
		if (timeStep > 1e-5) {
			const dv = new Vec3();
			this.collision.velocity.vsub(this.velocidadeAnterior, dv);
			const especifica = new Vector3(dv.x / timeStep, dv.y / timeStep + G, dv.z / timeStep).applyQuaternion(q.clone().invert());
			this.aceleracaoFiltrada.lerp(especifica, Math.min(1, timeStep / .05));
		}
		this.velocidadeAnterior.copy(this.collision.velocity);
		e.acelLocalX = this.aceleracaoFiltrada.x;
		e.acelLocalY = this.aceleracaoFiltrada.y;
		e.acelLocalZ = this.aceleracaoFiltrada.z;
		if (new Vector3(0, 1, 0).applyQuaternion(q).y < .28) this.tempoTombado += timeStep;
		else this.tempoTombado = 0;
		e.tombado = this.tempoTombado > .7;
		e.horimetroH += timeStep / 3600;
		const fracaoRpm = (this.rpmAtual - esp.motor.rpmMinimo) / (esp.motor.rpmCorte - esp.motor.rpmMinimo);
		for (const peca of this.modelo.giratorias) {
			if (peca.comImplemento && !this.implementoLigado) continue;
			const rpm = peca.rpm * (peca.comImplemento ? 1 : .35 + fracaoRpm);
			peca.objeto.rotation[peca.eixo] += rpm / 60 * Math.PI * 2 * timeStep;
		}
	}
	/**
	* F engata e desengata o implemento — não desce da máquina.
	*
	* No Sketchbook, F é `exitVehicle`: o personagem sai pela porta com uma
	* animação que depende de portas e pontos de entrada exportados do Blender.
	* As máquinas daqui são montadas em código e não têm porta, e a saída
	* derrubava o laço de quadro inteiro — a tela congelava.
	*
	* A saída a pé não é o produto: o que este simulador precisa demonstrar é a
	* máquina trabalhando e a placa medindo. Então F passa a fazer o que a
	* própria interface já anuncia — engatar a tomada de força — e o caminho que
	* quebrava deixa de existir em vez de ficar escondido atrás de um try.
	*/
	handleKeyboardEvent(event, code, pressed) {
		if (code === "KeyF") {
			if (pressed && !event.repeat) this.definirImplemento(!this.implementoLigado);
			return;
		}
		super.handleKeyboardEvent(event, code, pressed);
	}
	definirImplemento(ligado) {
		this.implementoLigado = ligado;
	}
	definirLuzes(ligadas) {
		if (this.luzesLigadas === ligadas) return;
		this.luzesLigadas = ligadas;
		for (const farol of this.modelo.farois) {
			const mat = farol.material;
			mat.emissiveIntensity = ligadas ? 2.4 : 0;
		}
	}
	/** Recoloca a máquina em pé num ponto do campo. */
	reposicionar(x, y, z, guinada = 0) {
		const q = new Quaternion$1().setFromEuler(0, guinada, 0);
		this.collision.position.set(x, y, z);
		this.collision.interpolatedPosition.set(x, y, z);
		this.collision.quaternion.copy(q);
		this.collision.interpolatedQuaternion.copy(q);
		this.collision.velocity.setZero();
		this.collision.angularVelocity.setZero();
		this.collision.force.setZero();
		this.collision.torque.setZero();
		this.tempoTombado = 0;
		this.gear = 1;
		this.freioComandadoNs = 0;
		this.rpmAtual = this.modelo.especificacao.motor.rpmMinimo;
		for (let i = 0; i < this.rayCastVehicle.wheelInfos.length; i++) {
			this.rayCastVehicle.applyEngineForce(0, i);
			this.rayCastVehicle.setBrake(0, i);
			this.rayCastVehicle.setSteeringValue(0, i);
		}
	}
	/** Solta acelerador e direção — usado ao pausar. */
	soltarComandos() {
		this.resetControls();
	}
	addToWorld(world) {
		super.addToWorld(world);
		this.registrarSombras(world);
	}
	registrarSombras(world) {
		const registrado = /* @__PURE__ */ new Set();
		const registrar = (raiz) => {
			raiz.traverse((filho) => {
				const malha = filho;
				if (!malha.isMesh) return;
				malha.castShadow = true;
				malha.receiveShadow = true;
				const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
				for (const mat of mats) {
					if (!mat || registrado.has(mat)) continue;
					registrado.add(mat);
					world.sky.csm.setupMaterial(mat);
				}
			});
		};
		registrar(this);
		for (const roda of this.wheels) registrar(roda.wheelObject);
	}
};
/**
* A fazenda: terreno, água, sede, lavoura e mata.
*
* Substitui o `world.glb` de 26 MB do Sketchbook. Lá o cenário era um modelo
* exportado do Blender; aqui ele é gerado do MESMO mapa de alturas que a
* física amostra (`dominio/campo3d/terreno.ts`). Isso não é economia de
* arquivo: é a garantia de que o barranco que se vê na tela é o barranco que
* inclina a máquina e que o MPU6050 mede. Se fossem duas fontes, o trator
* poderia parecer plano enquanto o sensor acusa 20° — e a demonstração
* perderia o sentido.
*
* A malha visual e o campo de alturas da física usam a MESMA grade de 256×256:
* um triângulo na tela é um triângulo na colisão.
*
* O caminho de entrada no motor é o do próprio Sketchbook: corpos entram em
* `world.physicsWorld`, malhas em `world.graphicsWorld` e todo material passa
* por `world.sky.csm.setupMaterial` — sem isso a cascata de sombras não
* enxerga o objeto e ele fica sem sombra.
*/
/** Gerador determinístico: a fazenda é a mesma em toda máquina, toda sessão. */
function sorteio(semente) {
	let s = semente;
	return () => {
		s = (s * 1664525 + 1013904223) % 4294967296;
		return s / 4294967296;
	};
}
var COR_TALHAO = new Color("#5a7038");
var COR_TALHAO_SECO = new Color("#7e8f46");
var COR_VARZEA = new Color("#39482f");
var COR_PEDRA = new Color("#7d7767");
var COR_ENCOSTA = new Color("#6d6440");
var COR_SEDE = new Color("#8d8677");
var COR_ESTRADA = new Color("#9c8a68");
function malhaTerreno() {
	const g = new PlaneGeometry(800, 800, 255, 255);
	g.rotateX(-Math.PI / 2);
	const pos = g.attributes["position"];
	const cores = new Float32Array(pos.count * 3);
	const cor = new Color();
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const z = pos.getZ(i);
		pos.setY(i, alturaEm(x, z));
		const molhado = encharcamentoEm(x, z);
		const dPedra = Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z);
		const dSede = Math.hypot(x - SEDE.x, z - SEDE.z);
		const dEncosta = Math.hypot(x - ENCOSTA.x, z - ENCOSTA.z);
		if (distanciaEstrada(x, z) < ESTRADA.largura * .85) cor.copy(COR_ESTRADA);
		else if (dSede < SEDE.raio) cor.copy(COR_SEDE).lerp(COR_TALHAO, Math.min(1, dSede / SEDE.raio));
		else if (dPedra < PEDREGULHO.raio) cor.copy(COR_PEDRA).lerp(COR_TALHAO, dPedra / PEDREGULHO.raio);
		else if (molhado > .12) cor.copy(COR_TALHAO).lerp(COR_VARZEA, molhado);
		else if (dEncosta < ENCOSTA.raio) cor.copy(COR_TALHAO).lerp(COR_ENCOSTA, 1 - dEncosta / ENCOSTA.raio);
		else {
			const linha = (Math.sin(x * .42) + 1) / 2;
			cor.copy(COR_TALHAO).lerp(COR_TALHAO_SECO, linha * .45);
		}
		const ruido = (Math.sin(x * 3.1 + z * 1.7) + Math.sin(x * .9 - z * 2.3)) * .02;
		cores[i * 3] = Math.max(0, cor.r + ruido);
		cores[i * 3 + 1] = Math.max(0, cor.g + ruido);
		cores[i * 3 + 2] = Math.max(0, cor.b + ruido * .5);
	}
	g.setAttribute("color", new BufferAttribute(cores, 3));
	g.computeVertexNormals();
	const malha = new Mesh(g, new MeshStandardMaterial({
		vertexColors: true,
		roughness: .95,
		metalness: 0
	}));
	malha.receiveShadow = true;
	return malha;
}
/**
* Campo de alturas da física.
*
* O cannon define o campo no plano XY com a altura em Z, então o corpo é
* girado −90° em X: o eixo local X vira o X do mundo, o Y local vira −Z e a
* altura vira Y. A origem do corpo é o CANTO da grade, não o centro.
*/
function corpoTerreno() {
	const dados = [];
	for (let i = 0; i < 256; i++) {
		const coluna = [];
		const x = -400 + i * PASSO_M;
		for (let j = 0; j < 256; j++) coluna.push(alturaEm(x, 400 - j * PASSO_M));
		dados.push(coluna);
	}
	const forma = new Heightfield(dados, { elementSize: PASSO_M });
	const mat = new Material("solo");
	mat.friction = .4;
	const corpo = new Body({
		mass: 0,
		material: mat
	});
	corpo.addShape(forma);
	corpo.position.set(-400, 0, 400);
	corpo.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
	return corpo;
}
function malhaAgua() {
	const lago = new CircleGeometry(LAGO.raio + 3, 64);
	lago.translate(LAGO.x, -LAGO.z, 0);
	const angulo = Math.atan2(CORREGO.z2 - CORREGO.z1, CORREGO.x2 - CORREGO.x1);
	const corrego = new PlaneGeometry(Math.hypot(CORREGO.x2 - CORREGO.x1, CORREGO.z2 - CORREGO.z1), CORREGO.largura + 4);
	corrego.rotateZ(-angulo);
	corrego.translate((CORREGO.x1 + CORREGO.x2) / 2, -(CORREGO.z1 + CORREGO.z2) / 2, 0);
	const junta = mergeGeometries([lago, corrego], false);
	lago.dispose();
	corrego.dispose();
	const malha = new Mesh(junta, new MeshBasicMaterial());
	malha.rotation.x = -Math.PI / 2;
	malha.position.y = NIVEL_AGUA;
	malha.renderOrder = 1;
	return malha;
}
/**
* Chuva em pontos, ancorada na câmera.
*
* São 6 mil gotas numa caixa de 60 m que segue a câmera: dá densidade sem
* simular o campo inteiro. A intensidade é a MESMA variável que reduz o atrito
* do solo — a chuva na tela e a chuva no modelo não são coisas diferentes.
*/
var Chuva = class Chuva {
	camera;
	updateOrder = 12;
	pontos;
	static TOTAL = 6e3;
	static CAIXA = 60;
	material;
	geometria = new BufferGeometry();
	posicoes = new Float32Array(Chuva.TOTAL * 3);
	velocidades = new Float32Array(Chuva.TOTAL);
	intensidade = 0;
	constructor(camera) {
		this.camera = camera;
		for (let i = 0; i < Chuva.TOTAL; i++) {
			this.posicoes[i * 3] = (Math.random() - .5) * Chuva.CAIXA;
			this.posicoes[i * 3 + 1] = Math.random() * Chuva.CAIXA;
			this.posicoes[i * 3 + 2] = (Math.random() - .5) * Chuva.CAIXA;
			this.velocidades[i] = 14 + Math.random() * 10;
		}
		this.geometria.setAttribute("position", new BufferAttribute(this.posicoes, 3));
		this.material = new PointsMaterial({
			color: 13097960,
			size: .09,
			transparent: true,
			opacity: 0,
			depthWrite: false
		});
		this.pontos = new Points(this.geometria, this.material);
		this.pontos.frustumCulled = false;
		this.pontos.visible = false;
	}
	definirIntensidade(v) {
		this.intensidade = Math.max(0, Math.min(1, v));
		this.material.opacity = this.intensidade * .62;
		this.pontos.visible = this.intensidade > .01;
	}
	update(_timeStep, semEscala) {
		if (!this.pontos.visible) return;
		this.pontos.position.copy(this.camera.position);
		const meia = Chuva.CAIXA / 2;
		const visiveis = Math.floor(Chuva.TOTAL * this.intensidade);
		for (let i = 0; i < visiveis; i++) {
			const iy = i * 3 + 1;
			this.posicoes[iy] = this.posicoes[iy] - this.velocidades[i] * semEscala;
			if (this.posicoes[iy] < -meia) {
				this.posicoes[iy] = meia;
				this.posicoes[i * 3] = (Math.random() - .5) * Chuva.CAIXA;
				this.posicoes[i * 3 + 2] = (Math.random() - .5) * Chuva.CAIXA;
			}
		}
		this.geometria.setDrawRange(0, visiveis);
		this.geometria.attributes["position"].needsUpdate = true;
	}
	descartar() {
		this.geometria.dispose();
		this.material.dispose();
	}
};
function pos(o, x, y, z) {
	o.position.set(x, y, z);
	return o;
}
function galpao(largura, altura, profundidade, cor) {
	const g = new Group();
	const parede = .34;
	for (const lado of [-1, 1]) g.add(pos(chapaM(parede, altura, profundidade, cor), lado * (largura - parede) / 2, altura / 2, 0));
	g.add(pos(chapaM(largura, altura, parede, cor), 0, altura / 2, -(profundidade - parede) / 2));
	for (const lado of [-1, 1]) g.add(pos(chapaM(parede, altura, parede * 2, cor), lado * (largura - parede) / 2, altura / 2, (profundidade - parede) / 2));
	g.add(pos(blocoM(largura, .6, parede * 2, COR.branco), 0, altura - .3, (profundidade - parede) / 2));
	for (const lado of [-1, 1]) {
		const agua = chapaM(largura * .56, .22, profundidade + 1.2, COR.cinzaEscuro);
		agua.position.set(lado * largura * .26, altura + .9, 0);
		agua.rotation.z = lado * -.42;
		g.add(agua);
	}
	g.add(pos(blocoM(.5, .3, profundidade + 1.3, COR.vermelho), 0, altura + 1.55, 0));
	return g;
}
function silo(raio, altura) {
	const g = new Group();
	g.add(pos(cilindro(raio, altura, COR.cinza, {
		metalico: true,
		segmentos: 24
	}), 0, altura / 2, 0));
	for (let i = 1; i < Math.floor(altura / 1.4); i++) {
		const anel = new Mesh(new TorusGeometry(raio + .03, .045, 6, 24), material(COR.cinzaEscuro, { metalico: true }));
		anel.rotation.x = Math.PI / 2;
		anel.position.y = i * 1.4;
		g.add(anel);
	}
	const cone = new Mesh(new ConeGeometry(raio + .2, raio * .85, 24), material(COR.cinzaEscuro, { metalico: true }));
	cone.position.y = altura + raio * .42;
	g.add(cone);
	for (let i = 0; i < Math.floor(altura / .5); i++) g.add(pos(chapaM(.3, .05, .05, COR.cinzaEscuro), 0, .4 + i * .5, raio + .12));
	return g;
}
function casa() {
	const g = new Group();
	g.add(pos(blocoM(9, 3.2, 7, COR.branco), 0, 1.6, 0));
	for (const lado of [-1, 1]) {
		const agua = chapaM(5.4, .25, 7.6, COR.vermelhoEscuro);
		agua.position.set(lado * 2.4, 4.3, 0);
		agua.rotation.z = lado * -.5;
		g.add(agua);
	}
	g.add(pos(blocoM(.7, 1.6, .7, COR.marrom), -2.6, 5, 0));
	g.add(pos(chapaM(1.1, 2.1, .12, COR.marrom), 0, 1.05, 3.52));
	for (const x of [-2.8, 2.8]) g.add(pos(chapaM(1.4, 1.2, .12, COR.transparente, { opacidade: .4 }), x, 2.1, 3.52));
	g.add(pos(chapaM(9.4, .16, 2.2, COR.marrom), 0, .12, 4.6));
	for (const x of [
		-4,
		0,
		4
	]) g.add(pos(chapaM(.24, 2.6, .24, COR.branco), x, 1.3, 5.5));
	g.add(pos(chapaM(9.4, .22, 2.6, COR.vermelhoEscuro), 0, 2.7, 5));
	return g;
}
/** Caixa d'água sobre torre — a silhueta que se enxerga de longe. */
function torreCaixaDagua() {
	const g = new Group();
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(pos(chapaM(.22, 8, .22, COR.cinzaEscuro), sx * 1.1, 4, sz * 1.1));
	for (const y of [2.6, 5.2]) {
		g.add(pos(chapaM(2.4, .12, .12, COR.cinzaEscuro), 0, y, 1.1));
		g.add(pos(chapaM(2.4, .12, .12, COR.cinzaEscuro), 0, y, -1.1));
		g.add(pos(chapaM(.12, .12, 2.4, COR.cinzaEscuro), 1.1, y, 0));
		g.add(pos(chapaM(.12, .12, 2.4, COR.cinzaEscuro), -1.1, y, 0));
	}
	g.add(pos(cilindro(1.9, 2.4, COR.azulClaro, { segmentos: 20 }), 0, 9.2, 0));
	const tampa = new Mesh(new ConeGeometry(2.05, .9, 20), material(COR.azul, {}));
	tampa.position.y = 10.8;
	g.add(tampa);
	return g;
}
/**
* Lavoura e mata em malhas instanciadas.
*
* São dezenas de milhares de objetos em duas chamadas de desenho. Sem
* instanciar, cada moita seria uma chamada e a cena não passaria de 15 quadros
* por segundo — o mesmo motivo pelo qual todo jogo instancia folhagem.
*/
function vegetacao() {
	const g = new Group();
	const rnd = sorteio(20260820);
	const caule = new CylinderGeometry(.045, .06, .7, 5);
	caule.translate(0, .35, 0);
	const partesPlanta = [caule];
	for (let i = 0; i < 4; i++) {
		const a = i / 4 * Math.PI * 2;
		const folha = new BoxGeometry(.34, .03, .1);
		folha.translate(.19, 0, 0);
		folha.rotateZ(.35);
		folha.rotateY(a);
		folha.translate(0, .45 + i * .06, 0);
		partesPlanta.push(folha);
	}
	const geoPlanta = mergeGeometries(partesPlanta, false);
	partesPlanta.forEach((f) => f.dispose());
	const partesArvore = [];
	const tronco = new CylinderGeometry(.32, .44, 3.4, 8);
	tronco.translate(0, 1.7, 0);
	partesArvore.push(tronco);
	for (let i = 0; i < 3; i++) {
		const copa = new ConeGeometry(2.6 - i * .62, 2.4, 9);
		copa.translate(0, 3.6 + i * 1.5, 0);
		partesArvore.push(copa);
	}
	const geoArvore = mergeGeometries(partesArvore, false);
	partesArvore.forEach((p) => p.dispose());
	const matrizesPlanta = [];
	const matrizesArvore = [];
	const m = new Matrix4();
	const q = new Quaternion();
	const e = new Vector3();
	const p = new Vector3();
	const cimaY = new Vector3(0, 1, 0);
	for (let i = 0; i < 42e3; i++) {
		const x = (rnd() - .5) * 800 * .96;
		const z = (rnd() - .5) * 800 * .96;
		const y = alturaEm(x, z);
		if (y <= -3.7) continue;
		if (distanciaEstrada(x, z) < ESTRADA.largura) continue;
		if (Math.hypot(x - SEDE.x, z - SEDE.z) < SEDE.raio + 6) continue;
		const molhado = encharcamentoEm(x, z);
		if (distanciaAguaM(x, z) < 70 && rnd() > .9) {
			p.set(x, y, z);
			e.setScalar(.7 + rnd() * .9);
			q.setFromAxisAngle(cimaY, rnd() * Math.PI * 2);
			matrizesArvore.push(m.compose(p, q, e).clone());
			continue;
		}
		if (molhado > .5 && rnd() > .3) continue;
		if (Math.hypot(x - PEDREGULHO.x, z - PEDREGULHO.z) < PEDREGULHO.raio && rnd() > .35) continue;
		p.set(x, y - .05, z);
		e.set(.85 + rnd() * .4, .8 + rnd() * .8, .85 + rnd() * .4);
		q.setFromAxisAngle(cimaY, rnd() * Math.PI);
		matrizesPlanta.push(m.compose(p, q, e).clone());
	}
	const plantas = new InstancedMesh(geoPlanta, material(COR.verdeClaro, {}), matrizesPlanta.length);
	matrizesPlanta.forEach((mat, i) => plantas.setMatrixAt(i, mat));
	plantas.instanceMatrix.needsUpdate = true;
	plantas.castShadow = false;
	plantas.receiveShadow = true;
	g.add(plantas);
	const arvores = new InstancedMesh(geoArvore, material(COR.verdeEscuro, {}), matrizesArvore.length);
	matrizesArvore.forEach((mat, i) => arvores.setMatrixAt(i, mat));
	arvores.instanceMatrix.needsUpdate = true;
	arvores.castShadow = true;
	arvores.receiveShadow = true;
	g.add(arvores);
	return g;
}
/** Fardos de feno espalhados no talhão — referência de escala e de colheita. */
function fardos() {
	const g = new Group();
	const rnd = sorteio(777);
	const geo = new CylinderGeometry(.85, .85, 1.3, 16);
	geo.rotateZ(Math.PI / 2);
	const malha = new InstancedMesh(geo, material(COR.bege, {}), 90);
	let n = 0;
	for (let i = 0; i < 500 && n < 90; i++) {
		const x = (rnd() - .5) * 620;
		const z = (rnd() - .5) * 620;
		const y = alturaEm(x, z);
		if (y <= -2.2) continue;
		if (encharcamentoEm(x, z) > .25) continue;
		if (Math.hypot(x - SEDE.x, z - SEDE.z) < SEDE.raio + 10) continue;
		malha.setMatrixAt(n++, new Matrix4().compose(new Vector3(x, y + .85, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rnd() * Math.PI), new Vector3(1, 1, 1)));
	}
	malha.count = n;
	malha.instanceMatrix.needsUpdate = true;
	malha.castShadow = true;
	malha.receiveShadow = true;
	g.add(malha);
	return g;
}
/** Cerca de mourões ao longo da estrada — dá direção e senso de propriedade. */
function cercas() {
	const g = new Group();
	const mouroes = [];
	const arames = [];
	const passos = 150;
	const ang = Math.atan2(ESTRADA.x2 - ESTRADA.x1, ESTRADA.z2 - ESTRADA.z1);
	for (let i = 0; i <= passos; i++) {
		const t = i / passos;
		const cx = ESTRADA.x1 + (ESTRADA.x2 - ESTRADA.x1) * t;
		const cz = ESTRADA.z1 + (ESTRADA.z2 - ESTRADA.z1) * t;
		for (const lado of [-1, 1]) {
			const x = cx + Math.cos(ang) * lado * (ESTRADA.largura * .85);
			const z = cz - Math.sin(ang) * lado * (ESTRADA.largura * .85);
			const y = alturaEm(x, z);
			if (y <= -3.2) continue;
			mouroes.push(new Matrix4().compose(new Vector3(x, y + .8, z), new Quaternion(), new Vector3(1, 1, 1)));
			if (i < passos) {
				const p2 = (i + 1) / passos;
				const px = ESTRADA.x1 + (ESTRADA.x2 - ESTRADA.x1) * p2 + Math.cos(ang) * lado * (ESTRADA.largura * .85);
				const pz = ESTRADA.z1 + (ESTRADA.z2 - ESTRADA.z1) * p2 - Math.sin(ang) * lado * (ESTRADA.largura * .85);
				const meioY = (y + alturaEm(px, pz)) / 2;
				const comp = Math.hypot(px - x, pz - z);
				for (const h of [.55, 1.15]) arames.push(new Matrix4().compose(new Vector3((x + px) / 2, meioY + h, (z + pz) / 2), new Quaternion().setFromEuler(new Euler(0, Math.atan2(px - x, pz - z), 0)), new Vector3(1, 1, comp)));
			}
		}
	}
	const malhaMourao = new InstancedMesh(new BoxGeometry(.14, 1.6, .14), material(COR.marrom, {}), mouroes.length);
	mouroes.forEach((m, i) => malhaMourao.setMatrixAt(i, m));
	malhaMourao.instanceMatrix.needsUpdate = true;
	malhaMourao.castShadow = true;
	g.add(malhaMourao);
	const malhaArame = new InstancedMesh(new BoxGeometry(.035, .035, 1), material(COR.cinzaEscuro, {}), arames.length);
	arames.forEach((m, i) => malhaArame.setMatrixAt(i, m));
	malhaArame.instanceMatrix.needsUpdate = true;
	g.add(malhaArame);
	return g;
}
function construirFazenda(world) {
	const grupo = new Group();
	const corpos = [];
	grupo.add(malhaTerreno());
	const chao = corpoTerreno();
	world.physicsWorld.addBody(chao);
	corpos.push(chao);
	const sede = new Group();
	const ySede = alturaEm(SEDE.x, SEDE.z);
	sede.position.set(SEDE.x, ySede, SEDE.z);
	const barracao = galpao(22, 6.4, 14, COR.vermelho);
	barracao.position.set(-16, 0, -8);
	barracao.rotation.y = Math.PI;
	sede.add(barracao);
	const oficina = galpao(14, 5.2, 10, COR.azul);
	oficina.position.set(16, 0, -14);
	oficina.rotation.y = -Math.PI / 2;
	sede.add(oficina);
	const moradia = casa();
	moradia.position.set(20, 0, 12);
	moradia.rotation.y = -.5;
	sede.add(moradia);
	for (const [x, z, r, h] of [
		[
			-2,
			-20,
			3.2,
			11
		],
		[
			5,
			-21,
			3.2,
			11
		],
		[
			12,
			-19,
			2.4,
			8
		]
	]) {
		const s = silo(r, h);
		s.position.set(x, 0, z);
		sede.add(s);
	}
	const torre = torreCaixaDagua();
	torre.position.set(-24, 0, 14);
	sede.add(torre);
	const patio = new Mesh(new CircleGeometry(30, 40), material(COR.areia, {}));
	patio.rotation.x = -Math.PI / 2;
	patio.position.y = .06;
	patio.receiveShadow = true;
	sede.add(patio);
	const rnd = sorteio(4242);
	for (let i = 0; i < 14; i++) {
		const caixote = blocoM(.9, .7, .9, i % 3 === 0 ? COR.laranja : COR.marrom);
		caixote.position.set(-8 + rnd() * 16, .35, 4 + rnd() * 8);
		caixote.rotation.y = rnd() * Math.PI;
		sede.add(caixote);
	}
	const grade = new Group();
	grade.add(pos(chapaM(3.2, .2, .2, COR.laranja), 0, .9, 0));
	for (let i = 0; i < 9; i++) {
		const disco = new Mesh(new CylinderGeometry(.32, .32, .05, 16), material(COR.cinza, { metalico: true }));
		disco.rotation.z = Math.PI / 2;
		disco.rotation.y = .3;
		disco.position.set(-1.5 + i * .38, .36, 0);
		grade.add(disco);
	}
	grade.position.set(-4, 0, -2);
	grade.rotation.y = .6;
	sede.add(grade);
	const carreta = new Group();
	carreta.add(pos(blocoM(2.2, 1, 4.2, COR.verde), 0, 1.35, 0));
	carreta.add(pos(chapaM(2.4, .2, 4.4, COR.cinzaEscuro), 0, .8, 0));
	carreta.add(pos(chapaM(.16, .16, 2.2, COR.cinzaEscuro), 0, .7, 3));
	for (const lado of [-1, 1]) {
		const r = roda(.62, .34, COR.preto, 14);
		r.position.set(lado * 1.15, .62, -.6);
		carreta.add(r);
	}
	carreta.position.set(10, 0, 2);
	carreta.rotation.y = -.9;
	sede.add(carreta);
	grupo.add(sede);
	const solidos = [
		[
			SEDE.x - 16,
			ySede + 3.2,
			SEDE.z - 8,
			22,
			6.4,
			14
		],
		[
			SEDE.x + 16,
			ySede + 2.6,
			SEDE.z - 14,
			10,
			5.2,
			14
		],
		[
			SEDE.x + 20,
			ySede + 1.8,
			SEDE.z + 12,
			9,
			3.6,
			7
		],
		[
			SEDE.x - 2,
			ySede + 5.5,
			SEDE.z - 20,
			6.4,
			11,
			6.4
		],
		[
			SEDE.x + 5,
			ySede + 5.5,
			SEDE.z - 21,
			6.4,
			11,
			6.4
		],
		[
			SEDE.x + 12,
			ySede + 4,
			SEDE.z - 19,
			4.8,
			8,
			4.8
		],
		[
			SEDE.x - 24,
			ySede + 9.2,
			SEDE.z + 14,
			4,
			3,
			4
		]
	];
	for (const [x, y, z, l, a, p] of solidos) {
		const corpo = new Body({ mass: 0 });
		corpo.addShape(new Box(new Vec3(l / 2, a / 2, p / 2)));
		corpo.position.set(x, y, z);
		world.physicsWorld.addBody(corpo);
		corpos.push(corpo);
	}
	grupo.add(vegetacao());
	grupo.add(fardos());
	grupo.add(cercas());
	const placa = new Group();
	for (const lado of [-1, 1]) placa.add(pos(chapaM(.22, 4.2, .22, COR.marrom), lado * 2.6, 2.1, 0));
	placa.add(pos(blocoM(6.2, .8, .24, COR.marrom), 0, 4.4, 0));
	placa.add(pos(chapaM(5.4, .5, .12, COR.amarelo), 0, 4.4, .16));
	placa.position.set(SEDE.x + 2, alturaEm(SEDE.x + 2, SEDE.z + 40), SEDE.z + 40);
	placa.rotation.y = -.3;
	grupo.add(placa);
	const agua = malhaAgua();
	grupo.add(agua);
	world.registerUpdatable(new Ocean(agua, world));
	const registrados = /* @__PURE__ */ new Set();
	grupo.traverse((filho) => {
		const malha = filho;
		if (!malha.isMesh) return;
		if (malha !== agua) {
			malha.castShadow = malha.castShadow || filho.parent === sede;
			malha.receiveShadow = true;
		}
		const mats = Array.isArray(malha.material) ? malha.material : [malha.material];
		for (const mat of mats) {
			if (!mat || registrados.has(mat) || mat === agua.material) continue;
			registrados.add(mat);
			world.sky.csm.setupMaterial(mat);
		}
	});
	sede.traverse((o) => {
		o.castShadow = true;
		o.receiveShadow = true;
	});
	world.graphicsWorld.add(grupo);
	return {
		grupo,
		corpos,
		descartar() {
			for (const corpo of corpos) world.physicsWorld.removeBody(corpo);
			world.graphicsWorld.remove(grupo);
			grupo.traverse((o) => {
				const malha = o;
				if (malha.isMesh) malha.geometry?.dispose();
			});
		}
	};
}
/**
* Montagem do simulador: junta o motor do Sketchbook, a fazenda e a máquina.
*
* É esta classe que a interface React conhece. Ela existe para que nenhum
* componente de tela precise falar com o three.js, com o cannon ou com o
* mundo do Sketchbook: a tela manda "troca para a colheitadeira", "põe 16h",
* "chove 60%" e lê o estado do veículo. Todo o resto — laço, física, câmera,
* carregamento do personagem, descarte — fica aqui.
*/
/** Onde fica o modelo do operador. Copiado do pacote original do Sketchbook. */
var CAMINHO_OPERADOR = "/simulador/boxman.glb";
/**
* Aplica o modo de câmera escolhido na tela.
*
* O `CameraOperator` do Sketchbook é uma órbita amortecida em torno de um
* alvo, e quem move o alvo é o personagem (ou o veículo que ele dirige). O que
* falta é a DISTÂNCIA: o carro do Sketchbook cabe em 3 m de raio, uma
* colheitadeira de 7 m não. Este atualizável só empurra o raio certo para cada
* modo, e gira a câmera devagar no modo cinemática.
*/
var ControleCamera = class {
	world;
	obterMaquina;
	updateOrder = 20;
	modo = "perseguicao";
	angulo = 0;
	constructor(world, obterMaquina) {
		this.world = world;
		this.obterMaquina = obterMaquina;
	}
	update(_passo, semEscala) {
		const maquina = this.obterMaquina();
		if (!maquina) return;
		const op = this.world.cameraOperator;
		if (this.modo === "cabine") {
			op.followMode = false;
			return;
		}
		const alvo = 7 + maquina.modelo.especificacao.alturaCgM * 3 + Math.min(8, Math.abs(maquina.speed) * .6);
		if (this.modo === "cinematica") {
			this.angulo += semEscala * 5;
			op.followMode = false;
			op.theta = this.angulo % 360;
			op.phi = 16 + Math.sin(this.angulo * .02) * 8;
			op.setRadius(alvo * 1.7);
			return;
		}
		op.followMode = false;
		op.setRadius(this.modo === "orbital" ? alvo * 1.35 : alvo);
	}
};
var Simulador = class {
	world;
	fazenda;
	maquina = null;
	personagem = null;
	chuva;
	controleCamera;
	opcoes;
	implementoLigado = false;
	hora = 14;
	relogioAmostra = 0;
	destruido = false;
	constructor(opcoes) {
		this.opcoes = opcoes;
		this.world = new World(opcoes.container);
		this.world.params.Pointer_Lock = true;
		this.fazenda = construirFazenda(this.world);
		this.chuva = new Chuva(this.world.camera);
		this.world.graphicsWorld.add(this.chuva.pontos);
		this.world.registerUpdatable(this.chuva);
		this.controleCamera = new ControleCamera(this.world, () => this.maquina);
		this.world.registerUpdatable(this.controleCamera);
		this.world.registerUpdatable({
			updateOrder: 30,
			update: (passo) => this.aposQuadro(passo)
		});
		this.definirHora(14);
		this.criarMaquina(opcoes.maquina);
		this.carregarOperador();
	}
	criarMaquina(id) {
		const modelo = montarMaquina(id);
		const maquina = new MaquinaAgricola(modelo);
		const marco = new Object3D();
		marco.position.set(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z), PARTIDA.z);
		this.world.graphicsWorld.add(marco);
		maquina.spawnPoint = marco;
		this.world.add(maquina);
		maquina.reposicionar(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z) + modelo.especificacao.alturaCgM + .5, PARTIDA.z, Math.PI);
		maquina.definirImplemento(this.implementoLigado);
		maquina.definirLuzes(this.hora < 6.6 || this.hora > 17.6);
		this.maquina = maquina;
		return maquina;
	}
	/**
	* Traz o operador e o senta na máquina.
	*
	* É o personagem do Sketchbook, com o mesmo esqueleto e as mesmas animações
	* do pacote original — inclusive o estado de dirigir. Sentar nele já no
	* início é o que faz a cena abrir dirigível; a tecla F desce da máquina e o
	* operador passa a andar a pé pelo campo.
	*/
	carregarOperador() {
		const carregador = new LoadingManager(this.world);
		carregador.onFinishedCallback = () => {
			this.world.setTimeScale(1);
			UIManager.reportReady();
		};
		carregador.loadGLTF(CAMINHO_OPERADOR, (modelo) => {
			if (this.destruido || !this.maquina) return;
			const operador = new Character(modelo);
			this.world.add(operador);
			operador.teleportToVehicle(this.maquina, this.maquina.seats[0]);
			operador.takeControl();
			this.personagem = operador;
		});
	}
	trocarMaquina(id) {
		if (!this.maquina || this.maquina.modelo.especificacao.id === id) return;
		const x = this.maquina.collision.position.x;
		const z = this.maquina.collision.position.z;
		const guinada = new Euler().setFromQuaternion(this.maquina.quaternion, "YXZ").y;
		const tinhaOperador = this.personagem?.controlledObject === this.maquina;
		this.world.remove(this.maquina);
		const nova = this.criarMaquina(id);
		nova.reposicionar(x, alturaEm(x, z) + nova.modelo.especificacao.alturaCgM + .5, z, guinada);
		if (tinhaOperador && this.personagem) {
			this.personagem.teleportToVehicle(nova, nova.seats[0]);
			this.personagem.takeControl();
		}
	}
	get especificacao() {
		return this.maquina?.modelo.especificacao ?? montarMaquina("trator").especificacao;
	}
	get estado() {
		return this.maquina?.estado ?? null;
	}
	voltarASede() {
		if (!this.maquina) return;
		const alturaCg = this.maquina.modelo.especificacao.alturaCgM;
		this.maquina.reposicionar(PARTIDA.x, alturaEm(PARTIDA.x, PARTIDA.z) + alturaCg + .5, PARTIDA.z, Math.PI);
	}
	definirCamera(modo) {
		this.controleCamera.modo = modo;
		this.maquina?.setFirstPersonView(modo === "cabine");
	}
	/**
	* Hora do dia (0..24) traduzida em elevação e azimute do sol.
	* Nasce às 6h, pino às 12h, põe às 18h.
	*/
	definirHora(hora) {
		this.hora = hora;
		const t = (hora - 6) / 12;
		this.world.sky.phi = Math.max(-6, Math.sin(Math.PI * t) * 68);
		this.world.sky.theta = 95 + t * 170;
		this.maquina?.definirLuzes(hora < 6.6 || hora > 17.6);
	}
	/** Exposicao da cena. 1 = a iluminacao original do Sketchbook. */
	definirBrilho(brilho) {
		this.world.sky.brilho = brilho;
	}
	definirChuva(chuva) {
		this.world.sky.rain = chuva;
		this.chuva.definirIntensidade(chuva);
	}
	definirImplemento(ligado) {
		this.implementoLigado = ligado;
		this.maquina?.definirImplemento(ligado);
	}
	pausar(pausado) {
		if (pausado) {
			this.maquina?.soltarComandos();
			this.world.pause();
		} else this.world.start();
	}
	/**
	* Aciona um comando como se a tecla tivesse sido pressionada — é o que faz
	* os botões da tela funcionarem em aparelho de toque, pelo mesmo caminho do
	* teclado, sem duplicar a lógica de nenhum comando.
	*/
	pressionar(codigo, pressionado) {
		this.world.inputManager.pressVirtual(codigo, pressionado);
	}
	destruir() {
		this.destruido = true;
		if (this.maquina) this.world.remove(this.maquina);
		if (this.personagem) this.world.remove(this.personagem);
		this.fazenda.descartar();
		this.chuva.descartar();
		this.world.dispose();
		UIManager.reset();
	}
	aposQuadro(passo) {
		if (!this.maquina) return;
		this.relogioAmostra += passo;
		if (this.relogioAmostra >= 1 / 12) {
			this.relogioAmostra = 0;
			this.opcoes.aoAmostrar(this.maquina.estado);
		}
	}
};
/** Botão de comando para toque, que entra pelo mesmo caminho do teclado. */
function BotaoComando({ rotulo, codigo, simulador, className = "" }) {
	const acionar = (pressionado) => simulador.current?.pressionar(codigo, pressionado);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		className: `select-none rounded-md border border-linha bg-painel/85 px-3 py-2 text-xs font-medium backdrop-blur active:bg-primary active:text-primary-foreground ${className}`,
		onPointerDown: (e) => {
			e.preventDefault();
			acionar(true);
		},
		onPointerUp: () => acionar(false),
		onPointerLeave: () => acionar(false),
		onPointerCancel: () => acionar(false),
		children: rotulo
	});
}
function TelaSimulador({ maquina, camera, hora, chuva, brilho, pausado, implemento, reiniciarEm, aoAmostrar, children }) {
	const moldura = (0, import_react.useRef)(null);
	const hospedeiro = (0, import_react.useRef)(null);
	const simulador = (0, import_react.useRef)(null);
	const [pronto, setPronto] = (0, import_react.useState)(false);
	const [progresso, setProgresso] = (0, import_react.useState)(0);
	const [erro, setErro] = (0, import_react.useState)(null);
	const [telaCheia, setTelaCheia] = (0, import_react.useState)(false);
	const amostrar = (0, import_react.useRef)(aoAmostrar);
	amostrar.current = aoAmostrar;
	(0, import_react.useEffect)(() => {
		const alvo = hospedeiro.current;
		if (!alvo) return;
		let vivo = true;
		let instancia = null;
		const cancelarUI = UIManager.assinar((estado) => {
			if (!vivo) return;
			setProgresso(estado.progresso);
		});
		const id = requestAnimationFrame(() => {
			if (!vivo) return;
			try {
				instancia = new Simulador({
					container: alvo,
					maquina,
					aoAmostrar: (e) => amostrar.current(e)
				});
				simulador.current = instancia;
				instancia.definirHora(hora);
				instancia.definirChuva(chuva);
				instancia.definirBrilho(brilho);
				instancia.definirCamera(camera);
				instancia.definirImplemento(implemento);
				setPronto(true);
			} catch (e) {
				console.error(e);
				setErro(e instanceof Error ? e.message : "Falha ao iniciar o simulador.");
			}
		});
		return () => {
			vivo = false;
			cancelarUI();
			cancelAnimationFrame(id);
			instancia?.destruir();
			simulador.current = null;
			setPronto(false);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.trocarMaquina(maquina);
	}, [maquina, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.definirCamera(camera);
	}, [camera, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.definirHora(hora);
	}, [hora, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.definirChuva(chuva);
	}, [chuva, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.definirBrilho(brilho);
	}, [brilho, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.definirImplemento(implemento);
	}, [implemento, pronto]);
	(0, import_react.useEffect)(() => {
		if (pronto) simulador.current?.pausar(pausado);
	}, [pausado, pronto]);
	(0, import_react.useEffect)(() => {
		if (reiniciarEm > 0) simulador.current?.voltarASede();
	}, [reiniciarEm]);
	(0, import_react.useEffect)(() => {
		const aoMudar = () => setTelaCheia(document.fullscreenElement === moldura.current);
		document.addEventListener("fullscreenchange", aoMudar);
		return () => document.removeEventListener("fullscreenchange", aoMudar);
	}, []);
	const alternarTelaCheia = () => {
		if (document.fullscreenElement) document.exitFullscreen();
		else moldura.current?.requestFullscreen();
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		ref: moldura,
		className: "relative size-full overflow-hidden bg-[oklch(0.21_0.016_250)]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: hospedeiro,
				className: "absolute inset-0"
			}),
			!pronto && !erro && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, {
					className: "size-5 animate-spin",
					"aria-hidden": true
				}), "Gerando o campo de alturas e montando a fazenda…"]
			}),
			pronto && progresso < 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "absolute inset-x-0 top-0 h-0.5 bg-superficie-alta",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "h-full bg-primary transition-[width]",
					style: { width: `${progresso * 100}%` }
				})
			}),
			erro && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-risco-critico",
				children: erro
			}),
			pronto && children,
			pronto && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "pointer-events-auto absolute bottom-20 left-3 grid grid-cols-3 gap-1.5 md:hidden",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BotaoComando, {
						rotulo: "▲",
						codigo: "KeyW",
						simulador
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BotaoComando, {
						rotulo: "◀",
						codigo: "KeyA",
						simulador
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BotaoComando, {
						rotulo: "▼",
						codigo: "KeyS",
						simulador
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BotaoComando, {
						rotulo: "▶",
						codigo: "KeyD",
						simulador
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BotaoComando, {
						rotulo: "freio",
						codigo: "Space",
						simulador,
						className: "col-span-3"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				onClick: alternarTelaCheia,
				className: "absolute bottom-3 right-3 z-10 flex items-center gap-1.5 rounded-md border border-linha bg-painel/85 px-2.5 py-1.5 text-[11px] backdrop-blur transition-colors hover:bg-painel",
				title: telaCheia ? "Sair da tela cheia (Esc)" : "Tela cheia",
				children: [telaCheia ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimize, {
					className: "size-3.5",
					"aria-hidden": true
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Expand, {
					className: "size-3.5",
					"aria-hidden": true
				}), telaCheia ? "Sair" : "Tela cheia"]
			})
		]
	});
}
//#endregion
export { TelaSimulador };
