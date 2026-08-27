/**
 * Inicialização do motor de física — Rapier (WebAssembly).
 *
 * POR QUE ESTE ARQUIVO EXISTE
 * O motor de física anterior era JavaScript puro: bastava construir o mundo e
 * a física existia. O Rapier é Rust compilado para WebAssembly, e o módulo
 * WASM precisa ser instanciado ANTES do primeiro corpo. Isso empurra uma
 * assincronia para dentro de tudo que monta um mundo: a tela do React, a
 * fachada `Simulador` e a bancada de ensaio.
 *
 * A regra fica concentrada aqui, num único ponto: ninguém constrói um `World`
 * sem antes `await garantirFisica()`. Quem esquecer não recebe um mundo
 * silenciosamente quebrado — `rapier()` lança na hora, com a instrução do que
 * fazer.
 *
 * `garantirFisica` é idempotente e reentrante: chamadas simultâneas esperam a
 * MESMA promessa, então dois componentes montando ao mesmo tempo não iniciam o
 * WASM duas vezes.
 *
 * O pacote usado é o `-compat`, que traz o binário embutido em base64. Não há
 * busca de arquivo `.wasm` em tempo de execução, o que evita configuração de
 * empacotador e faz a mesma linha de código valer no navegador e sob o Bun.
 */

import RAPIER from "@dimforge/rapier3d-compat";

/** O módulo Rapier já inicializado. */
export type Rapier = typeof RAPIER;

let iniciado = false;
let emAndamento: Promise<void> | null = null;

/**
 * Garante que o Rapier está pronto para uso. Idempotente.
 *
 * Chame e aguarde antes de qualquer construção de mundo, corpo ou colisor.
 */
export function garantirFisica(): Promise<void> {
  if (iniciado) return Promise.resolve();
  if (!emAndamento) {
    emAndamento = RAPIER.init().then(() => {
      iniciado = true;
    });
  }
  return emAndamento;
}

/** Verdadeiro depois que `garantirFisica()` completou. */
export function fisicaPronta(): boolean {
  return iniciado;
}

/**
 * O módulo Rapier. Lança se a física ainda não foi inicializada — de propósito:
 * um mundo montado sem WASM não falha aqui, falha três camadas adiante, com uma
 * mensagem que não diz nada.
 */
export function rapier(): Rapier {
  if (!iniciado) {
    throw new Error(
      "Física não inicializada: chame `await garantirFisica()` antes de construir o mundo.",
    );
  }
  return RAPIER;
}
