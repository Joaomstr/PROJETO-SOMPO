import { A as Matrix4, E as Group, F as MeshStandardMaterial, I as Object3D, K as TorusGeometry, S as CylinderGeometry, W as Shape, b as Color, c as mergeGeometries, h as BoxGeometry, j as Mesh, s as RoundedBoxGeometry, w as ExtrudeGeometry } from "../_libs/three.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/maquinas-B9d5G7eX.js
var PASSO_M = 800 / 255;
/** Hash determinístico — mesmo campo em toda máquina, toda sessão. */
function hash2(x, z) {
	const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
	return s - Math.floor(s);
}
/** Quintic: derivada contínua, sem as facetas que o smoothstep cúbico deixa. */
function suavizar(t) {
	return t * t * t * (t * (t * 6 - 15) + 10);
}
function ruido(x, z) {
	const xi = Math.floor(x);
	const zi = Math.floor(z);
	const xf = suavizar(x - xi);
	const zf = suavizar(z - zi);
	const a = hash2(xi, zi);
	const b = hash2(xi + 1, zi);
	const c = hash2(xi, zi + 1);
	const d = hash2(xi + 1, zi + 1);
	return (a * (1 - xf) + b * xf) * (1 - zf) + (c * (1 - xf) + d * xf) * zf;
}
/** Ruído fractal (soma de oitavas) — relevo em várias escalas ao mesmo tempo. */
function fbm(x, z, oitavas = 5) {
	let soma = 0;
	let amp = 1;
	let freq = 1;
	let norm = 0;
	for (let i = 0; i < oitavas; i++) {
		soma += ruido(x * freq, z * freq) * amp;
		norm += amp;
		amp *= .5;
		freq *= 2.03;
	}
	return soma / norm;
}
/** Ruído em crista — espinhaços em vez de colinas arredondadas. */
function ruidoCrista(x, z, oitavas = 4) {
	let soma = 0;
	let amp = 1;
	let freq = 1;
	let norm = 0;
	for (let i = 0; i < oitavas; i++) {
		const n = 1 - Math.abs(ruido(x * freq, z * freq) * 2 - 1);
		soma += n * n * amp;
		norm += amp;
		amp *= .5;
		freq *= 2.03;
	}
	return soma / norm;
}
/** Lago: risco de atolamento e perda total se o trator entrar. */
var LAGO = {
	x: -210,
	z: 180,
	raio: 78
};
/** Córrego que corta o campo — a margem é a zona de risco. */
var CORREGO = {
	x1: 300,
	z1: -340,
	x2: 40,
	z2: 320,
	largura: 18
};
/** Encosta: onde o risco de tombamento acontece de verdade. */
var ENCOSTA = {
	x: 235,
	z: 170,
	raio: 205,
	altura: 46
};
/** Trecho pedregoso: vibração anômala no chassi. */
var PEDREGULHO = {
	x: -235,
	z: -215,
	raio: 105
};
/** Sede da fazenda: piso firme e plano, ponto de partida seguro. */
var SEDE = {
	x: 0,
	z: -300,
	raio: 48
};
/** Estrada de terra que liga a sede ao campo — piso firme, sem encharcamento. */
var ESTRADA = {
	x1: 0,
	z1: -300,
	x2: 120,
	z2: 250,
	largura: 11
};
function dist(ax, az, bx, bz) {
	return Math.hypot(ax - bx, az - bz);
}
/** Distância de um ponto ao eixo de um segmento (córrego, estrada). */
function distSegmento(x, z, x1, z1, x2, z2) {
	const dx = x2 - x1;
	const dz = z2 - z1;
	const comp2 = dx * dx + dz * dz;
	const t = comp2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / comp2));
	return Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
}
function distanciaCorrego(x, z) {
	return distSegmento(x, z, CORREGO.x1, CORREGO.z1, CORREGO.x2, CORREGO.z2);
}
function distanciaEstrada(x, z) {
	return distSegmento(x, z, ESTRADA.x1, ESTRADA.z1, ESTRADA.x2, ESTRADA.z2);
}
/** Distância até a lâmina de água mais próxima. Zero = dentro da água. */
function distanciaAguaM(x, z) {
	const dLago = dist(x, z, LAGO.x, LAGO.z) - LAGO.raio;
	const dCorrego = distanciaCorrego(x, z) - CORREGO.largura / 2;
	return Math.max(0, Math.min(dLago, dCorrego));
}
/** Nível da lâmina de água (m). Abaixo disto, a máquina está submergindo. */
var NIVEL_AGUA = -4.2;
function fatorEncosta(x, z) {
	const d = dist(x, z, ENCOSTA.x, ENCOSTA.z);
	if (d >= ENCOSTA.raio) return 0;
	return suavizar(1 - d / ENCOSTA.raio);
}
/**
* Altura bruta em metros. Só roda durante a geração do campo — o resto do
* sistema consulta `alturaEm`, que interpola a grade já pronta.
*/
function alturaBruta(x, z) {
	let y = 0;
	const fe = fatorEncosta(x, z);
	if (fe > 0) y += fe * ENCOSTA.altura * (.72 + ruidoCrista(x / 130, z / 130) * .5);
	y += (fbm(x / 260, z / 260, 4) - .5) * 13;
	y += (fbm(x / 85, z / 85, 3) - .5) * 3.6;
	y += (ruido(x / 22, z / 22) - .5) * .9;
	const dPedra = dist(x, z, PEDREGULHO.x, PEDREGULHO.z);
	if (dPedra < PEDREGULHO.raio) {
		const i = suavizar(1 - dPedra / PEDREGULHO.raio);
		y += (ruido(x * .9, z * .9) - .5) * 2.9 * i;
		y += (ruido(x * 2.7, z * 2.7) - .5) * 1.1 * i;
	}
	const dAgua = distanciaAguaM(x, z);
	if (dAgua < 46) {
		const t = 1 - dAgua / 46;
		y -= t * t * 11.5;
	}
	if (dAgua <= .01) y = Math.min(y, NIVEL_AGUA - 1.6);
	const dEstrada = distanciaEstrada(x, z);
	if (dEstrada < ESTRADA.largura) {
		const t = suavizar(1 - dEstrada / ESTRADA.largura);
		y = y * (1 - t * .82) + 1.1 * t;
	}
	const dSede = dist(x, z, SEDE.x, SEDE.z);
	if (dSede < SEDE.raio) {
		const t = suavizar(1 - dSede / SEDE.raio);
		y = y * (1 - t);
	}
	return y;
}
/** Grade de alturas, gerada uma vez no primeiro acesso. */
var grade = null;
function garantirGrade() {
	if (grade) return grade;
	const g = new Float32Array(256 * 256);
	for (let iz = 0; iz < 256; iz++) {
		const z = -400 + iz * PASSO_M;
		for (let ix = 0; ix < 256; ix++) {
			const x = -400 + ix * PASSO_M;
			g[iz * 256 + ix] = alturaBruta(x, z);
		}
	}
	grade = g;
	return g;
}
/**
* Altura do terreno em metros, por interpolação bilinear da grade.
* É a função que a física e o render compartilham.
*/
function alturaEm(x, z) {
	const g = garantirGrade();
	const fx = (x + 400) / PASSO_M;
	const fz = (z + 400) / PASSO_M;
	const ix = Math.floor(fx);
	const iz = Math.floor(fz);
	if (ix < 0 || iz < 0 || ix >= 255 || iz >= 255) {
		const cx = Math.max(0, Math.min(255, ix));
		return g[Math.max(0, Math.min(255, iz)) * 256 + cx];
	}
	const tx = fx - ix;
	const tz = fz - iz;
	const h00 = g[iz * 256 + ix];
	const h10 = g[iz * 256 + ix + 1];
	const h01 = g[(iz + 1) * 256 + ix];
	const h11 = g[(iz + 1) * 256 + ix + 1];
	return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}
/** Solo encharcado (0..1): reduz tração, aumenta esforço do motor e risco de atolar. */
function encharcamentoEm(x, z) {
	if (distanciaEstrada(x, z) < ESTRADA.largura * .8) return 0;
	const dAgua = distanciaAguaM(x, z);
	if (dAgua > 55) return 0;
	return suavizar(1 - dAgua / 55);
}
/**
* Coeficiente de atrito disponível no ponto.
*
* É o número que decide se o trator sobe a encosta ou patina até atolar. Terra
* firme segura bem; lama de várzea quase não segura; pedra segura muito e por
* isso transmite todo o solavanco ao chassi.
*/
function atritoEm(x, z) {
	if (distanciaEstrada(x, z) < ESTRADA.largura * .8) return 1.05;
	const molhado = encharcamentoEm(x, z);
	const dPedra = dist(x, z, PEDREGULHO.x, PEDREGULHO.z);
	const base = .92 + (dPedra < PEDREGULHO.raio ? suavizar(1 - dPedra / PEDREGULHO.raio) : 0) * .22;
	return Math.max(.16, base * (1 - molhado * .82));
}
/**
* Resistência ao rolamento: quanto o solo consome de tração mesmo sem a roda
* derrapar. Lama e areia solta cobram torque só para atravessar.
*/
function rolamentoEm(x, z) {
	if (distanciaEstrada(x, z) < ESTRADA.largura * .8) return .018;
	return .055 + encharcamentoEm(x, z) * .22;
}
function zonaEm(x, z) {
	if (alturaEm(x, z) <= -4.2 && distanciaAguaM(x, z) <= .5) return "agua";
	if (dist(x, z, SEDE.x, SEDE.z) < SEDE.raio) return "sede";
	if (distanciaEstrada(x, z) < ESTRADA.largura * .8) return "estrada";
	if (encharcamentoEm(x, z) > .45) return "varzea";
	if (dist(x, z, PEDREGULHO.x, PEDREGULHO.z) < PEDREGULHO.raio) return "pedregulho";
	if (fatorEncosta(x, z) > .25) return "declive";
	return "talhao";
}
var ROTULO_ZONA = {
	talhao: "Talhão",
	declive: "Encosta",
	varzea: "Várzea encharcada",
	pedregulho: "Trecho pedregoso",
	agua: "Dentro da água",
	sede: "Sede da fazenda",
	estrada: "Estrada de serviço"
};
/** Ponto de partida: sede da fazenda, piso firme e plano. */
var PARTIDA = {
	x: SEDE.x - 8,
	z: SEDE.z + 22
};
/**
* Contrato de estado do veículo do simulador.
*
* O QUE ESTE MÓDULO É — E O QUE DEIXOU DE SER
* Até a versão anterior este arquivo continha também o integrador de física:
* um modelo próprio de corpo rígido com quatro suspensões. A física agora é do
* motor portado do Sketchbook (three.js + cannon-es, veja
* `src/simulador/`), que usa um veículo de raycast — a mesma arquitetura, mas
* resolvida por um motor de física mantido e testado, com colisão de verdade
* contra o cenário em vez de só contra o mapa de alturas.
*
* O que ficou aqui é o CONTRATO: a forma do estado que a máquina publica a
* cada quadro e as leituras derivadas dele. Isso importa porque quem consome
* este estado — `sensores.ts`, e por trás dele o pacote REV J, o modelo de
* risco e o banco — não deve saber qual motor de física está por baixo. Trocar
* o motor não pode mudar o que o MPU6050 mede.
*
* Unidades: SI. Metros, segundos, newtons, radianos. A conversão para km/h e
* graus acontece só na borda (interface e telemetria).
* Eixos, como no three.js: X à direita, Y para cima, Z para frente.
*/
var G = 9.80665;
/** Faixa útil do diesel de referência: marcha lenta, torque máximo e corte. */
var MOTOR = {
	rpmMinimo: 850,
	rpmTorqueMax: 1500,
	rpmPotenciaMax: 2200,
	rpmCorte: 2600,
	/** Torque de pico no volante do motor (N·m). */
	torqueMaxNm: 310
};
/**
* Curva de torque do motor, normalizada (0..1) pela rotação.
*
* Um diesel agrícola tem curva cheia embaixo: quase todo o torque já está
* disponível em 1200 rpm e cai depois do pico. É isso que faz o trator segurar
* carga em rotação baixa em vez de morrer — e é a diferença entre parecer um
* trator e parecer um carro.
*/
function fracaoTorque(rpm, motor = MOTOR) {
	const piso = motor.rpmMinimo * .6;
	if (rpm < piso) return 0;
	if (rpm <= motor.rpmTorqueMax) {
		const t = (rpm - piso) / (motor.rpmTorqueMax - piso);
		return .62 + .38 * Math.min(1, Math.max(0, t));
	}
	if (rpm <= motor.rpmCorte) {
		const t = (rpm - motor.rpmTorqueMax) / (motor.rpmCorte - motor.rpmTorqueMax);
		return 1 - .42 * t * t;
	}
	return 0;
}
/** Estado zerado, para a interface ter algo para desenhar antes do 1º quadro. */
function criarEstadoVeiculo(x = 0, z = 0, guinada = 0) {
	return {
		x,
		y: 0,
		z,
		vx: 0,
		vy: 0,
		vz: 0,
		guinada,
		rolagem: 0,
		arfagem: 0,
		velGuinada: 0,
		velRolagem: 0,
		velArfagem: 0,
		rpm: MOTOR.rpmMinimo,
		marcha: 1,
		acelerador: 0,
		freio: 0,
		esterco: 0,
		travado: true,
		carga: 0,
		implemento: false,
		rodas: [],
		acelLocalX: 0,
		acelLocalY: G,
		acelLocalZ: 0,
		velocidadeFrenteMs: 0,
		patinagem: 0,
		submersoM: 0,
		tombado: false,
		horimetroH: 1284.5
	};
}
/** Velocidade em km/h, com sinal (negativo em ré). */
function velocidadeKmh(v) {
	return v.velocidadeFrenteMs * 3.6;
}
/** Inclinação total do chassi em graus — o que o firmware chama de tilt_deg. */
function inclinacaoGraus(v) {
	const cos = Math.cos(v.rolagem) * Math.cos(v.arfagem);
	return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}
/**
* Vibração em g, na convenção do firmware: |‖a‖ − 1 g| medido pelo IMU.
* É a mesma conta que o REV J faz a bordo, para o número da tela bater com o
* número que a placa enviaria.
*/
function vibracaoG(v) {
	const modulo = Math.hypot(v.acelLocalX, v.acelLocalY, v.acelLocalZ) / G;
	return Math.abs(modulo - 1);
}
/** Carga do motor (0..1). A máquina já a calcula com o torque real dela. */
function cargaMotor(v) {
	return Math.max(0, Math.min(1, v.carga));
}
/** Nome legível da marcha, para o HUD. */
function nomeMarcha(indice) {
	if (indice < 1) return "R";
	if (indice === 1) return "N";
	return String(indice - 1);
}
/**
* Peças de encaixe — o vocabulário visual do simulador.
*
* POR QUE PEÇAS DE PLÁSTICO E NÃO UM MODELO "REALISTA"
* Um trator modelado com pretensão fotorrealista, sem textura de verdade e sem
* artista, vira um borrão cinza que parece defeito. Um trator montado em peças
* de encaixe é lido na hora como estilizado de propósito: as cores chapadas
* ficam nítidas em qualquer tela, a silhueta é reconhecível a 200 m de
* distância e o brilho do plástico dá à cena um acabamento que geometria
* simples normalmente não tem. É a mesma decisão do exemplo LDraw do three.js.
*
* COMO FUNCIONA
* Toda peça é uma caixa com cantos arredondados (o chanfro é o que faz a luz
* "correr" na quina e a peça parecer moldada) com os pinos de encaixe fundidos
* na mesma geometria. Uma peça = um objeto de desenho, com pinos e tudo.
*
* As medidas são as reais do sistema de encaixe, convertidas para a escala do
* campo: passo de 8 mm entre pinos e altura de 9,6 mm por bloco viram
* `PASSO` e `ALTURA_BLOCO` em metros, de modo que um trator montado com uns 30
* pinos de comprimento dê os ~4,4 m de um trator de verdade.
*/
/** Distância entre centros de pinos, em metros de campo. */
var PASSO = .16;
/** Altura de uma placa. */
var ALTURA_PLACA = PASSO * 1.2 / 3;
var RAIO_PINO = PASSO * .3;
var ALTURA_PINO = PASSO * .22;
var CHANFRO = PASSO * .045;
/** Paleta do sistema de encaixe, nas cores que o catálogo agrícola usa. */
var COR = {
	vermelho: 11799050,
	vermelhoEscuro: 7474703,
	amarelo: 16108847,
	amareloOuro: 15246092,
	verde: 2324545,
	verdeClaro: 4955978,
	verdeEscuro: 1590834,
	azul: 21951,
	azulClaro: 7057871,
	laranja: 16681496,
	branco: 16053492,
	cinza: 10199453,
	cinzaEscuro: 7106152,
	preto: 1780276,
	marrom: 5781799,
	bege: 14269308,
	areia: 10528169,
	transparente: 12641535,
	cromado: 13686489
};
var cache = /* @__PURE__ */ new Map();
/**
* Material de plástico injetado.
*
* A rugosidade baixa é o detalhe que mais importa: é ela que faz a peça
* refletir o céu e parecer plástico brilhante em vez de massinha. Como o céu
* vira mapa de ambiente, esse reflexo é do céu daquela hora do dia.
*/
function material(cor, opcoes = {}) {
	const chave = `${cor}|${opcoes.opacidade ?? 1}|${opcoes.emissivo ?? 0}|${opcoes.metalico ?? false}`;
	const existente = cache.get(chave);
	if (existente) return existente;
	const mat = new MeshStandardMaterial({
		color: cor,
		roughness: opcoes.metalico ? .24 : .33,
		metalness: opcoes.metalico ? .85 : .02,
		envMapIntensity: opcoes.metalico ? 1.6 : .9
	});
	if (opcoes.opacidade !== void 0 && opcoes.opacidade < 1) {
		mat.transparent = true;
		mat.opacity = opcoes.opacidade;
		mat.roughness = .08;
	}
	if (opcoes.emissivo) {
		mat.emissive = new Color(cor);
		mat.emissiveIntensity = opcoes.emissivo;
	}
	cache.set(chave, mat);
	return mat;
}
/**
* Deixa a geometria no formato que a fusão aceita misturar.
*
* O `mergeGeometries` do three exige que TODAS as geometrias tenham o mesmo
* conjunto de atributos e o mesmo modo de indexação. Ele não avisa em tempo de
* compilação: quando diverge, simplesmente devolve `null`.
*
* E divergem: a `RoundedBoxGeometry` desfaz o índice na hora de arredondar as
* quinas (`this.index = null`), enquanto a `CylinderGeometry` dos pinos vem
* indexada. Sem normalizar, cada peça saía com geometria nula e a cena inteira
* morria no primeiro quadro com "Cannot read properties of null (reading
* 'morphAttributes')".
*
* A normalização é para o formato mais simples possível: sem índice e só com
* posição e normal. Coordenada de textura não serve para nada aqui — as peças
* são plástico de cor chapada.
*/
function paraFusao(g) {
	const plana = g.index ? g.toNonIndexed() : g;
	if (plana !== g) g.dispose();
	plana.deleteAttribute("uv");
	plana.deleteAttribute("uv1");
	return plana;
}
/**
* Funde uma lista de geometrias, com rede de proteção.
*
* Se a fusão falhar mesmo assim, é melhor desenhar só a primeira parte do que
* devolver `null` e derrubar o renderizador inteiro.
*/
function fundir(partes) {
	if (partes.length === 1) return partes[0];
	const junta = mergeGeometries(partes, false);
	if (!junta) {
		console.error("Peça: geometrias incompatíveis na fusão; desenhando só o corpo.");
		return partes[0];
	}
	partes.forEach((g) => g.dispose());
	return junta;
}
/**
* Uma peça retangular com os pinos já fundidos.
*
* Fundir os pinos na mesma geometria é o que mantém o custo baixo: um trator
* inteiro tem umas 300 saliências, e cada uma como objeto separado seria uma
* chamada de desenho a mais por quadro.
*/
function peca(opcoes) {
	const largura = opcoes.larguraPinos * PASSO;
	const profundidade = opcoes.profundidadePinos * PASSO;
	const altura = (opcoes.alturaPlacas ?? 3) * ALTURA_PLACA;
	const partes = [paraFusao(new RoundedBoxGeometry(largura, altura, profundidade, 2, Math.min(opcoes.arredondamento ?? CHANFRO, Math.min(largura, profundidade, altura) * .24)))];
	if (!opcoes.semPinos) {
		const nx = Math.max(0, Math.floor(opcoes.larguraPinos + 1e-6));
		const nz = Math.max(0, Math.floor(opcoes.profundidadePinos + 1e-6));
		const pino = new CylinderGeometry(RAIO_PINO, RAIO_PINO * .98, ALTURA_PINO, 12);
		for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
			const g = paraFusao(pino.clone());
			g.translate((ix - (nx - 1) / 2) * PASSO, altura / 2 + ALTURA_PINO / 2 - .001, (iz - (nz - 1) / 2) * PASSO);
			partes.push(g);
		}
		pino.dispose();
	}
	const malha = new Mesh(fundir(partes), material(opcoes.cor, opcoes));
	malha.castShadow = true;
	malha.receiveShadow = true;
	return malha;
}
/** Atalho: peça lisa, sem pinos — painéis, vidros, chapas. */
function chapa(larguraPinos, profundidadePinos, alturaPlacas, cor, opcoes = {}) {
	return peca({
		larguraPinos,
		profundidadePinos,
		alturaPlacas,
		cor,
		semPinos: true,
		...opcoes
	});
}
/**
* Peça medida em METROS em vez de pinos.
*
* Uma máquina agrícola de verdade não cai na grade de encaixe — o entre-eixos
* é 2,35 m, não 14 pinos e meio. Authorar em metros e deixar os pinos caírem
* onde couberem mantém as proporções reais e o visual de brinquedo.
*/
function blocoM(largura, altura, profundidade, cor, opcoes = {}) {
	return peca({
		larguraPinos: largura / PASSO,
		profundidadePinos: profundidade / PASSO,
		alturaPlacas: altura / ALTURA_PLACA,
		cor,
		...opcoes
	});
}
/** Peça lisa medida em metros. */
function chapaM(largura, altura, profundidade, cor, opcoes = {}) {
	return blocoM(largura, altura, profundidade, cor, {
		...opcoes,
		semPinos: true
	});
}
/** Telha inclinada — capô, teto de cabine, rampa de silo. */
function telha(larguraPinos, profundidadePinos, alturaPlacas, cor, opcoes = {}) {
	const l = larguraPinos * PASSO;
	const p = profundidadePinos * PASSO;
	const a = alturaPlacas * ALTURA_PLACA;
	const forma = new Shape();
	forma.moveTo(-p / 2, -a / 2);
	forma.lineTo(p / 2, -a / 2);
	forma.lineTo(p / 2, a / 2);
	forma.closePath();
	const geometria = new ExtrudeGeometry(forma, {
		depth: l,
		bevelEnabled: true,
		bevelSize: CHANFRO,
		bevelThickness: CHANFRO,
		bevelSegments: 1
	});
	geometria.rotateY(-Math.PI / 2);
	geometria.translate(l / 2, 0, 0);
	const malha = new Mesh(geometria, material(cor, opcoes));
	malha.castShadow = true;
	malha.receiveShadow = true;
	return malha;
}
/** Cilindro — tanque, silo, cano de escapamento, eixo. */
function cilindro(raio, altura, cor, opcoes = {}) {
	const malha = new Mesh(new CylinderGeometry(raio, raio, altura, opcoes.segmentos ?? 20), material(cor, opcoes));
	malha.castShadow = true;
	malha.receiveShadow = true;
	return malha;
}
/**
* Roda completa: pneu com garras, aro e cubo.
*
* O eixo de giro é o X, que é o eixo que o veículo de raycast usa. As garras
* do pneu não são detalhe gratuito: são elas que deixam a patinagem VISÍVEL —
* a roda gira e o desenho da banda passa correndo enquanto a máquina não sai
* do lugar.
*/
function roda(raio, largura, corAro = COR.amarelo, garras = 16) {
	const grupo = new Group();
	const pneu = new Mesh(new CylinderGeometry(raio, raio, largura, 28), material(COR.preto, {}));
	pneu.rotation.z = Math.PI / 2;
	pneu.castShadow = true;
	pneu.receiveShadow = true;
	grupo.add(pneu);
	const partes = [];
	for (let i = 0; i < garras; i++) {
		const a = i / garras * Math.PI * 2;
		for (const lado of [-1, 1]) {
			const g = new BoxGeometry(largura * .44, raio * .13, raio * .34);
			const m = new Matrix4().makeRotationX(a).multiply(new Matrix4().makeTranslation(lado * largura * .25, raio * .97, 0)).multiply(new Matrix4().makeRotationX(lado * .5));
			g.applyMatrix4(m);
			partes.push(paraFusao(g));
		}
	}
	const garrasMalha = new Mesh(fundir(partes), material(COR.preto, {}));
	garrasMalha.castShadow = true;
	grupo.add(garrasMalha);
	const aro = new Mesh(new CylinderGeometry(raio * .6, raio * .6, largura * 1.04, 22), material(corAro, {}));
	aro.rotation.z = Math.PI / 2;
	aro.castShadow = true;
	grupo.add(aro);
	for (let i = 0; i < 6; i++) {
		const a = i / 6 * Math.PI * 2;
		const furo = new Mesh(new CylinderGeometry(raio * .12, raio * .12, largura * 1.1, 10), material(COR.cinzaEscuro, {}));
		furo.rotation.z = Math.PI / 2;
		furo.position.set(0, Math.cos(a) * raio * .36, Math.sin(a) * raio * .36);
		grupo.add(furo);
	}
	const cubo = new Mesh(new CylinderGeometry(raio * .17, raio * .17, largura * 1.2, 12), material(COR.cinza, { metalico: true }));
	cubo.rotation.z = Math.PI / 2;
	grupo.add(cubo);
	return grupo;
}
/**
* O boneco no banco.
*
* Não é enfeite: uma figura humana na cabine é a referência de escala que faz
* o observador entender de imediato o tamanho da máquina — e, quando ela
* inclina 30°, quem está ali dentro.
*/
function operador(corCamisa = COR.azul, corCalca = COR.verdeEscuro) {
	const g = new Group();
	const e = PASSO * 1.15;
	const pernas = chapa(2, 1.4, 3.2, corCalca);
	pernas.position.y = e * .55;
	g.add(pernas);
	const torso = chapa(2, 1.3, 3.4, corCamisa);
	torso.position.y = e * 1.55;
	g.add(torso);
	for (const lado of [-1, 1]) {
		const braco = chapa(.6, .8, 2.6, corCamisa);
		braco.position.set(lado * PASSO * 1.15, e * 1.55, PASSO * .15);
		braco.rotation.x = -.7;
		g.add(braco);
		const mao = cilindro(PASSO * .19, PASSO * .3, COR.amarelo);
		mao.rotation.x = Math.PI / 2;
		mao.position.set(lado * PASSO * 1.05, e * 1.45, PASSO * .8);
		g.add(mao);
	}
	const cabeca = cilindro(PASSO * .38, PASSO * .62, COR.amarelo, { segmentos: 16 });
	cabeca.position.y = e * 2.3;
	g.add(cabeca);
	const chapeu = cilindro(PASSO * .42, PASSO * .22, COR.vermelho, { segmentos: 16 });
	chapeu.position.y = e * 2.62;
	g.add(chapeu);
	const aba = cilindro(PASSO * .44, PASSO * .06, COR.vermelho, { segmentos: 16 });
	aba.position.set(0, e * 2.5, PASSO * .28);
	aba.scale.z = 1.5;
	g.add(aba);
	g.traverse((o) => {
		o.castShadow = true;
	});
	return g;
}
/**
* Catálogo de máquinas agrícolas, montadas peça por peça.
*
* COMO ISTO CONVERSA COM O SKETCHBOOK
* O `Vehicle` do Sketchbook lê a máquina de um arquivo `.glb` exportado do
* Blender: ele percorre a cena e procura objetos marcados em `userData` —
* `wheel`, `seat`, `collision`, `camera`, `steering_wheel`. Nada nele exige que
* a cena tenha vindo de um arquivo.
*
* Então as máquinas daqui são montadas em código e entregues no MESMO formato
* (`{ scene }`), com as mesmas marcações. O motor não sabe a diferença — e o
* repositório não carrega um único megabyte de modelo binário, a troca de
* máquina é instantânea e o desenho é versionado como código, não como blob.
*
* CONVENÇÃO DE COORDENADAS
* As máquinas são desenhadas com Y = 0 no chão e +Z para a frente (a mesma
* frente que o veículo de raycast usa, `indexForwardAxis: 2`). No fim da
* montagem tudo desce `alturaCgM`, porque o cannon põe o centro de massa na
* ORIGEM do corpo: é essa altura que decide em que inclinação a máquina tomba.
*
* As especificações não são inventadas. Massa, entre-eixos, potência e raio de
* roda vêm das faixas reais de cada classe, porque são elas que decidem em que
* inclinação a máquina tomba e com quanta lama ela atola.
*/
/** Marca uma roda. O Sketchbook lê `steering` e `drive` do `userData`. */
function marcarRoda(objeto, direcional, motriz) {
	objeto.userData = {
		data: "wheel",
		steering: direcional ? "true" : "false",
		drive: motriz ? "awd" : "none"
	};
	return objeto;
}
/**
* Caixa de colisão.
*
* O Sketchbook usa `child.scale` como METADE das dimensões — é como o Blender
* exporta um "empty" de caixa. Mantido igual para não divergir do original.
*/
function caixaColisao(largura, altura, profundidade, x, y, z) {
	const marcador = new Object3D();
	marcador.scale.set(largura / 2, altura / 2, profundidade / 2);
	marcador.position.set(x, y, z);
	marcador.userData = {
		data: "collision",
		shape: "box"
	};
	return marcador;
}
/** Banco do operador, com o ponto por onde o personagem entra. */
function banco(x, y, z, nomeEntrada) {
	const assento = new Object3D();
	assento.position.set(x, y, z);
	assento.userData = {
		data: "seat",
		seat_type: "driver",
		entry_points: nomeEntrada
	};
	const entrada = new Object3D();
	entrada.name = nomeEntrada;
	entrada.position.set(x - 1.5, y - .6, z);
	return {
		assento,
		entrada
	};
}
/** Ponto de vista da câmera em primeira pessoa (tecla V no Sketchbook). */
function pontoCamera(x, y, z) {
	const o = new Object3D();
	o.position.set(x, y, z);
	o.userData = { data: "camera" };
	return o;
}
function pos(o, x, y, z) {
	o.position.set(x, y, z);
	return o;
}
function farol(raio = .1) {
	const m = new Mesh(new CylinderGeometry(raio, raio * .85, .07, 14), material(16773577, { emissivo: 0 }));
	m.rotation.x = Math.PI / 2;
	return m;
}
/** Giroflex do teto — o pisca laranja que toda máquina de campo tem. */
function giroflex() {
	const g = new Group();
	g.add(cilindro(.075, .05, COR.cinzaEscuro, { segmentos: 12 }));
	const domo = cilindro(.07, .12, COR.laranja, {
		segmentos: 12,
		opacidade: .75
	});
	domo.position.y = .085;
	g.add(domo);
	const refletor = chapaM(.11, .08, .03, COR.branco, { emissivo: 1.4 });
	refletor.position.y = .085;
	g.add(refletor);
	return {
		objeto: g,
		giratoria: {
			objeto: g,
			eixo: "y",
			rpm: 120,
			comImplemento: false
		}
	};
}
/**
* Cabine envidraçada.
*
* O vidro translúcido é o detalhe que separa "caixa colorida" de "máquina":
* é por ele que se enxerga o operador sentado lá dentro.
*/
function cabine(largura, altura, profundidade, corEstrutura) {
	const g = new Group();
	const esp = .07;
	const piso = chapaM(largura, .06, profundidade, COR.cinzaEscuro);
	piso.position.y = .03;
	g.add(piso);
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
		const coluna = chapaM(esp, altura, esp, corEstrutura);
		coluna.position.set(sx * (largura - esp) / 2, altura / 2, sz * (profundidade - esp) / 2);
		g.add(coluna);
	}
	const vidro = (l, a, p, x, y, z) => {
		const v = chapaM(l, a, p, COR.transparente, { opacidade: .32 });
		v.position.set(x, y, z);
		v.castShadow = false;
		g.add(v);
	};
	vidro(largura - esp, altura - .22, .03, 0, altura / 2 + .06, profundidade / 2 - .02);
	vidro(largura - esp, altura - .32, .03, 0, altura / 2 + .02, -profundidade / 2 + .02);
	vidro(.03, altura - .3, profundidade - esp, -largura / 2 + .02, altura / 2, 0);
	vidro(.03, altura - .3, profundidade - esp, largura / 2 - .02, altura / 2, 0);
	const teto = blocoM(largura + .1, .09, profundidade + .14, corEstrutura);
	teto.position.set(0, altura + .045, .03);
	g.add(teto);
	return g;
}
/** Banco, volante, painel e o boneco do operador. */
function interiorCabine(alturaPiso) {
	const g = new Group();
	const assento = chapaM(.42, .1, .42, COR.preto);
	assento.position.set(0, alturaPiso + .4, -.22);
	g.add(assento);
	const encosto = chapaM(.42, .5, .09, COR.preto);
	encosto.position.set(0, alturaPiso + .68, -.42);
	encosto.rotation.x = -.14;
	g.add(encosto);
	const coluna = cilindro(.028, .36, COR.cinzaEscuro, { segmentos: 10 });
	coluna.position.set(0, alturaPiso + .6, .33);
	coluna.rotation.x = .42;
	g.add(coluna);
	const volante = new Group();
	volante.add(new Mesh(new TorusGeometry(.16, .022, 8, 22), material(COR.preto, {})));
	volante.add(chapaM(.3, .02, .03, COR.cinzaEscuro));
	volante.position.set(0, alturaPiso + .78, .41);
	volante.rotation.x = Math.PI / 2 - .42;
	volante.userData = { data: "steering_wheel" };
	g.add(volante);
	const painel = chapaM(.34, .16, .05, COR.preto, { emissivo: .2 });
	painel.position.set(0, alturaPiso + .72, .5);
	painel.rotation.x = .35;
	g.add(painel);
	const boneco = operador();
	boneco.position.set(0, alturaPiso + .32, -.2);
	g.add(boneco);
	return {
		grupo: g,
		volante
	};
}
/**
* Fecha a montagem.
*
* Desce tudo `alturaCgM` para que a origem do modelo — que é onde o cannon
* coloca o centro de massa — fique na altura real do centro de gravidade.
*/
function finalizar(scene, especificacao, giratorias, farois) {
	for (const filho of scene.children) filho.position.y -= especificacao.alturaCgM;
	scene.updateMatrixWorld(true);
	return {
		scene,
		animations: [],
		especificacao,
		giratorias,
		farois
	};
}
function montarTrator() {
	const scene = new Group();
	const giratorias = [];
	const farois = [];
	const corpo = new Group();
	const VERDE = COR.verde;
	const AMARELO = COR.amarelo;
	corpo.add(pos(blocoM(1, .5, 3.5, VERDE), 0, .85, .1));
	corpo.add(pos(chapaM(1.24, .42, 1.5, COR.cinzaEscuro), 0, .78, -1.05));
	corpo.add(pos(blocoM(.98, .42, 1.55, VERDE), 0, 1.32, 1.18));
	const quedaCapo = telha(6, 3.4, 4.7, VERDE);
	quedaCapo.position.set(0, 1.36, 2.06);
	corpo.add(quedaCapo);
	corpo.add(pos(chapaM(.9, .34, .08, COR.cinzaEscuro), 0, 1.2, 2.33));
	corpo.add(pos(chapaM(1.02, .1, 1.5, AMARELO), 0, 1.54, 1.18));
	corpo.add(pos(blocoM(.86, .3, .26, COR.cinzaEscuro), 0, .82, 2.36));
	const cab = cabine(1.44, 1.42, 1.72, VERDE);
	cab.position.set(0, 1.16, -.58);
	corpo.add(cab);
	const interior = interiorCabine(1.16);
	interior.grupo.position.z = -.58;
	corpo.add(interior.grupo);
	for (const lado of [-1, 1]) {
		corpo.add(pos(blocoM(.6, .14, 1.5, VERDE), lado * .86, 1.6, -1.05));
		corpo.add(pos(chapaM(.1, .7, 1.5, VERDE), lado * 1.11, 1.28, -1.05));
		corpo.add(pos(chapaM(.36, .06, .3, COR.cinzaEscuro), lado * .82, .62, -.05));
	}
	const escape = cilindro(.058, 1.25, COR.cinzaEscuro, {
		metalico: true,
		segmentos: 14
	});
	escape.position.set(.4, 2.07, .72);
	corpo.add(escape);
	const chapeuEscape = cilindro(.078, .09, COR.cinzaEscuro, {
		metalico: true,
		segmentos: 14
	});
	chapeuEscape.position.set(.4, 2.72, .72);
	corpo.add(chapeuEscape);
	const filtroAr = cilindro(.09, .55, COR.cinza, {
		metalico: true,
		segmentos: 14
	});
	filtroAr.position.set(-.4, 1.8, .9);
	corpo.add(filtroAr);
	corpo.add(pos(chapaM(.9, .12, .5, COR.cinzaEscuro), 0, .62, -2));
	for (const lado of [-1, 1]) {
		const braco = chapaM(.09, .09, .8, COR.laranja);
		braco.position.set(lado * .36, .5, -2.2);
		braco.rotation.x = .22;
		corpo.add(braco);
	}
	const tomadaForca = cilindro(.07, .16, COR.cinza, {
		metalico: true,
		segmentos: 12
	});
	tomadaForca.rotation.x = Math.PI / 2;
	tomadaForca.position.set(0, .66, -2.16);
	corpo.add(tomadaForca);
	giratorias.push({
		objeto: tomadaForca,
		eixo: "y",
		rpm: 540,
		comImplemento: true
	});
	for (const [x, y, z] of [
		[
			-.34,
			1.24,
			2.36
		],
		[
			.34,
			1.24,
			2.36
		],
		[
			-.56,
			2.6,
			.24
		],
		[
			.56,
			2.6,
			.24
		]
	]) {
		const f = farol(z > 1 ? .1 : .085);
		f.position.set(x, y, z);
		corpo.add(f);
		farois.push(f);
	}
	const pisca = giroflex();
	pisca.objeto.position.set(.55, 2.66, -.4);
	corpo.add(pisca.objeto);
	giratorias.push(pisca.giratoria);
	scene.add(corpo);
	for (const lado of [-1, 1]) {
		const r = roda(.78, .52, AMARELO, 18);
		r.position.set(lado * .86, .78, -1.05);
		scene.add(marcarRoda(r, false, true));
	}
	for (const lado of [-1, 1]) {
		const r = roda(.52, .34, AMARELO, 14);
		r.position.set(lado * .78, .52, 1.32);
		scene.add(marcarRoda(r, true, true));
	}
	scene.add(caixaColisao(1.3, .8, 3.6, 0, .9, .2));
	scene.add(caixaColisao(1.5, 1.5, 1.8, 0, 1.85, -.58));
	const assento = banco(0, 1.5, -.8, "entrada_trator");
	scene.add(assento.assento, assento.entrada);
	scene.add(pontoCamera(0, 1.98, -.34));
	return finalizar(scene, {
		id: "trator",
		nome: "Trator 75 cv",
		categoria: "Trator agrícola 4×4",
		resumo: "Máquina de uso geral da frota. Centro de gravidade alto e bitola estreita: é a que tomba primeiro em encosta.",
		massaKg: 3400,
		potenciaCv: 75,
		motor: {
			rpmMinimo: 850,
			rpmTorqueMax: 1500,
			rpmPotenciaMax: 2200,
			rpmCorte: 2600,
			torqueMaxNm: 310
		},
		marchas: [
			-90,
			0,
			180,
			110,
			68,
			42,
			26,
			16
		],
		estercoMaxRad: .62,
		alturaCgM: 1.02,
		suspensao: {
			rigidez: 34,
			cursoRepouso: .26,
			cursoMax: .18,
			amortCompressao: 4.2,
			amortRelaxamento: 2.6,
			atritoBase: 2.6,
			influenciaRolagem: .85
		},
		implemento: "Tomada de força (540 rpm)",
		cargaImplemento: .34
	}, giratorias, farois);
}
function montarColheitadeira() {
	const scene = new Group();
	const giratorias = [];
	const farois = [];
	const corpo = new Group();
	const VERMELHO = COR.vermelho;
	const CINZA = COR.cinzaEscuro;
	corpo.add(pos(blocoM(2.5, 1.3, 5.2, VERMELHO), 0, 1.75, -.6));
	corpo.add(pos(chapaM(2.62, .5, 5.3, CINZA), 0, 1.05, -.6));
	corpo.add(pos(blocoM(2.3, .9, 2.6, VERMELHO), 0, 2.9, -.9));
	for (const lado of [-1, 1]) {
		const aba = chapaM(.12, .7, 2.5, COR.amarelo);
		aba.position.set(lado * 1.2, 3.6, -.9);
		aba.rotation.z = lado * .42;
		corpo.add(aba);
	}
	const tubo = cilindro(.19, 3.4, COR.amarelo, { segmentos: 16 });
	tubo.rotation.z = Math.PI / 2;
	tubo.rotation.y = .32;
	tubo.position.set(-1.85, 3.15, -.4);
	corpo.add(tubo);
	corpo.add(pos(cilindro(.24, .42, CINZA, { segmentos: 14 }), -3.35, 2.9, -.95));
	const cab = cabine(1.6, 1.5, 1.7, COR.branco);
	cab.position.set(.42, 2.4, 1.55);
	corpo.add(cab);
	const interior = interiorCabine(2.4);
	interior.grupo.position.set(.42, 0, 1.55);
	corpo.add(interior.grupo);
	for (let i = 0; i < 4; i++) corpo.add(pos(chapaM(.5, .05, .22, CINZA), 1.42, .7 + i * .42, 1.15 - i * .06));
	const plataforma = new Group();
	plataforma.add(pos(blocoM(5.2, .55, .9, VERMELHO), 0, 1, 0));
	plataforma.add(pos(chapaM(5.2, .3, .5, COR.cinza), 0, .72, .5));
	for (let i = 0; i < 26; i++) plataforma.add(pos(chapaM(.08, .06, .24, COR.cromado, { metalico: true }), -2.5 + i * .2, .66, .72));
	for (const lado of [-1, 1]) {
		const divisor = telha(3.1, 6.9, 7.8, VERMELHO);
		divisor.position.set(lado * 2.6, 1.05, .55);
		plataforma.add(divisor);
	}
	const molinete = new Group();
	for (let i = 0; i < 6; i++) {
		const a = i / 6 * Math.PI * 2;
		const barra = chapaM(5, .09, .09, COR.amarelo);
		barra.position.set(0, Math.cos(a) * .52, Math.sin(a) * .52);
		molinete.add(barra);
		for (let d = 0; d < 12; d++) {
			const dedo = chapaM(.04, .22, .04, COR.branco);
			dedo.position.set(-2.3 + d * .42, Math.cos(a) * .36, Math.sin(a) * .36);
			molinete.add(dedo);
		}
	}
	molinete.position.set(0, 1.55, .35);
	plataforma.add(molinete);
	giratorias.push({
		objeto: molinete,
		eixo: "x",
		rpm: 32,
		comImplemento: true
	});
	plataforma.position.set(0, 0, 3);
	corpo.add(plataforma);
	for (const [x, y, z] of [
		[
			-1,
			2.05,
			2.4
		],
		[
			1,
			2.05,
			2.4
		],
		[
			-.5,
			3.75,
			1.9
		],
		[
			1.3,
			3.75,
			1.9
		]
	]) {
		const f = farol(.11);
		f.position.set(x, y, z);
		corpo.add(f);
		farois.push(f);
	}
	const pisca = giroflex();
	pisca.objeto.position.set(-.6, 3.85, 1.5);
	corpo.add(pisca.objeto);
	giratorias.push(pisca.giratoria);
	scene.add(corpo);
	for (const lado of [-1, 1]) {
		const r = roda(.95, .72, COR.cinzaEscuro, 20);
		r.position.set(lado * 1.18, .95, 1.1);
		scene.add(marcarRoda(r, false, true));
	}
	for (const lado of [-1, 1]) {
		const r = roda(.58, .42, COR.cinzaEscuro, 14);
		r.position.set(lado * .92, .58, -2.5);
		scene.add(marcarRoda(r, true, false));
	}
	scene.add(caixaColisao(2.6, 1.4, 5.3, 0, 1.75, -.6));
	scene.add(caixaColisao(2.3, 1, 2.6, 0, 2.9, -.9));
	scene.add(caixaColisao(5.2, .7, 1, 0, 1, 3));
	const assento = banco(.42, 2.75, 1.35, "entrada_colheitadeira");
	scene.add(assento.assento, assento.entrada);
	scene.add(pontoCamera(.42, 3.2, 2.2));
	return finalizar(scene, {
		id: "colheitadeira",
		nome: "Colheitadeira 250 cv",
		categoria: "Colheitadeira automotriz",
		resumo: "Doze toneladas com o tanque cheio e a massa toda em cima. Não tomba fácil, mas quando afunda na várzea não sai sozinha.",
		massaKg: 12400,
		potenciaCv: 250,
		motor: {
			rpmMinimo: 800,
			rpmTorqueMax: 1450,
			rpmPotenciaMax: 2100,
			rpmCorte: 2400,
			torqueMaxNm: 1150
		},
		marchas: [
			-90,
			0,
			200,
			110,
			60,
			34,
			25
		],
		estercoMaxRad: .72,
		alturaCgM: 1.72,
		suspensao: {
			rigidez: 30,
			cursoRepouso: .2,
			cursoMax: .12,
			amortCompressao: 4.6,
			amortRelaxamento: 2.9,
			atritoBase: 2.9,
			influenciaRolagem: .72
		},
		implemento: "Plataforma de corte (5,2 m)",
		cargaImplemento: .46
	}, giratorias, farois);
}
function montarPulverizador() {
	const scene = new Group();
	const giratorias = [];
	const farois = [];
	const corpo = new Group();
	const BRANCO = COR.branco;
	const AZUL = COR.azul;
	corpo.add(pos(blocoM(1.5, .55, 4.6, BRANCO), 0, 2, 0));
	for (const lado of [-1, 1]) {
		corpo.add(pos(chapaM(.26, 1.3, .3, AZUL), lado * 1.15, 1.5, 1.5));
		corpo.add(pos(chapaM(.26, 1.3, .3, AZUL), lado * 1.15, 1.5, -1.7));
		corpo.add(pos(chapaM(.9, .24, .24, AZUL), lado * .7, 2, 1.5));
		corpo.add(pos(chapaM(.9, .24, .24, AZUL), lado * .7, 2, -1.7));
	}
	const tanque = cilindro(.72, 2.4, BRANCO, { segmentos: 22 });
	tanque.rotation.x = Math.PI / 2;
	tanque.position.set(0, 2.9, -.9);
	corpo.add(tanque);
	const cinta = cilindro(.75, .1, AZUL, { segmentos: 22 });
	cinta.rotation.x = Math.PI / 2;
	cinta.position.set(0, 2.9, -.2);
	corpo.add(cinta);
	const cab = cabine(1.4, 1.4, 1.5, BRANCO);
	cab.position.set(0, 2.3, 1.5);
	corpo.add(cab);
	const interior = interiorCabine(2.3);
	interior.grupo.position.z = 1.5;
	corpo.add(interior.grupo);
	for (const lado of [-1, 1]) {
		const barra = new Group();
		barra.add(pos(chapaM(5.6, .12, .12, COR.amarelo), lado * 3.8, 0, 0));
		barra.add(pos(chapaM(5.6, .06, .06, COR.amarelo), lado * 3.8, -.22, 0));
		for (let i = 0; i < 12; i++) {
			const x = lado * (1.2 + i * .46);
			barra.add(pos(chapaM(.05, .2, .05, COR.cinzaEscuro), x, -.14, 0));
			barra.add(pos(cilindro(.035, .09, AZUL, { segmentos: 8 }), x, -.27, 0));
			if (i % 3 === 0) {
				const diagonal = chapaM(.5, .04, .04, COR.amarelo);
				diagonal.position.set(x + lado * .23, -.11, 0);
				diagonal.rotation.z = lado * .44;
				barra.add(diagonal);
			}
		}
		barra.position.set(0, 1.85, -2.3);
		corpo.add(barra);
	}
	corpo.add(pos(chapaM(.5, .5, .3, COR.amarelo), 0, 1.85, -2.3));
	for (const [x, y, z] of [
		[
			-.55,
			2.15,
			2.3
		],
		[
			.55,
			2.15,
			2.3
		],
		[
			-.5,
			3.75,
			1.85
		],
		[
			.5,
			3.75,
			1.85
		]
	]) {
		const f = farol(.09);
		f.position.set(x, y, z);
		corpo.add(f);
		farois.push(f);
	}
	const pisca = giroflex();
	pisca.objeto.position.set(0, 3.82, 1.2);
	corpo.add(pisca.objeto);
	giratorias.push(pisca.giratoria);
	scene.add(corpo);
	for (const lado of [-1, 1]) {
		const frente = roda(.92, .3, BRANCO, 22);
		frente.position.set(lado * 1.42, .92, 1.5);
		scene.add(marcarRoda(frente, true, true));
		const tras = roda(.92, .3, BRANCO, 22);
		tras.position.set(lado * 1.42, .92, -1.7);
		scene.add(marcarRoda(tras, false, true));
	}
	scene.add(caixaColisao(1.7, .7, 4.7, 0, 2.05, 0));
	scene.add(caixaColisao(1.5, 1.5, 1.6, 0, 3, 1.5));
	scene.add(caixaColisao(1.5, 1.5, 2.5, 0, 2.9, -.9));
	const assento = banco(0, 2.65, 1.3, "entrada_pulverizador");
	scene.add(assento.assento, assento.entrada);
	scene.add(pontoCamera(0, 3.05, 1.95));
	return finalizar(scene, {
		id: "pulverizador",
		nome: "Pulverizador 160 cv",
		categoria: "Pulverizador autopropelido",
		resumo: "Vão livre de 1,8 m e barras de 12 m. O centro de gravidade mais alto da frota: é a máquina que tomba com menos inclinação.",
		massaKg: 8600,
		potenciaCv: 160,
		motor: {
			rpmMinimo: 820,
			rpmTorqueMax: 1500,
			rpmPotenciaMax: 2200,
			rpmCorte: 2500,
			torqueMaxNm: 720
		},
		marchas: [
			-80,
			0,
			180,
			105,
			60,
			34,
			17
		],
		estercoMaxRad: .68,
		alturaCgM: 1.95,
		suspensao: {
			rigidez: 28,
			cursoRepouso: .3,
			cursoMax: .22,
			amortCompressao: 3.8,
			amortRelaxamento: 2.4,
			atritoBase: 2.2,
			influenciaRolagem: .94
		},
		implemento: "Barras de pulverização (12 m)",
		cargaImplemento: .22
	}, giratorias, farois);
}
function montarCarregadeira() {
	const scene = new Group();
	const giratorias = [];
	const farois = [];
	const corpo = new Group();
	const AMARELO = COR.amareloOuro;
	corpo.add(pos(blocoM(1.7, .8, 2.2, AMARELO), 0, 1, -1.2));
	corpo.add(pos(blocoM(1.5, .7, 1.8, AMARELO), 0, 1, .9));
	corpo.add(pos(chapaM(1.8, .3, .6, COR.cinzaEscuro), 0, 1, -.2));
	corpo.add(pos(blocoM(1.6, .6, .4, COR.cinzaEscuro), 0, 1, -2.35));
	const cab = cabine(1.32, 1.32, 1.4, AMARELO);
	cab.position.set(0, 1.4, -1.1);
	corpo.add(cab);
	const interior = interiorCabine(1.4);
	interior.grupo.position.z = -1.1;
	corpo.add(interior.grupo);
	const lanca = new Group();
	for (const lado of [-1, 1]) {
		const braco = chapaM(.16, .3, 2.6, AMARELO);
		braco.position.set(lado * .62, .22, 1.1);
		braco.rotation.x = -.2;
		lanca.add(braco);
		const hidraulico = cilindro(.07, 1.2, COR.cromado, {
			metalico: true,
			segmentos: 12
		});
		hidraulico.position.set(lado * .62, -.24, .6);
		hidraulico.rotation.x = Math.PI / 2 - .5;
		lanca.add(hidraulico);
	}
	const cacamba = new Group();
	cacamba.add(pos(chapaM(1.9, .62, .1, COR.cinzaEscuro), 0, .3, -.42));
	cacamba.add(pos(chapaM(1.9, .1, .9, COR.cinzaEscuro), 0, .02, 0));
	for (const lado of [-1, 1]) cacamba.add(pos(chapaM(.08, .62, .9, COR.cinzaEscuro), lado * .91, .3, 0));
	for (let i = 0; i < 7; i++) cacamba.add(pos(chapaM(.11, .09, .24, COR.cromado, { metalico: true }), -.72 + i * .24, 0, .53));
	cacamba.position.set(0, .02, 2.5);
	lanca.add(cacamba);
	lanca.position.set(0, 1.5, 0);
	corpo.add(lanca);
	for (const [x, y, z] of [
		[
			-.6,
			1.3,
			1.78
		],
		[
			.6,
			1.3,
			1.78
		],
		[
			-.5,
			2.78,
			-.5
		],
		[
			.5,
			2.78,
			-.5
		]
	]) {
		const f = farol(.09);
		f.position.set(x, y, z);
		corpo.add(f);
		farois.push(f);
	}
	const pisca = giroflex();
	pisca.objeto.position.set(0, 2.84, -1.1);
	corpo.add(pisca.objeto);
	giratorias.push(pisca.giratoria);
	scene.add(corpo);
	for (const lado of [-1, 1]) {
		const frente = roda(.72, .5, AMARELO, 16);
		frente.position.set(lado * .9, .72, 1);
		scene.add(marcarRoda(frente, true, true));
		const tras = roda(.72, .5, AMARELO, 16);
		tras.position.set(lado * .9, .72, -1.5);
		scene.add(marcarRoda(tras, false, true));
	}
	scene.add(caixaColisao(1.8, .9, 5, 0, 1, -.3));
	scene.add(caixaColisao(1.4, 1.4, 1.5, 0, 2.05, -1.1));
	scene.add(caixaColisao(1.9, .7, .9, 0, 1.55, 2.5));
	const assento = banco(0, 1.75, -1.3, "entrada_carregadeira");
	scene.add(assento.assento, assento.entrada);
	scene.add(pontoCamera(0, 2.15, -.7));
	return finalizar(scene, {
		id: "carregadeira",
		nome: "Pá carregadeira 120 cv",
		categoria: "Carregadeira frontal 4×4",
		resumo: "Baixa, pesada e com tração nas quatro rodas. Atravessa o pedregulho e o barro — e é a que mais sacode o chassi.",
		massaKg: 7200,
		potenciaCv: 120,
		motor: {
			rpmMinimo: 800,
			rpmTorqueMax: 1400,
			rpmPotenciaMax: 2100,
			rpmCorte: 2450,
			torqueMaxNm: 560
		},
		marchas: [
			-70,
			0,
			160,
			90,
			45,
			24,
			14
		],
		estercoMaxRad: .75,
		alturaCgM: 1.1,
		suspensao: {
			rigidez: 36,
			cursoRepouso: .18,
			cursoMax: .1,
			amortCompressao: 5.2,
			amortRelaxamento: 3.2,
			atritoBase: 3.1,
			influenciaRolagem: .6
		},
		implemento: "Caçamba de 1,9 m³",
		cargaImplemento: .3
	}, giratorias, farois);
}
var CATALOGO_MAQUINAS = [
	{
		id: "trator",
		nome: "Trator 75 cv",
		montar: montarTrator
	},
	{
		id: "colheitadeira",
		nome: "Colheitadeira 250 cv",
		montar: montarColheitadeira
	},
	{
		id: "pulverizador",
		nome: "Pulverizador 160 cv",
		montar: montarPulverizador
	},
	{
		id: "carregadeira",
		nome: "Pá carregadeira 120 cv",
		montar: montarCarregadeira
	}
];
function montarMaquina(id) {
	return (CATALOGO_MAQUINAS.find((m) => m.id === id) ?? CATALOGO_MAQUINAS[0]).montar();
}
//#endregion
export { velocidadeKmh as A, fracaoTorque as C, nomeMarcha as D, montarMaquina as E, zonaEm as M, roda as O, encharcamentoEm as S, material as T, chapaM as _, ESTRADA as a, distanciaAguaM as b, PARTIDA as c, ROTULO_ZONA as d, SEDE as f, cargaMotor as g, blocoM as h, ENCOSTA as i, vibracaoG as j, rolamentoEm as k, PASSO_M as l, atritoEm as m, COR as n, LAGO as o, alturaEm as p, CORREGO as r, NIVEL_AGUA as s, CATALOGO_MAQUINAS as t, PEDREGULHO as u, cilindro as v, inclinacaoGraus as w, distanciaEstrada as x, criarEstadoVeiculo as y };
