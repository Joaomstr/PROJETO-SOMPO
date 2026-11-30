// Paleta de 2 cores (marinho + âmbar) e medidas do vídeo.
export const COR = {
  marinho: "#0B1426",
  marinhoClaro: "#14213B",
  marinhoBorda: "#24324F",
  ambar: "#F5A524",
  ambarSuave: "#F8C978",
  branco: "#F4F6FA",
  cinza: "#9AA6BC",
  cinzaEscuro: "#5F6B82",
};

export const FONTE = "Inter, 'DejaVu Sans', sans-serif";
export const FONTE_MONO = "'DejaVu Sans Mono', 'Liberation Mono', monospace";

export const FPS = 30;
export const LARGURA = 1920;
export const ALTURA = 1080;
export const TOTAL_QUADROS = 2700;

// Janela estilo gravação de tela (Screen Studio / Loom)
export const JANELA = {
  x: 120,
  y: 34,
  largura: 1680,
  barra: 44,
  conteudoAltura: 797, // 1680 × 744 / 1568
  raio: 16,
};

// Faixa da legenda, sempre no mesmo lugar
export const LEGENDA_Y = 905;

// Curva padrão de movimento (acelera e desacelera)
export const CURVA = [0.65, 0, 0.35, 1] as const;
