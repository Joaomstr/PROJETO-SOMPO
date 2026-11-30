// Copia os trechos REAIS do código para o vídeo (nada é redigitado à mão).
import { readFileSync, writeFileSync } from "node:fs";

const raiz = new URL("../../../", import.meta.url);
const trecho = (arquivo, de, ate) => {
  const linhas = readFileSync(new URL(arquivo, raiz), "utf8").split("\n");
  return { arquivo, de, linhas: linhas.slice(de - 1, ate) };
};

const trechos = {
  python: trecho("lambdas/avaliar_risco/app.py", 29, 40),
  asl: trecho("statemachine/monitoramento.asl.json", 64, 84),
};
writeFileSync(
  new URL("../src/trechos.gerado.ts", import.meta.url),
  "// Gerado por scripts/gerar-trechos.mjs a partir dos arquivos reais. Não editar.\n" +
    `export const TRECHOS = ${JSON.stringify(trechos, null, 2)} as const;\n`,
);
console.log(Object.entries(trechos).map(([k, t]) => `${k}: ${t.arquivo} ${t.de}-${t.de + t.linhas.length - 1}`).join("\n"));
