// Renderiza quadros soltos para revisão: node scripts/quadros.mjs <bundle> <pasta> 30 120 ...
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";

const [bundle, pasta, ...quadros] = process.argv.slice(2);
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome" });
const composition = await selectComposition({ serveUrl: bundle, id: "SompoSafe", puppeteerInstance: browser });
for (const q of quadros.map(Number)) {
  const saida = path.join(pasta, `q${String(q).padStart(4, "0")}.png`);
  await renderStill({ composition, serveUrl: bundle, frame: q, output: saida, puppeteerInstance: browser, overwrite: true });
  console.log(saida);
}
await browser.close({ silent: true });
