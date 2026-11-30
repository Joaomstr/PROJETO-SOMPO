"""Gera review/linha-do-tempo.md a partir de src/dados.ts: planos, zoom máximo, contornos, cursor e textos."""
import re
from pathlib import Path

raiz = Path(__file__).resolve().parents[1]
ts = (raiz / "src" / "dados.ts").read_text(encoding="utf-8")


def tempo(q: int) -> str:
    return f"{q // 30 // 60}:{q // 30 % 60:02d}.{q % 30:02d}"


# Cada plano começa em `{\n    id: "...", de: N, dur: N` e vai até o próximo `id:`.
blocos = re.split(r"\n  \{\n    (?=id: \")", ts)
linhas = ["| Plano | Início | Fim | Captura | Zoom máx. | Contornos | Cursor |", "|---|---|---|---|---|---|---|"]
for b in blocos[1:]:
    m = re.match(r'id: "([^"]+)", de: (\d+), dur: (\d+)(?:, img: "([^"]+)")?', b)
    if not m:
        continue
    pid, de, dur, img = m[1], int(m[2]), int(m[3]), m[4] or "(código)"
    zs = [float(z) for z in re.findall(r"z: ([\d.]+)", b)]
    contornos = len(re.findall(r"\{ x: [\d.]+, y: [\d.]+, w: [\d.]+, h: [\d.]+, de:", b))
    cursor = "sim" if "cursor:" in b else "-"
    linhas.append(
        f"| {pid} | {tempo(de)} ({de}) | {tempo(de + dur)} ({de + dur}) | {img} | "
        f"{max(zs) if zs else 1.0:g} | {contornos} | {cursor} |"
    )

for nome in ("RESUMO", "GRUPO"):
    m = re.search(rf"export const {nome} = \{{\s*de: (\d+),\s*dur: (\d+)", ts)
    de, dur = int(m[1]), int(m[2])
    linhas.append(f"| cartão {nome.lower()} | {tempo(de)} ({de}) | {tempo(de + dur)} ({de + dur}) | - | - | - | - |")

textos = ["| Início | Fim | Texto |", "|---|---|---|"]
m = re.search(r'export const TITULO = \{\s*de: (\d+),\s*dur: (\d+),\s*subDe: (\d+),\s*titulo: "([^"]+)",\s*sub: "([^"]+)"', ts)
textos.append(f"| {tempo(int(m[1]))} | {tempo(int(m[1]) + int(m[2]))} | título: {m[4]} |")
textos.append(f"| {tempo(int(m[3]))} | {tempo(int(m[1]) + int(m[2]))} | subtítulo: {m[5]} |")
for d, u, t in re.findall(r'\{ de: (\d+), dur: (\d+), texto: "([^"]+)" \}', ts):
    textos.append(f"| {tempo(int(d))} | {tempo(int(d) + int(u))} | {t} |")

saida = raiz.parent / "review" / "linha-do-tempo.md"
saida.write_text(
    "# Linha do tempo (gerada de edit/src/dados.ts)\n\nTempos em m:ss.quadro (30 fps); quadro absoluto entre parênteses.\n\n"
    + "\n".join(linhas)
    + "\n\n## Textos\n\n"
    + "\n".join(textos)
    + "\n",
    encoding="utf-8",
)
print(saida)
