/**
 * Ponte entre o motor portado do Sketchbook e o Rapier.
 *
 * POR QUE UMA PONTE, E NÃO O RAPIER CRU EM CADA ARQUIVO
 * O Sketchbook foi escrito contra um motor de física em JavaScript no qual um
 * corpo rígido é um OBJETO de campos mutáveis (`body.position.x = 5`), criado
 * solto e só depois entregue ao mundo. O Rapier é o oposto — o mundo é dono
 * de tudo, os corpos são identificadores opacos e ler a posição devolve uma
 * cópia nova a cada chamada. Espalhar essa diferença por dez mil linhas de
 * biblioteca de terceiros produziria dez mil oportunidades de erro sutil.
 *
 * Então a diferença mora aqui, num arquivo só. O que ele oferece é um corpo
 * rígido com estado ESPELHADO em JavaScript e um laço explícito:
 *
 *   1. `antesDoPasso` de cada corpo — as entidades leem e escrevem o espelho;
 *   2. o espelho é empurrado para o Rapier (só o que mudou);
 *   3. `updateVehicle(dt)` de cada veículo — precisa acontecer ANTES do passo;
 *   4. `world.step()`;
 *   5. o estado do Rapier é puxado de volta para o espelho;
 *   6. `depoisDoPasso` de cada corpo.
 *
 * Isso substitui os ganchos `preStep` / `postStep` por corpo do motor
 * original — que a versão seguinte já havia removido e que o `World` daqui
 * vinha chamando à mão percorrendo `physicsWorld.bodies`. Agora o registro é
 * explícito: quem quer o gancho o declara no próprio corpo.
 *
 * DUAS DECISÕES QUE PARECEM DETALHE E NÃO SÃO
 *
 * 1. CENTRO DE MASSA NA ORIGEM DO CORPO. O motor anterior não tinha centro de
 *    massa separado: a origem do corpo É o centro de massa, e é por isso que as
 *    máquinas do catálogo são desenhadas e depois descidas `alturaCgM` (veja
 *    `maquinas.ts`). O Rapier calcula o centro de massa a partir dos colisores,
 *    o que colocaria o CG do trator 37 cm acima do ponto que o catálogo
 *    escolheu — mudando em que inclinação ele tomba. Então a ponte fixa o
 *    centro de massa na origem e informa a inércia à mão.
 *
 * 2. INÉRCIA PELA CAIXA DA AABB. É literalmente o que o motor anterior fazia em
 *    `updateMassProperties`: ele ignora a forma real e usa uma caixa
 *    equivalente à AABB local do corpo. Reproduzir a mesma aproximação é o que
 *    preserva a calibração de suspensão e tombamento que a bancada já valida —
 *    trocar de motor de física não pode mudar em quantos graus a máquina cai.
 */

import type RAPIER from "@dimforge/rapier3d-compat";
import { rapier } from "@/simulador/fisica";

/* ------------------------------------------------------------------ */
/* Álgebra                                                             */
/* ------------------------------------------------------------------ */

/** Vetor de três componentes, mutável — a mesma forma que o Sketchbook espera. */
export class Vec3 {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}

  set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copy(v: { x: number; y: number; z: number }): this {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }

  clone(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  setZero(): this {
    return this.set(0, 0, 0);
  }

  vadd(v: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    return r.set(this.x + v.x, this.y + v.y, this.z + v.z);
  }

  vsub(v: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    return r.set(this.x - v.x, this.y - v.y, this.z - v.z);
  }

  scale(s: number, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    return r.set(this.x * s, this.y * s, this.z * s);
  }

  negate(alvo?: Vec3): Vec3 {
    return this.scale(-1, alvo);
  }

  dot(v: Vec3): number {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  cross(v: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    return r.set(
      this.y * v.z - this.z * v.y,
      this.z * v.x - this.x * v.z,
      this.x * v.y - this.y * v.x,
    );
  }

  length(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  lengthSquared(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  /** Normaliza no lugar e devolve o comprimento ANTERIOR, como no motor anterior. */
  normalize(): number {
    const n = this.length();
    if (n > 0) {
      this.x /= n;
      this.y /= n;
      this.z /= n;
    } else {
      this.setZero();
    }
    return n;
  }

  almostEquals(v: Vec3, tolerancia = 1e-6): boolean {
    return (
      Math.abs(this.x - v.x) < tolerancia &&
      Math.abs(this.y - v.y) < tolerancia &&
      Math.abs(this.z - v.z) < tolerancia
    );
  }
}

/** Quaternion unitário (x, y, z, w). */
export class Quaternion {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1,
  ) {}

  set(x: number, y: number, z: number, w: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }

  copy(q: { x: number; y: number; z: number; w: number }): this {
    return this.set(q.x, q.y, q.z, q.w);
  }

  clone(): Quaternion {
    return new Quaternion(this.x, this.y, this.z, this.w);
  }

  /** Ordem XYZ, a mesma do motor anterior. */
  setFromEuler(x: number, y: number, z: number): this {
    const c1 = Math.cos(x / 2);
    const c2 = Math.cos(y / 2);
    const c3 = Math.cos(z / 2);
    const s1 = Math.sin(x / 2);
    const s2 = Math.sin(y / 2);
    const s3 = Math.sin(z / 2);
    return this.set(
      s1 * c2 * c3 + c1 * s2 * s3,
      c1 * s2 * c3 - s1 * c2 * s3,
      c1 * c2 * s3 + s1 * s2 * c3,
      c1 * c2 * c3 - s1 * s2 * s3,
    );
  }

  setFromAxisAngle(eixo: Vec3, angulo: number): this {
    const s = Math.sin(angulo / 2);
    return this.set(eixo.x * s, eixo.y * s, eixo.z * s, Math.cos(angulo / 2));
  }

  mult(q: Quaternion, alvo?: Quaternion): Quaternion {
    const r = alvo ?? new Quaternion();
    const { x: ax, y: ay, z: az, w: aw } = this;
    const { x: bx, y: by, z: bz, w: bw } = q;
    return r.set(
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw,
      aw * bw - ax * bx - ay * by - az * bz,
    );
  }

  conjugate(alvo?: Quaternion): Quaternion {
    const r = alvo ?? new Quaternion();
    return r.set(-this.x, -this.y, -this.z, this.w);
  }

  /** Aplica a rotação a um vetor. */
  vmult(v: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    const { x, y, z } = v;
    const { x: qx, y: qy, z: qz, w: qw } = this;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    return r.set(
      ix * qw + iw * -qx + iy * -qz - iz * -qy,
      iy * qw + iw * -qy + iz * -qx - ix * -qz,
      iz * qw + iw * -qz + ix * -qy - iy * -qx,
    );
  }

  normalize(): this {
    const n = Math.hypot(this.x, this.y, this.z, this.w);
    if (n === 0) return this.set(0, 0, 0, 1);
    this.x /= n;
    this.y /= n;
    this.z /= n;
    this.w /= n;
    return this;
  }
}

/* ------------------------------------------------------------------ */
/* Formas                                                              */
/* ------------------------------------------------------------------ */

/**
 * Descrição de uma forma de colisão.
 *
 * Note que ela é uma DESCRIÇÃO, não um objeto do motor: o Rapier só cria o
 * colisor quando o corpo entra no mundo. Isso é o que permite ao Sketchbook
 * montar o veículo inteiro no construtor e só depois entregá-lo ao mundo.
 */
export abstract class Forma {
  /** Filtros no formato do motor anterior: bits de grupo e bits de máscara. */
  collisionFilterGroup = 1;
  collisionFilterMask = 0xffff;

  abstract descrever(R: typeof RAPIER): RAPIER.ColliderDesc;
  /** Volume aproximado — usado só para repartir massa entre formas. */
  abstract volume(): number;
  /** Meias extensões da AABB local da forma, no referencial dela. */
  abstract meiasExtensoes(): Vec3;
}

export class Caixa extends Forma {
  constructor(readonly halfExtents: Vec3) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    const e = this.halfExtents;
    return R.ColliderDesc.cuboid(e.x, e.y, e.z);
  }
  volume(): number {
    const e = this.halfExtents;
    return 8 * e.x * e.y * e.z;
  }
  meiasExtensoes(): Vec3 {
    return this.halfExtents.clone();
  }
}

export class Esfera extends Forma {
  constructor(readonly radius: number) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    return R.ColliderDesc.ball(this.radius);
  }
  volume(): number {
    return (4 / 3) * Math.PI * this.radius ** 3;
  }
  meiasExtensoes(): Vec3 {
    return new Vec3(this.radius, this.radius, this.radius);
  }
}

/** Cápsula alinhada ao eixo Y, com `meiaAltura` medida entre os centros. */
export class Capsula extends Forma {
  constructor(
    readonly radius: number,
    readonly meiaAltura: number,
  ) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    return R.ColliderDesc.capsule(this.meiaAltura, this.radius);
  }
  volume(): number {
    return (
      Math.PI * this.radius ** 2 * (2 * this.meiaAltura) + (4 / 3) * Math.PI * this.radius ** 3
    );
  }
  meiasExtensoes(): Vec3 {
    return new Vec3(this.radius, this.meiaAltura + this.radius, this.radius);
  }
}

/** Malha exata (triângulos). Só faz sentido em corpo estático. */
export class Malha extends Forma {
  constructor(
    readonly vertices: Float32Array,
    readonly indices: Uint32Array,
  ) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    return R.ColliderDesc.trimesh(this.vertices, this.indices);
  }
  volume(): number {
    return 0;
  }
  meiasExtensoes(): Vec3 {
    const e = new Vec3();
    for (let i = 0; i < this.vertices.length; i += 3) {
      e.x = Math.max(e.x, Math.abs(this.vertices[i]!));
      e.y = Math.max(e.y, Math.abs(this.vertices[i + 1]!));
      e.z = Math.max(e.z, Math.abs(this.vertices[i + 2]!));
    }
    return e;
  }
}

/** Casco convexo a partir de uma nuvem de pontos. */
export class Convexo extends Forma {
  constructor(readonly vertices: Float32Array) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    const d = R.ColliderDesc.convexHull(this.vertices);
    if (!d) throw new Error("Não foi possível montar o casco convexo.");
    return d;
  }
  volume(): number {
    const e = this.meiasExtensoes();
    return 8 * e.x * e.y * e.z;
  }
  meiasExtensoes(): Vec3 {
    const e = new Vec3();
    for (let i = 0; i < this.vertices.length; i += 3) {
      e.x = Math.max(e.x, Math.abs(this.vertices[i]!));
      e.y = Math.max(e.y, Math.abs(this.vertices[i + 1]!));
      e.z = Math.max(e.z, Math.abs(this.vertices[i + 2]!));
    }
    return e;
  }
}

/**
 * Campo de alturas quadrado, centrado na origem do corpo.
 *
 * A ORDEM DO ARRAY FOI MEDIDA, NÃO SUPOSTA. Três armadilhas de uma vez:
 *
 *  - `ColliderDesc.heightfield(nrows, ncols, ...)` recebe o número de
 *    SUBDIVISÕES, não de amostras. Com N amostras por lado passam-se N−1
 *    linhas e N−1 colunas, e o array tem N×N valores. Passar N faz o Rust
 *    abortar com "unreachable", sem mensagem útil.
 *  - o array é COLUNA-MAIOR: o índice é `coluna × N + linha`.
 *  - a COLUNA cresce com +x e a LINHA cresce com +z.
 *
 * Juntando: `alturas[ix * N + iz]` é a altura em (x(ix), z(iz)) — exatamente a
 * mesma indexação linha-maior por z que `terreno.ts` usa na grade dele, lida ao
 * contrário. E, ao contrário do motor anterior, a origem do colisor é o CENTRO
 * campo, não o canto: o corpo fica em (0, 0, 0), sem rotação.
 */
export class CampoDeAlturas extends Forma {
  constructor(
    /** Amostras por lado (N). O array tem N×N valores. */
    readonly amostras: number,
    /** Alturas em metros, indexadas por `ix * N + iz`. */
    readonly alturas: Float32Array,
    /** Lado do campo em metros. */
    readonly lado: number,
  ) {
    super();
  }
  descrever(R: typeof RAPIER): RAPIER.ColliderDesc {
    const n = this.amostras - 1;
    return R.ColliderDesc.heightfield(
      n,
      n,
      this.alturas,
      { x: this.lado, y: 1, z: this.lado },
      R.HeightFieldFlags.FIX_INTERNAL_EDGES,
    );
  }
  volume(): number {
    return 0;
  }
  meiasExtensoes(): Vec3 {
    return new Vec3(this.lado / 2, 1, this.lado / 2);
  }
}

/* ------------------------------------------------------------------ */
/* Corpo rígido                                                        */
/* ------------------------------------------------------------------ */

export interface OpcoesCorpo {
  mass?: number;
  position?: Vec3;
  quaternion?: Quaternion;
  shape?: Forma;
  /** Coeficiente de atrito do material do corpo. */
  atrito?: number;
}

const ZERO = new Vec3();

/**
 * Corpo rígido com estado espelhado em JavaScript.
 *
 * Enquanto não entra num mundo é só uma descrição. Ao entrar, a ponte cria o
 * corpo e os colisores do Rapier; ao sair, destrói os dois e o espelho
 * sobrevive — que é o que permite tirar a máquina do mundo e recolocá-la.
 */
export class Body {
  private static proximoId = 1;
  readonly id = Body.proximoId++;

  mass: number;
  atrito: number;

  readonly shapes: Forma[] = [];
  readonly shapeOffsets: Vec3[] = [];
  readonly shapeOrientations: Quaternion[] = [];

  readonly position = new Vec3();
  readonly quaternion = new Quaternion();
  readonly velocity = new Vec3();
  readonly angularVelocity = new Vec3();
  readonly force = new Vec3();
  readonly torque = new Vec3();

  /** Pose no início do passo — base da interpolação de desenho. */
  readonly previousPosition = new Vec3();
  readonly previousQuaternion = new Quaternion();
  readonly interpolatedPosition = new Vec3();
  readonly interpolatedQuaternion = new Quaternion();
  /** Pose de nascimento. O `Car` a usa para se desvirar quando capota parado. */
  readonly initQuaternion = new Quaternion();

  linearDamping = 0.01;
  angularDamping = 0.01;
  fixedRotation = false;
  allowSleep = true;
  collisionFilterGroup = 1;
  collisionFilterMask = 0xffff;

  /** Ganchos de passo — substituem `preStep`/`postStep` do motor anterior. */
  antesDoPasso?: (corpo: Body) => void;
  depoisDoPasso?: (corpo: Body) => void;

  /** Preenchido pelo mundo. */
  rb: RAPIER.RigidBody | null = null;
  mundo: MundoFisico | null = null;
  private colisores: RAPIER.Collider[] = [];

  /* Instantâneo do último valor lido do Rapier, para saber o que mudou. */
  private ePos = { x: 0, y: 0, z: 0 };
  private eQuat = { x: 0, y: 0, z: 0, w: 1 };
  private eVel = { x: 0, y: 0, z: 0 };
  private eAng = { x: 0, y: 0, z: 0 };
  private tinhaForca = false;

  constructor(opcoes: OpcoesCorpo = {}) {
    this.mass = opcoes.mass ?? 0;
    this.atrito = opcoes.atrito ?? 0.3;
    if (opcoes.position) this.position.copy(opcoes.position);
    if (opcoes.quaternion) this.quaternion.copy(opcoes.quaternion);
    this.initQuaternion.copy(this.quaternion);
    this.interpolatedPosition.copy(this.position);
    this.interpolatedQuaternion.copy(this.quaternion);
    this.previousPosition.copy(this.position);
    this.previousQuaternion.copy(this.quaternion);
    if (opcoes.shape) this.addShape(opcoes.shape);
  }

  addShape(forma: Forma, offset?: Vec3, orientacao?: Quaternion): this {
    this.shapes.push(forma);
    this.shapeOffsets.push(offset ? offset.clone() : new Vec3());
    this.shapeOrientations.push(orientacao ? orientacao.clone() : new Quaternion());
    return this;
  }

  /** Existe para o código do Sketchbook que a chamava; o Rapier cuida disso. */
  updateAABB(): void {}

  /**
   * Recalcula a inércia. Reproduz o motor anterior: caixa equivalente à AABB,
   * centro de massa na origem.
   */
  updateMassProperties(): void {
    if (this.rb) this.aplicarMassa(this.rb);
  }

  wakeUp(): void {
    this.rb?.wakeUp();
  }

  applyForce(forca: Vec3, pontoRelativo?: Vec3): void {
    this.force.x += forca.x;
    this.force.y += forca.y;
    this.force.z += forca.z;
    const r = pontoRelativo ?? ZERO;
    if (r.x !== 0 || r.y !== 0 || r.z !== 0) {
      this.torque.x += r.y * forca.z - r.z * forca.y;
      this.torque.y += r.z * forca.x - r.x * forca.z;
      this.torque.z += r.x * forca.y - r.y * forca.x;
    }
  }

  applyImpulse(impulso: Vec3, pontoRelativo?: Vec3): void {
    if (this.mass <= 0) return;
    const inv = 1 / this.mass;
    this.velocity.x += impulso.x * inv;
    this.velocity.y += impulso.y * inv;
    this.velocity.z += impulso.z * inv;
    const r = pontoRelativo ?? ZERO;
    if ((r.x !== 0 || r.y !== 0 || r.z !== 0) && this.rb) {
      this.rb.applyTorqueImpulse(
        {
          x: r.y * impulso.z - r.z * impulso.y,
          y: r.z * impulso.x - r.x * impulso.z,
          z: r.x * impulso.y - r.y * impulso.x,
        },
        true,
      );
    }
  }

  /** Aplica um impulso de torque direto — usado pela influência de rolagem. */
  applyTorqueImpulse(impulso: Vec3): void {
    this.rb?.applyTorqueImpulse({ x: impulso.x, y: impulso.y, z: impulso.z }, true);
  }

  vectorToLocalFrame(v: Vec3, alvo?: Vec3): Vec3 {
    return this.quaternion.conjugate().vmult(v, alvo ?? new Vec3());
  }

  vectorToWorldFrame(v: Vec3, alvo?: Vec3): Vec3 {
    return this.quaternion.vmult(v, alvo ?? new Vec3());
  }

  pointToLocalFrame(p: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    p.vsub(this.position, r);
    return this.quaternion.conjugate().vmult(r, r);
  }

  pointToWorldFrame(p: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    this.quaternion.vmult(p, r);
    return r.vadd(this.position, r);
  }

  /** Velocidade do ponto do corpo que está passando por `p` (mundo). */
  getVelocityAtWorldPoint(p: Vec3, alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    const d = p.vsub(this.position);
    this.angularVelocity.cross(d, r);
    return r.vadd(this.velocity, r);
  }

  /* ---------------- ciclo de vida no mundo ---------------- */

  /** @internal Cria o corpo e os colisores do Rapier. */
  criarNoRapier(mundo: MundoFisico): void {
    const R = rapier();
    const bruto = mundo.raw;
    const dinamico = this.mass > 0;

    const desc = dinamico ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.fixed();
    desc
      .setTranslation(this.position.x, this.position.y, this.position.z)
      .setRotation(this.quaternion)
      .setLinvel(this.velocity.x, this.velocity.y, this.velocity.z)
      .setAngvel(this.angularVelocity)
      .setLinearDamping(this.linearDamping)
      .setAngularDamping(this.angularDamping)
      .setCanSleep(this.allowSleep);
    if (this.fixedRotation) desc.lockRotations();

    const rb = bruto.createRigidBody(desc);
    this.rb = rb;
    this.mundo = mundo;

    for (let i = 0; i < this.shapes.length; i++) {
      const forma = this.shapes[i]!;
      const off = this.shapeOffsets[i]!;
      const ori = this.shapeOrientations[i]!;
      const cd = forma.descrever(R);
      cd.setTranslation(off.x, off.y, off.z);
      cd.setRotation(ori);
      cd.setFriction(this.atrito);
      cd.setRestitution(0);
      // O Rapier tira toda a massa dos colisores; aqui a massa é ditada pelo
      // corpo, com o centro na origem (veja o cabeçalho).
      cd.setDensity(0);
      // Filtros: a IDENTIDADE vem do corpo (é ela que o motor anterior usava no
      // broadphase) e a MÁSCARA é a interseção da do corpo com a da forma —
      // um par só passa se os dois níveis deixarem, que é a semântica do
      // motor anterior.
      const grupos =
        ((this.collisionFilterGroup & 0xffff) << 16) |
        (this.collisionFilterMask & forma.collisionFilterMask & 0xffff);
      cd.setCollisionGroups(grupos);
      cd.setSolverGroups(grupos);
      const col = bruto.createCollider(cd, rb);
      this.colisores.push(col);
      mundo.registrarColisor(col, this);
    }

    if (dinamico) this.aplicarMassa(rb);
    this.sincronizarEspelho();
  }

  /** @internal Destrói o corpo e os colisores do Rapier, preservando o espelho. */
  removerDoRapier(mundo: MundoFisico): void {
    for (const col of this.colisores) mundo.esquecerColisor(col);
    this.colisores = [];
    if (this.rb) mundo.raw.removeRigidBody(this.rb);
    this.rb = null;
    this.mundo = null;
  }

  private aplicarMassa(rb: RAPIER.RigidBody): void {
    // Caixa da AABB local, como o motor anterior fazia em `updateMassProperties`.
    const e = new Vec3();
    for (let i = 0; i < this.shapes.length; i++) {
      const meia = this.shapes[i]!.meiasExtensoes();
      const off = this.shapeOffsets[i]!;
      e.x = Math.max(e.x, Math.abs(off.x) + meia.x);
      e.y = Math.max(e.y, Math.abs(off.y) + meia.y);
      e.z = Math.max(e.z, Math.abs(off.z) + meia.z);
    }
    if (e.x === 0 && e.y === 0 && e.z === 0) e.set(0.5, 0.5, 0.5);
    const m = this.mass;
    const lx = 2 * e.x;
    const ly = 2 * e.y;
    const lz = 2 * e.z;
    rb.setAdditionalMassProperties(
      m,
      { x: 0, y: 0, z: 0 },
      {
        x: (m / 12) * (ly * ly + lz * lz),
        y: (m / 12) * (lx * lx + lz * lz),
        z: (m / 12) * (ly * ly + lx * lx),
      },
      { x: 0, y: 0, z: 0, w: 1 },
      false,
    );
  }

  /* ---------------- espelho ---------------- */

  private sincronizarEspelho(): void {
    const rb = this.rb;
    if (!rb) return;
    const p = rb.translation();
    const q = rb.rotation();
    const v = rb.linvel();
    const w = rb.angvel();
    this.ePos = { x: p.x, y: p.y, z: p.z };
    this.eQuat = { x: q.x, y: q.y, z: q.z, w: q.w };
    this.eVel = { x: v.x, y: v.y, z: v.z };
    this.eAng = { x: w.x, y: w.y, z: w.z };
  }

  /** @internal Empurra para o Rapier o que o código de fora mudou no espelho. */
  enviarParaRapier(): void {
    const rb = this.rb;
    if (!rb) return;
    const p = this.position;
    if (p.x !== this.ePos.x || p.y !== this.ePos.y || p.z !== this.ePos.z) {
      rb.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
      this.ePos = { x: p.x, y: p.y, z: p.z };
    }
    const q = this.quaternion;
    if (
      q.x !== this.eQuat.x ||
      q.y !== this.eQuat.y ||
      q.z !== this.eQuat.z ||
      q.w !== this.eQuat.w
    ) {
      rb.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      this.eQuat = { x: q.x, y: q.y, z: q.z, w: q.w };
    }
    if (this.mass <= 0) return;
    const v = this.velocity;
    if (v.x !== this.eVel.x || v.y !== this.eVel.y || v.z !== this.eVel.z) {
      rb.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      this.eVel = { x: v.x, y: v.y, z: v.z };
    }
    const w = this.angularVelocity;
    if (w.x !== this.eAng.x || w.y !== this.eAng.y || w.z !== this.eAng.z) {
      rb.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
      this.eAng = { x: w.x, y: w.y, z: w.z };
    }
    rb.setLinearDamping(this.linearDamping);
    rb.setAngularDamping(this.angularDamping);

    // Forças do quadro. O motor anterior zerava o acumulador a cada passo; o Rapier
    // mantém o dele até alguém limpar, então limpamos sempre.
    const temForca =
      this.force.x !== 0 ||
      this.force.y !== 0 ||
      this.force.z !== 0 ||
      this.torque.x !== 0 ||
      this.torque.y !== 0 ||
      this.torque.z !== 0;
    if (temForca || this.tinhaForca) {
      rb.resetForces(false);
      rb.resetTorques(false);
      if (temForca) {
        rb.addForce({ x: this.force.x, y: this.force.y, z: this.force.z }, true);
        rb.addTorque({ x: this.torque.x, y: this.torque.y, z: this.torque.z }, true);
      }
    }
    this.tinhaForca = temForca;
  }

  /** @internal Puxa o resultado do passo para o espelho. */
  lerDoRapier(): void {
    const rb = this.rb;
    if (!rb) return;
    const p = rb.translation();
    const q = rb.rotation();
    const v = rb.linvel();
    const w = rb.angvel();
    this.position.set(p.x, p.y, p.z);
    this.quaternion.set(q.x, q.y, q.z, q.w);
    this.velocity.set(v.x, v.y, v.z);
    this.angularVelocity.set(w.x, w.y, w.z);
    this.ePos = { x: p.x, y: p.y, z: p.z };
    this.eQuat = { x: q.x, y: q.y, z: q.z, w: q.w };
    this.eVel = { x: v.x, y: v.y, z: v.z };
    this.eAng = { x: w.x, y: w.y, z: w.z };
    this.force.setZero();
    this.torque.setZero();
  }

  /** @internal Guarda a pose do começo do passo. */
  guardarPoseAnterior(): void {
    this.previousPosition.copy(this.position);
    this.previousQuaternion.copy(this.quaternion);
  }

  /** @internal Interpola a pose de desenho entre os dois últimos passos. */
  interpolar(t: number): void {
    const a = this.previousPosition;
    const b = this.position;
    this.interpolatedPosition.set(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t,
    );
    const qa = this.previousQuaternion;
    const qb = this.quaternion;
    // Interpolação linear normalizada: entre dois passos de 1/60 s o ângulo é
    // pequeno o bastante para a diferença com o slerp ser invisível.
    const sinal = qa.x * qb.x + qa.y * qb.y + qa.z * qb.z + qa.w * qb.w < 0 ? -1 : 1;
    this.interpolatedQuaternion
      .set(
        qa.x + (qb.x * sinal - qa.x) * t,
        qa.y + (qb.y * sinal - qa.y) * t,
        qa.z + (qb.z * sinal - qa.z) * t,
        qa.w + (qb.w * sinal - qa.w) * t,
      )
      .normalize();
  }
}

/* ------------------------------------------------------------------ */
/* Raios                                                               */
/* ------------------------------------------------------------------ */

export class ResultadoRaio {
  hasHit = false;
  readonly hitPointWorld = new Vec3();
  readonly hitNormalWorld = new Vec3(0, 1, 0);
  body: Body | null = null;
  distance = -1;

  reset(): void {
    this.hasHit = false;
    this.hitPointWorld.setZero();
    this.hitNormalWorld.set(0, 1, 0);
    this.body = null;
    this.distance = -1;
  }
}

export interface OpcoesRaio {
  collisionFilterGroup?: number;
  collisionFilterMask?: number;
}

/** Corpo de reserva para acertos cujo colisor não pertence a nenhum corpo. */
const CORPO_ESTATICO = new Body({ mass: 0 });

/* ------------------------------------------------------------------ */
/* Veículo de raycast                                                  */
/* ------------------------------------------------------------------ */

export interface OpcoesRoda {
  chassisConnectionPointLocal: Vec3;
  directionLocal: Vec3;
  axleLocal: Vec3;
  suspensionRestLength?: number;
  radius?: number;
  suspensionStiffness?: number;
  dampingCompression?: number;
  dampingRelaxation?: number;
  maxSuspensionTravel?: number;
  maxSuspensionForce?: number;
  frictionSlip?: number;
  sideFrictionStiffness?: number;
  rollInfluence?: number;
}

/**
 * Uma roda do veículo de raycast.
 *
 * Os campos de ENTRADA são simples e mutáveis, porque é assim que o Sketchbook
 * e a `MaquinaAgricola` os tratam (`info.frictionSlip = ...` a cada passo). O
 * espelhamento para o Rapier acontece uma vez por passo, logo antes do
 * `updateVehicle`. As LEITURAS são getters que consultam o controlador direto,
 * então nunca ficam velhas.
 */
export class RodaInfo {
  /* entradas */
  chassisConnectionPointLocal: Vec3;
  directionLocal: Vec3;
  axleLocal: Vec3;
  suspensionRestLength: number;
  radius: number;
  suspensionStiffness: number;
  dampingCompression: number;
  dampingRelaxation: number;
  maxSuspensionTravel: number;
  maxSuspensionForce: number;
  frictionSlip: number;
  sideFrictionStiffness: number;
  /**
   * Quanto do braço de alavanca vertical da força lateral vira momento de
   * rolagem. 0 = a força lateral age na altura do centro de massa e a máquina
   * nunca tomba; 1 = age no contato do pneu, com o braço inteiro. O Rapier não
   * expõe este parâmetro, então a ponte corrige o momento à mão — veja
   * `VeiculoRaycast.aplicarInfluenciaDeRolagem`.
   */
  rollInfluence: number;

  /** Teto de IMPULSO do freio (N·s), como no Bullet e no motor anterior. */
  brake = 0;
  engineForce = 0;
  steering = 0;

  /* leituras */
  readonly raycastResult = {
    body: null as Body | null,
    hitPointWorld: new Vec3(),
    hitNormalWorld: new Vec3(0, 1, 0),
  };
  readonly worldTransform = { position: new Vec3(), quaternion: new Quaternion() };
  /** Giro acumulado da roda (rad) e o incremento do último passo. */
  rotation = 0;
  deltaRotation = 0;
  /** Comprimento da suspensão do passo anterior — base de `velCompressao`. */
  private comprimentoAnterior: number;
  suspensionLengthAtual: number;
  suspensionRelativeVelocity = 0;
  patinagem = 0;

  constructor(
    private readonly veiculo: VeiculoRaycast,
    readonly indice: number,
    opcoes: OpcoesRoda,
  ) {
    this.chassisConnectionPointLocal = opcoes.chassisConnectionPointLocal.clone();
    this.directionLocal = opcoes.directionLocal.clone();
    this.axleLocal = opcoes.axleLocal.clone();
    this.suspensionRestLength = opcoes.suspensionRestLength ?? 1;
    this.radius = opcoes.radius ?? 0.5;
    this.suspensionStiffness = opcoes.suspensionStiffness ?? 100;
    this.dampingCompression = opcoes.dampingCompression ?? 10;
    this.dampingRelaxation = opcoes.dampingRelaxation ?? 10;
    this.maxSuspensionTravel = opcoes.maxSuspensionTravel ?? 1;
    this.maxSuspensionForce = opcoes.maxSuspensionForce ?? 1e6;
    this.frictionSlip = opcoes.frictionSlip ?? 1.4;
    this.sideFrictionStiffness = opcoes.sideFrictionStiffness ?? 1;
    this.rollInfluence = opcoes.rollInfluence ?? 0.1;
    this.comprimentoAnterior = this.suspensionRestLength;
    this.suspensionLengthAtual = this.suspensionRestLength;
  }

  private get ctrl(): RAPIER.DynamicRayCastVehicleController | null {
    return this.veiculo.controlador;
  }

  /** Carga vertical sobre a roda (N). Zero quando está no ar. */
  get suspensionForce(): number {
    const c = this.ctrl;
    if (!c || !c.wheelIsInContact(this.indice)) return 0;
    return c.wheelSuspensionForce(this.indice) ?? 0;
  }

  get suspensionLength(): number {
    return this.suspensionLengthAtual;
  }

  get isInContact(): boolean {
    return this.ctrl?.wheelIsInContact(this.indice) ?? false;
  }

  /** @internal Escreve os parâmetros de entrada no controlador do Rapier. */
  aplicarNoControlador(c: RAPIER.DynamicRayCastVehicleController): void {
    const i = this.indice;
    c.setWheelChassisConnectionPointCs(i, this.chassisConnectionPointLocal);
    c.setWheelDirectionCs(i, this.directionLocal);
    c.setWheelAxleCs(i, this.axleLocal);
    c.setWheelSuspensionRestLength(i, this.suspensionRestLength);
    c.setWheelRadius(i, this.radius);
    c.setWheelSuspensionStiffness(i, this.suspensionStiffness);
    c.setWheelSuspensionCompression(i, this.dampingCompression);
    c.setWheelSuspensionRelaxation(i, this.dampingRelaxation);
    c.setWheelMaxSuspensionTravel(i, this.maxSuspensionTravel);
    c.setWheelMaxSuspensionForce(i, this.maxSuspensionForce);
    c.setWheelFrictionSlip(i, this.frictionSlip);
    c.setWheelSideFrictionStiffness(i, this.sideFrictionStiffness);
    c.setWheelBrake(i, this.brake);
    c.setWheelEngineForce(i, this.engineForce);
    c.setWheelSteering(i, this.steering);
  }

  /**
   * @internal Depois do passo: leituras derivadas que o Rapier não publica.
   *
   * PATINAGEM SEM `skidInfo`
   *
   * O motor de raycast anterior publicava `skidInfo` por roda: a razão entre o
   * que o solo consegue dar e o que o pneu pediu. O Rapier não expõe esse
   * campo, e — isto foi MEDIDO, não suposto — os impulsos que ele publica já
   * vêm CORTADOS por esse mesmo limite: quando a roda escorrega,
   * `wheelForwardImpulse` bate exatamente em 2× o teto, que é a assinatura do
   * corte do Bullet. Ler os impulsos publicados e compará-los com o teto,
   * portanto, sempre daria "não escorrega".
   *
   * A saída é reconstruir a DEMANDA, que é observável dos dois lados:
   *
   *   teto        = cargaVertical × dt × atritoDisponível
   *   pedidoLong  = |engineForce| × dt            (o torque que o motor manda)
   *   pedidoLat   = |v_lateral| × massa/rodas     (parar de escorregar de lado
   *                                                custa massa × Δv)
   *   demanda     = ‖(0,5 × pedidoLong , pedidoLat)‖   ← os mesmos pesos do Bullet
   *   patinagem   = max(0, 1 − teto/demanda)
   *
   * `pedidoLong` usa `engineForce × dt` porque é literalmente o valor que o
   * Bullet usa ANTES de cortar; sem tração sobra o impulso publicado, que é
   * uma cota inferior. `pedidoLat` sai da velocidade lateral real do ponto de
   * contato — a grandeza física que o vínculo lateral tenta anular — com a
   * massa do chassi repartida entre as rodas no chão como massa efetiva.
   *
   * O resultado tem a mesma semântica do contrato de `veiculo.ts`: 0 =
   * agarrado, 1 = girando em falso. Na várzea encharcada ele dá o mesmo ~85 %
   * que o motor anterior media.
   */
  atualizarLeituras(dt: number): void {
    const c = this.ctrl;
    if (!c) return;
    const i = this.indice;
    const emContato = c.wheelIsInContact(i);

    const comprimento = c.wheelSuspensionLength(i) ?? this.suspensionRestLength;
    this.suspensionLengthAtual = comprimento;
    // O motor anterior publicava `suspensionRelativeVelocity` (negativa ao comprimir).
    // Aqui ela sai da variação medida do comprimento, com o mesmo sinal.
    this.suspensionRelativeVelocity = dt > 0 ? -(this.comprimentoAnterior - comprimento) / dt : 0;
    this.comprimentoAnterior = comprimento;

    const giro = c.wheelRotation(i) ?? this.rotation;
    this.deltaRotation = giro - this.rotation;
    this.rotation = giro;

    if (emContato) {
      const p = c.wheelContactPoint(i);
      if (p) this.raycastResult.hitPointWorld.set(p.x, p.y, p.z);
      const n = c.wheelContactNormal(i);
      if (n) this.raycastResult.hitNormalWorld.set(n.x, n.y, n.z);
      const col = c.wheelGroundObject(i);
      this.raycastResult.body = col ? this.veiculo.corpoDoColisor(col) : null;
      // Um contato sem corpo mapeado ainda é contato: o que importa para o
      // resto do sistema é "a roda está no chão".
      if (!this.raycastResult.body) this.raycastResult.body = this.veiculo.chassisBody;
    } else {
      this.raycastResult.body = null;
      this.raycastResult.hitPointWorld.setZero();
      this.raycastResult.hitNormalWorld.set(0, 1, 0);
    }

    if (!emContato) {
      this.patinagem = 0;
      return;
    }
    const teto = (c.wheelSuspensionForce(i) ?? 0) * dt * this.frictionSlip;
    const pedidoLong = Math.abs(
      this.engineForce !== 0 ? this.engineForce * dt : (c.wheelForwardImpulse(i) ?? 0),
    );
    const pedidoLat = Math.abs(this.velocidadeLateral()) * this.veiculo.massaPorRodaNoChao();
    const demanda = Math.hypot(0.5 * pedidoLong, pedidoLat);
    this.patinagem = demanda > teto && demanda > 1e-9 ? 1 - teto / demanda : 0;
  }

  /** Direção do eixo da roda no mundo, já com o esterçamento aplicado. */
  eixoNoMundo(alvo?: Vec3): Vec3 {
    const r = alvo ?? new Vec3();
    const cima = new Vec3(-this.directionLocal.x, -this.directionLocal.y, -this.directionLocal.z);
    const giro = new Quaternion().setFromAxisAngle(cima, this.steering);
    giro.vmult(this.axleLocal, r);
    return this.veiculo.chassisBody.vectorToWorldFrame(r, r);
  }

  /** Velocidade de escorregamento lateral no ponto de contato (m/s). */
  private velocidadeLateral(): number {
    const corpo = this.veiculo.chassisBody;
    const v = corpo.getVelocityAtWorldPoint(this.raycastResult.hitPointWorld);
    return v.dot(this.eixoNoMundo());
  }
}

export interface OpcoesVeiculo {
  chassisBody: Body;
  indexRightAxis?: number;
  indexForwardAxis?: number;
  indexUpAxis?: number;
}

/**
 * Veículo de raycast — a mesma arquitetura do Bullet que o motor anterior tinha,
 * agora servida pelo `DynamicRayCastVehicleController` do Rapier.
 *
 * A fachada preserva os nomes que o Sketchbook e a bancada usam
 * (`wheelInfos`, `applyEngineForce`, `setBrake`, `numWheelsOnGround`), porque
 * o que mudou foi o motor por baixo, não o contrato.
 */
export class VeiculoRaycast {
  readonly chassisBody: Body;
  readonly wheelInfos: RodaInfo[] = [];
  indexRightAxis: number;
  indexForwardAxis: number;
  indexUpAxis: number;

  controlador: RAPIER.DynamicRayCastVehicleController | null = null;
  private mundo: MundoFisico | null = null;

  constructor(opcoes: OpcoesVeiculo) {
    this.chassisBody = opcoes.chassisBody;
    this.indexRightAxis = opcoes.indexRightAxis ?? 0;
    this.indexForwardAxis = opcoes.indexForwardAxis ?? 2;
    this.indexUpAxis = opcoes.indexUpAxis ?? 1;
  }

  addWheel(opcoes: OpcoesRoda): number {
    const info = new RodaInfo(this, this.wheelInfos.length, opcoes);
    this.wheelInfos.push(info);
    return info.indice;
  }

  applyEngineForce(forca: number, indice: number): void {
    const roda = this.wheelInfos[indice];
    if (roda) roda.engineForce = forca;
  }

  setBrake(tetoDeImpulso: number, indice: number): void {
    const roda = this.wheelInfos[indice];
    if (roda) roda.brake = tetoDeImpulso;
  }

  setSteeringValue(angulo: number, indice: number): void {
    const roda = this.wheelInfos[indice];
    if (roda) roda.steering = angulo;
  }

  get numWheelsOnGround(): number {
    let n = 0;
    for (const roda of this.wheelInfos) if (roda.isInContact) n++;
    return n;
  }

  corpoDoColisor(col: RAPIER.Collider): Body | null {
    return this.mundo?.corpoDoColisor(col) ?? null;
  }

  /**
   * Pose da roda no mundo, para o desenho.
   *
   * O Rapier publica o ponto de partida do raio e o comprimento da suspensão;
   * o centro da roda é um pelo outro. A orientação é a do chassi, girada pelo
   * esterçamento em torno do eixo vertical e pelo rodar em torno do eixo.
   */
  updateWheelTransform(indice: number): void {
    const roda = this.wheelInfos[indice];
    const c = this.controlador;
    if (!roda || !c) return;

    const q = this.chassisBody.quaternion;
    const direcao = q.vmult(roda.directionLocal);
    const partida = c.wheelHardPoint(indice);
    const centro = roda.worldTransform.position;
    if (partida) {
      centro.set(
        partida.x + direcao.x * roda.suspensionLengthAtual,
        partida.y + direcao.y * roda.suspensionLengthAtual,
        partida.z + direcao.z * roda.suspensionLengthAtual,
      );
    } else {
      this.chassisBody.pointToWorldFrame(roda.chassisConnectionPointLocal, centro);
    }

    const cima = new Vec3(-roda.directionLocal.x, -roda.directionLocal.y, -roda.directionLocal.z);
    const giroEsterco = new Quaternion().setFromAxisAngle(cima, roda.steering);
    const giroRoda = new Quaternion().setFromAxisAngle(roda.axleLocal, roda.rotation);
    q.mult(giroEsterco.mult(giroRoda), roda.worldTransform.quaternion);
  }

  addToWorld(mundo: MundoFisico): void {
    if (this.controlador) return;
    this.mundo = mundo;
    mundo.addBody(this.chassisBody);
    const rb = this.chassisBody.rb;
    if (!rb) throw new Error("Chassi sem corpo rígido: o mundo não o aceitou.");
    const c = mundo.raw.createVehicleController(rb);
    c.indexUpAxis = this.indexUpAxis;
    c.setIndexForwardAxis = this.indexForwardAxis;
    for (const roda of this.wheelInfos) {
      c.addWheel(
        roda.chassisConnectionPointLocal,
        roda.directionLocal,
        roda.axleLocal,
        roda.suspensionRestLength,
        roda.radius,
      );
    }
    this.controlador = c;
    for (const roda of this.wheelInfos) roda.aplicarNoControlador(c);
    mundo.registrarVeiculo(this);
  }

  removeFromWorld(mundo: MundoFisico): void {
    mundo.removerVeiculo(this);
    if (this.controlador) {
      mundo.raw.removeVehicleController(this.controlador);
      this.controlador = null;
    }
    mundo.removeBody(this.chassisBody);
    this.mundo = null;
  }

  /** @internal Antes do passo: espelha parâmetros e roda a física das rodas. */
  atualizar(dt: number, filtroGrupos: number): void {
    const c = this.controlador;
    if (!c) return;
    for (const roda of this.wheelInfos) roda.aplicarNoControlador(c);
    c.updateVehicle(dt, undefined, filtroGrupos);
    this.aplicarInfluenciaDeRolagem();
  }

  /**
   * Correção da influência de rolagem.
   *
   * No Bullet o impulso lateral do pneu é aplicado no ponto de contato com o
   * BRAÇO VERTICAL multiplicado por `rollInfluence`: é ele que transfere carga
   * de um lado para o outro na curva e, no limite, tomba a máquina. O
   * catálogo usa esse número como um dial de estabilidade (0,60 na
   * carregadeira baixa, 0,94 no pulverizador alto e estreito).
   *
   * O controlador do Rapier NÃO expõe o parâmetro. Medindo: quando esta ponte
   * somava o momento inteiro por fora, a máquina subia em duas rodas na
   * primeira curva — sinal de que o Rapier já aplica o braço cheio. Então a
   * correção aqui é SUBTRATIVA: tira a fração `1 − rollInfluence` do momento
   * que o Rapier já aplicou, trazendo-o de volta ao que o catálogo pede.
   *
   * Sendo sempre subtrativa, ela só consegue deixar a máquina mais estável —
   * nunca acrescenta energia ao sistema, que é a propriedade que impede este
   * gancho de virar uma fonte de explosão numérica.
   */
  private aplicarInfluenciaDeRolagem(): void {
    const c = this.controlador;
    if (!c) return;
    const corpo = this.chassisBody;
    const eixo = new Vec3();
    for (const roda of this.wheelInfos) {
      const fracao = roda.rollInfluence - 1;
      if (fracao >= 0 || !roda.isInContact) continue;
      const impulso = c.wheelSideImpulse(roda.indice) ?? 0;
      if (impulso === 0) continue;
      const contato = c.wheelContactPoint(roda.indice);
      if (!contato) continue;
      const alturaRelativa = contato.y - corpo.position.y;
      if (alturaRelativa === 0) continue;
      // Linha de ação do impulso lateral: o eixo da roda, no mundo.
      roda.eixoNoMundo(eixo);
      // τ = r × F, com r puramente vertical e F ao longo do eixo.
      const braco = alturaRelativa * fracao;
      corpo.applyTorqueImpulse(new Vec3(braco * eixo.z * impulso, 0, -braco * eixo.x * impulso));
    }
  }

  /** Massa do chassi repartida entre as rodas que estão no chão. */
  massaPorRodaNoChao(): number {
    const n = this.numWheelsOnGround;
    return n > 0 ? this.chassisBody.mass / n : this.chassisBody.mass;
  }

  /** @internal Depois do passo. */
  aposPasso(dt: number): void {
    for (const roda of this.wheelInfos) roda.atualizarLeituras(dt);
  }
}

/* ------------------------------------------------------------------ */
/* Mundo                                                               */
/* ------------------------------------------------------------------ */

export interface OpcoesMundo {
  gravity: Vec3;
}

/**
 * Filtro dos raios de suspensão das rodas.
 *
 * Identidade `Default`, e a máscara exclui o grupo `Characters`: o operador
 * dentro da cabine não pode virar chão para a roda da própria máquina. O
 * chassi já é excluído pelo Rapier, que ignora os colisores do corpo do
 * veículo ao lançar os raios das rodas dele.
 */
const FILTRO_RODAS = (1 << 16) | (0xffff & ~2);

export class MundoFisico {
  readonly gravity: Vec3;
  readonly bodies: Body[] = [];
  readonly raw: RAPIER.World;

  /** Passo fixo de integração, em segundos. */
  dt = 1 / 60;

  private veiculos: VeiculoRaycast[] = [];
  private porColisor = new Map<number, Body>();
  private acumulador = 0;

  constructor(opcoes: OpcoesMundo) {
    const R = rapier();
    this.gravity = opcoes.gravity.clone();
    this.raw = new R.World({ x: this.gravity.x, y: this.gravity.y, z: this.gravity.z });
    this.raw.timestep = this.dt;
    // O motor anterior rodava com 10 iterações de solver; o padrão do Rapier é 4.
    // Oito é o que sustenta uma máquina de 12 t sem o chassi tremer no chão.
    this.raw.numSolverIterations = 8;
  }

  addBody(corpo: Body): void {
    if (this.bodies.includes(corpo)) return;
    this.bodies.push(corpo);
    corpo.criarNoRapier(this);
  }

  removeBody(corpo: Body): void {
    const i = this.bodies.indexOf(corpo);
    if (i < 0) return;
    this.bodies.splice(i, 1);
    corpo.removerDoRapier(this);
  }

  registrarVeiculo(v: VeiculoRaycast): void {
    if (!this.veiculos.includes(v)) this.veiculos.push(v);
  }

  removerVeiculo(v: VeiculoRaycast): void {
    const i = this.veiculos.indexOf(v);
    if (i >= 0) this.veiculos.splice(i, 1);
  }

  /** @internal */
  registrarColisor(col: RAPIER.Collider, corpo: Body): void {
    this.porColisor.set(col.handle, corpo);
  }

  /** @internal */
  esquecerColisor(col: RAPIER.Collider): void {
    this.porColisor.delete(col.handle);
  }

  corpoDoColisor(col: RAPIER.Collider): Body | null {
    return this.porColisor.get(col.handle) ?? null;
  }

  /**
   * Avança a física.
   *
   * Assinatura herdada do motor anterior: passo fixo por baixo, tempo real por
   * cima e um teto de subpassos para o computador lento não entrar em espiral.
   * Sem isso a suspensão de uma máquina pesada oscila e a roda atravessa o chão.
   */
  step(passoFixo: number, tempoDecorrido = 0, maxSubpassos = 60): void {
    this.dt = passoFixo;
    this.raw.timestep = passoFixo;

    if (tempoDecorrido <= 0) {
      this.passoInterno(passoFixo);
      for (const corpo of this.bodies) corpo.interpolar(1);
      return;
    }

    this.acumulador += tempoDecorrido;
    let n = 0;
    while (this.acumulador >= passoFixo && n < maxSubpassos) {
      this.passoInterno(passoFixo);
      this.acumulador -= passoFixo;
      n++;
    }
    const t = (this.acumulador % passoFixo) / passoFixo;
    for (const corpo of this.bodies) corpo.interpolar(t);
  }

  private passoInterno(dt: number): void {
    for (const corpo of this.bodies) corpo.antesDoPasso?.(corpo);
    for (const corpo of this.bodies) {
      corpo.guardarPoseAnterior();
      corpo.enviarParaRapier();
    }
    for (const veiculo of this.veiculos) veiculo.atualizar(dt, FILTRO_RODAS);
    this.raw.step();
    for (const corpo of this.bodies) corpo.lerDoRapier();
    for (const veiculo of this.veiculos) veiculo.aposPasso(dt);
    for (const corpo of this.bodies) corpo.depoisDoPasso?.(corpo);
  }

  /**
   * Raio do ponto `de` ao ponto `ate`. Devolve `true` se acertou algo, e
   * preenche `resultado` — a mesma forma que o `Character` do Sketchbook usa.
   */
  raycastClosest(de: Vec3, ate: Vec3, opcoes: OpcoesRaio, resultado: ResultadoRaio): boolean {
    const R = rapier();
    resultado.reset();
    const dir = ate.vsub(de);
    const comprimento = dir.length();
    if (comprimento === 0) return false;
    const grupos =
      ((opcoes.collisionFilterGroup ?? 1) << 16) |
      ((opcoes.collisionFilterMask ?? 0xffff) & 0xffff);
    const raio = new R.Ray({ x: de.x, y: de.y, z: de.z }, { x: dir.x, y: dir.y, z: dir.z });
    const acerto = this.raw.castRayAndGetNormal(raio, 1, true, undefined, grupos);
    if (!acerto) return false;
    const t = acerto.timeOfImpact;
    resultado.hasHit = true;
    resultado.distance = t * comprimento;
    resultado.hitPointWorld.set(de.x + dir.x * t, de.y + dir.y * t, de.z + dir.z * t);
    resultado.hitNormalWorld.set(acerto.normal.x, acerto.normal.y, acerto.normal.z);
    // O `Character` do Sketchbook usa `rayResult.body` sem checar nulo (massa
    // do que está embaixo, velocidade do ponto). Um colisor sem corpo mapeado
    // vira um corpo estático de massa zero, que é o que ele significa.
    resultado.body = this.corpoDoColisor(acerto.collider) ?? CORPO_ESTATICO;
    return true;
  }

  descartar(): void {
    for (const corpo of [...this.bodies]) this.removeBody(corpo);
    this.raw.free();
  }
}
