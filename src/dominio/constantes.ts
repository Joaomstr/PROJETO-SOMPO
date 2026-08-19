import type { Politicas } from "./tipos";

/** Versões carimbadas em cada avaliação/ação — rastreabilidade de modelo. */
export const VERSAO_MODELO = "risco-agro-mvp-0.5.0-ambiental-mecanico-real";
export const VERSAO_LOGICA_IA = "ia-operacional-0.3.0";

/** Políticas de fábrica — valem até o superadmin salvar as dele em /configuracoes. */
export const POLITICAS_PADRAO: Politicas = {
  limiarModerado: 35,
  limiarAlto: 60,
  limiarCritico: 80,
  distanciaAguaCriticaM: 60,
  precipitacaoAlertaMm: 12,
  impactoAlertaG: 3.5,
  minutosOffline: 15,
  agruparAlertas: true,
  silenciarDegradado: false,
};

/** PRNG determinístico (mulberry32) — usado pelo terreno do simulador 3D. */
export function criarRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
