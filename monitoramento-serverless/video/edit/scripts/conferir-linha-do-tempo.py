"""Confere a linha do tempo de src/dados.ts: continuidade, 2700 quadros e regras de texto."""
import re
import sys
from pathlib import Path

fonte = Path(__file__).resolve().parents[1] / "src" / "dados.ts"
ts = fonte.read_text(encoding="utf-8")
problemas = []

planos = [(int(d), int(u), i) for i, d, u in re.findall(r'id: "([^"]+)", de: (\d+), dur: (\d+)', ts)]
planos = [p for p in planos if "codigo" not in p[2]]
codigos = [(int(d), int(u)) for d, u in re.findall(r'id: "\d+-codigo[^"]*", de: (\d+), dur: (\d+)', ts)]
cartoes = [(int(d), int(u)) for d, u in re.findall(r"export const (?:RESUMO|GRUPO) = \{\s*de: (\d+),\s*dur: (\d+)", ts)]
if len(cartoes) != 2:
    problemas.append(f"esperados 2 cartões finais, achei {len(cartoes)}")
blocos = sorted([(d, u) for d, u, _ in planos] + codigos + cartoes)
fim = 0
for d, u in blocos:
    if d != fim:
        problemas.append(f"buraco/sobreposição em {fim} -> {d}")
    fim = d + u
if fim != 2700:
    problemas.append(f"total de quadros = {fim}, esperado 2700")

legendas = [(int(d), int(u), t) for d, u, t in re.findall(r'\{ de: (\d+), dur: (\d+), texto: "([^"]+)" \}', ts)]
for d, u, t in legendas:
    palavras = len(t.replace(" · ", " ").split())
    if palavras > 8:
        problemas.append(f"texto com {palavras} palavras: {t}")
    if u < 75:
        problemas.append(f"texto com {u / 30:.1f}s (< 2,5 s): {t}")
for (d1, u1, t1), (d2, _, t2) in zip(legendas, legendas[1:]):
    if d1 + u1 > d2:
        problemas.append(f"legendas sobrepostas: '{t1}' e '{t2}'")

print(f"{len(planos)} planos, {len(codigos)} códigos, {len(legendas)} legendas, fim em {fim} quadros")
print("\n".join(problemas) if problemas else "OK: contínuo, 2700 quadros, textos ≤ 8 palavras e ≥ 2,5 s")
sys.exit(1 if problemas else 0)
