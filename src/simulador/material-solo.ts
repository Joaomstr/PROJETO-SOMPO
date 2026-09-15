/**
 * Material do chão: micro-textura real por classe de solo, tingida pela foto
 * de satélite, molhada pela chuva medida e, sob demanda, pintada com a
 * navegabilidade.
 *
 * A IDEIA
 * Separar "ONDE" de "COMO PARECE". A foto de satélite (0,5–1 m/pixel) e a
 * classificação do solo dizem onde há terra, capim, brita ou mata — dado real.
 * Uma biblioteca de texturas PBR tileáveis diz como cada um desses parece a um
 * metro de distância — acabamento. O elo é o splat map de `solo.ts`: a GPU
 * mistura as quatro texturas pelos pesos de cada célula e multiplica pela cor
 * da foto normalizada pela média dela, para a foto dar a variação de baixa
 * frequência (fileiras de plantio, talhão colhido, terra exposta) sem apagar o
 * detalhe. De longe se vê a fotografia; de perto, torrão e brita.
 *
 * POR QUE `onBeforeCompile` E NÃO `ShaderMaterial`
 * O `MeshStandardMaterial` traz iluminação PBR, sombras (inclusive as cascatas
 * CSM do simulador dirigível) e tone mapping prontos. Reescrever isso num
 * shader próprio seria reimplementar o three.js para ganhar três `mix()`. Aqui
 * só três trechos do shader padrão são substituídos: a amostragem da cor, a da
 * rugosidade e a do normal map.
 *
 * O QUE NÃO ACONTECE AQUI
 * Nenhuma altura é alterada — a malha continua amostrando `alturaEm`, e as
 * texturas de normal só inclinam a LUZ, não a superfície. Física e sensores
 * nunca leem este arquivo.
 *
 * Fora do navegador (bancada `bun run verificar`) não há `document` para
 * carregar imagem: `criarMaterialSolo` devolve `null` e quem chama usa o
 * material liso de sempre — comportamento idêntico ao anterior.
 *
 * Texturas: ambientCG (CC0) — ver `public/texturas/solo/LICENCA.md`.
 */
import * as THREE from "three";
import { LADO, visibilidadeCamadas, type TexturaSatelite } from "@/dominio/campo3d/terreno";
import { fatorChuva, garantirMapaSolo, type ClasseSolo } from "@/dominio/campo3d/solo";

export interface MaterialSolo {
  material: THREE.MeshStandardMaterial;
  /** Reflete `fatorChuva()` no shader — sem reconstruir nada. */
  atualizarClima(): void;
  /** Reflete a camada de navegabilidade (ligada/desligada). */
  atualizarCamadas(): void;
  descartar(): void;
}

/** Uma repetição da textura a cada N metros — o tamanho de um torrão legível. */
const METROS_POR_TILE = 3.2;

const ARQUIVOS: Record<ClasseSolo, { cor: string; normal: string }> = {
  terra: { cor: "/texturas/solo/terra-cor.jpg", normal: "/texturas/solo/terra-normal.jpg" },
  capim: { cor: "/texturas/solo/capim-cor.jpg", normal: "/texturas/solo/capim-normal.jpg" },
  brita: { cor: "/texturas/solo/brita-cor.jpg", normal: "/texturas/solo/brita-normal.jpg" },
  mata: { cor: "/texturas/solo/mata-cor.jpg", normal: "/texturas/solo/mata-normal.jpg" },
};

/* ------------------------------------------------------------------ */
/* Cache de texturas — carregam uma vez por sessão, não por reconstrução */
/* ------------------------------------------------------------------ */

const cacheTexturas = new Map<string, THREE.Texture>();

function textura(url: string, cor: boolean): THREE.Texture {
  let t = cacheTexturas.get(url);
  if (t) return t;
  t = new THREE.TextureLoader().load(url);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  cacheTexturas.set(url, t);
  return t;
}

function texturaDados(dados: Uint8Array, res: number): THREE.DataTexture {
  const t = new THREE.DataTexture(dados, res, res, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Cor média LINEAR da foto — o divisor que transforma a foto em tinta. */
function mediaDaFoto(foto: TexturaSatelite | null): THREE.Vector3 {
  const neutro = new THREE.Vector3(0.22, 0.24, 0.16);
  const c = foto?.celulas;
  if (!c || c.rgba.length < 4) return neutro;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < c.rgba.length; i += 4) {
    if (c.rgba[i + 3]! < 8) continue;
    r += c.rgba[i]!;
    g += c.rgba[i + 1]!;
    b += c.rgba[i + 2]!;
    n++;
  }
  if (!n) return neutro;
  const lin = (v: number) => Math.pow(v / n / 255, 2.2);
  return new THREE.Vector3(lin(r), lin(g), lin(b));
}

/* ------------------------------------------------------------------ */
/* Shader                                                               */
/* ------------------------------------------------------------------ */

const VERTEX_HEADER = /* glsl */ `
varying vec2 vXZ;
`;

const VERTEX_XZ = /* glsl */ `
#include <begin_vertex>
vXZ = transformed.xz;
`;

const FRAGMENT_HEADER = /* glsl */ `
uniform sampler2D uPesos;
uniform sampler2D uExtras;
uniform sampler2D uCorTerra;
uniform sampler2D uCorCapim;
uniform sampler2D uCorBrita;
uniform sampler2D uCorMata;
uniform sampler2D uNrmCapim;
uniform sampler2D uNrmBrita;
uniform sampler2D uNrmMata;
uniform float uLado;
uniform float uEscala;
uniform float uPesoFoto;
uniform vec3 uMediaFoto;
uniform float uFatorChuva;
uniform float uMostrarNav;
varying vec2 vXZ;

// Duas amostras em escalas diferentes quebram a repetição visível do tile.
vec3 soloAmostra(sampler2D t, vec2 uv) {
  vec3 a = texture2D(t, uv).rgb;
  vec3 b = texture2D(t, uv * 0.53 + vec2(0.37, 0.71)).rgb;
  return mix(a, b, 0.5);
}
`;

/**
 * Substitui `map_fragment`. Declara `soloPesos`, `soloExtras`, `soloUv`,
 * `soloMolhado` e `soloPoca` no escopo do main() — os trechos de rugosidade e
 * normal, que vêm depois no shader padrão, os reaproveitam.
 */
const FRAGMENT_COR = /* glsl */ `
vec2 uvCampo = clamp(vXZ / uLado + 0.5, 0.0, 1.0);
vec4 soloPesos = texture2D(uPesos, uvCampo);
vec4 soloExtras = texture2D(uExtras, uvCampo);
soloPesos /= max(soloPesos.r + soloPesos.g + soloPesos.b + soloPesos.a, 1e-4);
// v cresce com -z para a moldura tangente (derivada do UV da malha) e a
// textura de detalhe apontarem para o mesmo lado.
vec2 soloUv = vec2(vXZ.x, -vXZ.y) * uEscala;

vec3 micro = soloAmostra(uCorTerra, soloUv) * soloPesos.r
           + soloAmostra(uCorCapim, soloUv * 1.35) * soloPesos.g
           + soloAmostra(uCorBrita, soloUv * 2.1) * soloPesos.b
           + soloAmostra(uCorMata, soloUv * 0.9) * soloPesos.a;
vec3 corBase = micro;
#ifdef USE_MAP
  vec4 fotoTexel = texture2D(map, vMapUv);
  vec3 tinta = clamp(fotoTexel.rgb / max(uMediaFoto, vec3(0.02)), 0.0, 2.4);
  corBase = micro * mix(vec3(1.0), tinta, uPesoFoto);
#endif

// Água detectada na imagem: lâmina escura por cima do que estiver embaixo.
corBase = mix(corBase, vec3(0.13, 0.21, 0.24), soloExtras.r * 0.9);

// Encharcamento: a várzea é sempre um pouco mais escura; com chuva vira lama,
// e onde o solo é plano e baixo, poça que reflete o céu.
float soloMolhado = clamp(soloExtras.g * (0.25 + uFatorChuva * 1.1), 0.0, 1.0);
corBase *= 1.0 - 0.42 * soloMolhado;
float soloPoca = smoothstep(0.62, 0.95, soloExtras.g * uFatorChuva * 1.15);
corBase = mix(corBase, vec3(0.38, 0.47, 0.52), soloPoca * 0.85);

// Navegabilidade pintada no chão: verde livre, âmbar atenção, vermelho
// hachurado não-vai. É camada, não textura — liga e desliga sem reconstruir.
if (uMostrarNav > 0.5) {
  float nav = soloExtras.b;
  vec3 corNav = nav > 0.75 ? vec3(0.80, 0.16, 0.14)
              : (nav > 0.25 ? vec3(0.93, 0.68, 0.10) : vec3(0.16, 0.58, 0.28));
  float alfa = nav > 0.75 ? 0.60 : (nav > 0.25 ? 0.48 : 0.22);
  if (nav > 0.75) alfa *= 0.72 + 0.28 * step(0.5, fract((vXZ.x + vXZ.y) * 0.3));
  corBase = mix(corBase, corNav, alfa);
}

// Fora do contorno do imóvel o chão escurece — a fazenda "cortadinha".
corBase *= mix(0.34, 1.0, soloExtras.a);
diffuseColor.rgb *= corBase;
`;

const FRAGMENT_RUGOSIDADE = /* glsl */ `
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
  vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
  roughnessFactor *= texelRoughness.g;
#endif
roughnessFactor *= dot(soloPesos, vec4(0.92, 0.88, 0.78, 0.95));
roughnessFactor = mix(roughnessFactor, 0.35, soloExtras.r);
roughnessFactor = mix(roughnessFactor, 0.55, soloMolhado * 0.5);
roughnessFactor = mix(roughnessFactor, 0.10, soloPoca);
`;

/** Só o ramo tangente do chunk padrão muda: a amostra passa a ser a mistura. */
const FRAGMENT_NORMAL = THREE.ShaderChunk["normal_fragment_maps"]!.replace(
  "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
  /* glsl */ `
  vec3 mapN = ( soloAmostra(normalMap, soloUv) * soloPesos.r
              + soloAmostra(uNrmCapim, soloUv * 1.35) * soloPesos.g
              + soloAmostra(uNrmBrita, soloUv * 2.1) * soloPesos.b
              + soloAmostra(uNrmMata, soloUv * 0.9) * soloPesos.a ) * 2.0 - 1.0;
  // poça e lâmina d'água são planas: o relevo do normal map desaparece nelas
  mapN.xy *= (1.0 - soloPoca) * (1.0 - 0.9 * soloExtras.r);`,
);

if (FRAGMENT_NORMAL === THREE.ShaderChunk["normal_fragment_maps"]) {
  // Se o three mudar o texto do chunk, é melhor saber na hora do que ter um
  // chão sem relevo de luz e não entender por quê.
  console.warn(
    "material-solo: o chunk normal_fragment_maps do three mudou; normal map sem mistura.",
  );
}

interface Uniformes {
  uPesos: THREE.IUniform<THREE.Texture>;
  uExtras: THREE.IUniform<THREE.Texture>;
  uCorTerra: THREE.IUniform<THREE.Texture>;
  uCorCapim: THREE.IUniform<THREE.Texture>;
  uCorBrita: THREE.IUniform<THREE.Texture>;
  uCorMata: THREE.IUniform<THREE.Texture>;
  uNrmCapim: THREE.IUniform<THREE.Texture>;
  uNrmBrita: THREE.IUniform<THREE.Texture>;
  uNrmMata: THREE.IUniform<THREE.Texture>;
  uLado: THREE.IUniform<number>;
  uEscala: THREE.IUniform<number>;
  uPesoFoto: THREE.IUniform<number>;
  uMediaFoto: THREE.IUniform<THREE.Vector3>;
  uFatorChuva: THREE.IUniform<number>;
  uMostrarNav: THREE.IUniform<number>;
}

const CHAVE_PROGRAMA = "solo-splat-v1";

/**
 * Aplica o shader do solo a um `MeshStandardMaterial`, ENCADEANDO qualquer
 * `onBeforeCompile` que já exista. Isso importa no simulador dirigível: o CSM
 * (`world.sky.csm.setupMaterial`) instala o seu próprio e sobrescreveria o
 * nosso — então quem chama depois do CSM chama `reaplicarSolo`, que reencadeia.
 */
function aplicarPatch(material: THREE.MeshStandardMaterial, uniformes: Uniformes): void {
  const anterior = material.onBeforeCompile;
  const chaveAnterior = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    anterior?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniformes);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEADER}`)
      .replace("#include <begin_vertex>", VERTEX_XZ);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEADER}`)
      .replace("#include <map_fragment>", FRAGMENT_COR)
      .replace("#include <roughnessmap_fragment>", FRAGMENT_RUGOSIDADE)
      .replace("#include <normal_fragment_maps>", FRAGMENT_NORMAL);
  };
  material.customProgramCacheKey = () =>
    `${chaveAnterior ? chaveAnterior.call(material) : ""}|${CHAVE_PROGRAMA}`;
  material.userData["patchSolo"] = () => aplicarPatch(material, uniformes);
}

/**
 * Reencadeia o patch depois de alguém ter trocado `onBeforeCompile` (o CSM
 * faz isso). Sem efeito num material que não veio de `criarMaterialSolo`.
 */
export function reaplicarSolo(material: THREE.Material): void {
  const patch = material.userData["patchSolo"] as (() => void) | undefined;
  patch?.();
}

/* ------------------------------------------------------------------ */
/* Fábrica                                                              */
/* ------------------------------------------------------------------ */

export interface OpcoesMaterialSolo {
  /** Foto de satélite em uso (ou `null` para o chão só de micro-textura). */
  foto: TexturaSatelite | null;
}

/**
 * Monta o material do chão para o campo ATUAL. `null` fora do navegador —
 * a bancada não tem `Image` para carregar textura, e não precisa.
 */
export function criarMaterialSolo(opcoes: OpcoesMaterialSolo): MaterialSolo | null {
  if (typeof document === "undefined") return null;

  const mapa = garantirMapaSolo();
  const pesos = texturaDados(mapa.pesos, mapa.res);
  const extras = texturaDados(mapa.extras, mapa.res);

  const material = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    // normalMap precisa existir para o three ligar o caminho tangente do shader;
    // a textura em si é a da terra — o patch mistura as outras três por cima.
    normalMap: textura(ARQUIVOS.terra.normal, false),
    normalScale: new THREE.Vector2(0.55, 0.55),
  });

  if (opcoes.foto) {
    const tex = new THREE.TextureLoader().load(opcoes.foto.dataUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    material.map = tex;
  }

  const uniformes: Uniformes = {
    uPesos: { value: pesos },
    uExtras: { value: extras },
    uCorTerra: { value: textura(ARQUIVOS.terra.cor, true) },
    uCorCapim: { value: textura(ARQUIVOS.capim.cor, true) },
    uCorBrita: { value: textura(ARQUIVOS.brita.cor, true) },
    uCorMata: { value: textura(ARQUIVOS.mata.cor, true) },
    uNrmCapim: { value: textura(ARQUIVOS.capim.normal, false) },
    uNrmBrita: { value: textura(ARQUIVOS.brita.normal, false) },
    uNrmMata: { value: textura(ARQUIVOS.mata.normal, false) },
    uLado: { value: LADO },
    uEscala: { value: 1 / METROS_POR_TILE },
    uPesoFoto: { value: opcoes.foto ? 0.85 : 0 },
    uMediaFoto: { value: mediaDaFoto(opcoes.foto) },
    uFatorChuva: { value: fatorChuva() },
    uMostrarNav: { value: visibilidadeCamadas().navegabilidade ? 1 : 0 },
  };
  aplicarPatch(material, uniformes);

  return {
    material,
    atualizarClima() {
      uniformes.uFatorChuva.value = fatorChuva();
    },
    atualizarCamadas() {
      uniformes.uMostrarNav.value = visibilidadeCamadas().navegabilidade ? 1 : 0;
    },
    descartar() {
      pesos.dispose();
      extras.dispose();
      material.map?.dispose();
      material.dispose();
    },
  };
}
