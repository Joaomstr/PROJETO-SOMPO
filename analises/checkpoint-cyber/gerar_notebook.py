"""Gera o notebook `checkpoint_cyber_anomalias.ipynb` a partir das células abaixo.

Uso:
    python gerar_notebook.py
    jupyter nbconvert --to notebook --execute --inplace checkpoint_cyber_anomalias.ipynb
"""

from pathlib import Path

import nbformat as nbf

celulas = []


def md(texto: str) -> None:
    celulas.append(nbf.v4.new_markdown_cell(texto.strip("\n")))


def code(texto: str) -> None:
    celulas.append(nbf.v4.new_code_cell(texto.strip("\n")))


# =============================================================================
# CAPA
# =============================================================================
md(r"""
# Checkpoint — Detecção de Anomalias em Cybersecurity & ITOps

**Pipeline da investigação:** `Dados → Detecção → Investigação → Evidência → Hipótese → Risco → Decisão`

Foram recebidos **três datasets** (~1.000 registros cada), sem rótulo de anomalia:

| Dataset | Domínio | Janela observada | Granularidade |
|---|---|---|---|
| **A — `infra`** | Métricas de infraestrutura (CPU, memória, disco, rede, latência) de 5 servidores | 20/08 08:00 → 21/08 00:39 | 1 amostra/min por host |
| **B — `network`** | Conexões de rede no formato Zeek `conn.log` | 20/08 09:00 → 15:06 | 1 conexão a cada 22 s |
| **C — `auth`** | Eventos de autenticação Windows (4624 sucesso / 4625 falha) | 20/08 10:00 → 18:19 | 1 evento a cada 30 s |

Cada dataset é analisado nas **Partes 1 → 3** de forma independente; a **Parte 4** escolhe a anomalia mais crítica
e a leva até a decisão (risco, detecção em produção e próxima investigação). No final há uma **linha do tempo
consolidada** cruzando os três domínios e a **conclusão**.

### Sumário
0. Configuração e carga dos dados
1. **Parte 1 — Exploração** (A, B, C)
2. **Parte 2 — Detecção de anomalias** (estratégia em camadas + implementação para A, B, C)
3. **Parte 3 — Investigação** de 6 situações anômalas (evidência, motivo, hipótese)
4. **Parte 4 — Visão de Cybersecurity / ITOps** da anomalia mais crítica
5. Linha do tempo consolidada e conclusão
""")

# =============================================================================
# SETUP
# =============================================================================
md(r"""
## 0. Configuração e carga dos dados
""")

code(r"""
import warnings
warnings.filterwarnings("ignore")

from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import seaborn as sns
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import RobustScaler

pd.set_option("display.max_columns", 30)
pd.set_option("display.width", 200)
pd.set_option("display.max_rows", 80)

SEED = 42
DADOS = Path("dados")

# Paleta: categórica em ordem fixa + cores de status reservadas para "anômalo".
AZUL, LARANJA, AQUA, AMARELO, MAGENTA, VERDE, VIOLETA = (
    "#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7")
CATEGORICA = [AZUL, LARANJA, AQUA, AMARELO, MAGENTA, VERDE, VIOLETA]
NORMAL, ANOMALO, CINZA = AZUL, "#d03b3b", "#9a9893"

plt.rcParams.update({
    "figure.dpi": 110, "figure.facecolor": "white", "axes.facecolor": "white",
    "axes.spines.top": False, "axes.spines.right": False,
    "axes.edgecolor": "#b5b3ad", "axes.grid": True, "grid.color": "#ecebe7",
    "grid.linewidth": 0.8, "axes.titleweight": "bold", "axes.titlesize": 11,
    "axes.labelsize": 9, "xtick.labelsize": 8, "ytick.labelsize": 8,
    "legend.fontsize": 8, "legend.frameon": False, "lines.linewidth": 1.4,
})
sns.set_palette(CATEGORICA)
HORA = mdates.DateFormatter("%H:%M")


def z_robusto(s: pd.Series) -> pd.Series:
    # Z-score robusto (mediana/MAD): não é "puxado" pelos próprios outliers.
    mad = (s - s.median()).abs().median() * 1.4826
    return (s - s.median()) / (mad if mad > 0 else s.std())


def fora_iqr(s: pd.Series, k: float = 1.5) -> pd.Series:
    q1, q3 = s.quantile([0.25, 0.75])
    return (s < q1 - k * (q3 - q1)) | (s > q3 + k * (q3 - q1))


def episodios(ts: pd.Series, flag: pd.Series, gap: str, minimo: int) -> pd.Series:
    # Agrupa pontos sinalizados próximos no tempo em "episódios" (id); isolados viram NaN.
    t = ts[flag].sort_values()
    grupo = (t.diff() > pd.Timedelta(gap)).cumsum()
    tamanho = grupo.map(grupo.value_counts())
    return grupo.where(tamanho >= minimo).reindex(ts.index)
""")

code(r"""
infra = pd.read_csv(DADOS / "checkpoint_cyber_dataset_A_infra.csv", parse_dates=["timestamp"])
rede = pd.read_csv(DADOS / "checkpoint_cyber_dataset_B_network.csv", parse_dates=["ts"])
auth = pd.read_csv(DADOS / "checkpoint_cyber_dataset_C_auth.csv", parse_dates=["timestamp"])

for nome, df in [("A — infra", infra), ("B — network", rede), ("C — auth", auth)]:
    print(f"{nome:12s} -> {df.shape[0]} registros x {df.shape[1]} colunas | "
          f"nulos: {df.isna().sum().sum()} | linhas duplicadas: {df.duplicated().sum()}")
""")

md(r"""
**Qualidade dos dados:** nenhum dos três datasets tem valores nulos ou linhas duplicadas, e os timestamps são
parseados sem erro. O único tratamento necessário é a conversão de datas e a criação de *features* derivadas
(feita em cada seção). Não removemos nenhum registro: em segurança, o "dado sujo" costuma ser justamente a evidência.
""")

# =============================================================================
# PARTE 1
# =============================================================================
md(r"""
---
# Parte 1 — Exploração dos dados
""")

# ---------------------------------------------------------------- A
md(r"""
## 1.A — Dataset A: métricas de infraestrutura

| Coluna | Tipo | Descrição |
|---|---|---|
| `timestamp` | datetime | instante da coleta (1 amostra/min) |
| `host` | categórica | servidor monitorado (`web-01`, `web-02`, `app-01`, `api-01`, `db-01`) |
| `cpu_pct` | float (%) | uso de CPU |
| `mem_pct` | float (%) | uso de memória |
| `disk_pct` | float (%) | ocupação/uso de disco |
| `net_rx_kbps` | float (kbps) | tráfego de rede recebido |
| `net_tx_kbps` | float (kbps) | tráfego de rede enviado |
| `latency_ms` | float (ms) | latência de resposta do serviço |
""")

code(r"""
METRICAS = ["cpu_pct", "mem_pct", "disk_pct", "net_rx_kbps", "net_tx_kbps", "latency_ms"]
print(infra.dtypes, "\n")
cobertura = infra.groupby("host", sort=False)["timestamp"].agg(["min", "max", "count"])
display(cobertura)
display(infra[METRICAS].describe().T.round(1))
""")

md(r"""
> **Primeira observação estrutural:** os hosts **não são coletados em paralelo** — cada host ocupa um bloco
> contíguo de 200 minutos (web-01 → web-02 → app-01 → api-01 → db-01). Por isso, a série temporal de cada métrica é
> uma sequência de 5 "trechos", e **cada host tem o seu próprio baseline**. Toda comparação estatística a seguir
> é feita **por host**.
""")

code(r"""
display(infra.groupby("host", sort=False)[METRICAS].median().round(1).style
        .background_gradient(cmap="Blues", axis=0).set_caption("Mediana por host"))
""")

code(r"""
fig, eixos = plt.subplots(2, 3, figsize=(14, 6.5))
for ax, m in zip(eixos.flat, METRICAS):
    sns.boxplot(data=infra, x="host", y=m, ax=ax, color="#dbe7f7", linewidth=0.9,
                flierprops=dict(marker="o", markersize=3, markerfacecolor=ANOMALO, markeredgecolor="none"))
    ax.set_title(m); ax.set_xlabel("")
fig.suptitle("Dataset A — distribuição das métricas por host (pontos vermelhos = fora de 1,5×IQR)", fontweight="bold")
fig.tight_layout()
""")

code(r"""
fig, eixos = plt.subplots(len(METRICAS), 1, figsize=(14, 12), sharex=True)
for ax, m in zip(eixos, METRICAS):
    for i, (h, g) in enumerate(infra.groupby("host", sort=False)):
        ax.plot(g["timestamp"], g[m], color=CATEGORICA[i], lw=1, label=h)
    ax.set_ylabel(m)
eixos[0].legend(ncol=5, loc="upper left", bbox_to_anchor=(0, 1.35))
eixos[-1].xaxis.set_major_formatter(HORA)
fig.suptitle("Dataset A — séries temporais (cada cor é um host / bloco de 200 min)", fontweight="bold", y=1.0)
fig.tight_layout()
""")

code(r"""
fig, ax = plt.subplots(figsize=(6.5, 5))
sns.heatmap(infra[METRICAS].corr(method="spearman"), annot=True, fmt=".2f", cmap="RdBu_r",
            vmin=-1, vmax=1, center=0, ax=ax, cbar_kws={"shrink": .7})
ax.set_title("Correlação de Spearman entre métricas (todas as amostras)")
fig.tight_layout()
""")

md(r"""
### O que chamou atenção no Dataset A
- As distribuições são estreitas e unimodais na maior parte do tempo, **mas cada métrica tem uma "cauda" concentrada
  em um único host** — sinal de episódio, não de ruído:
  - `cpu_pct` chega a **96,5 %** em `web-01` (mediana do host: 33 %);
  - `mem_pct` chega a **99,8 %** em `web-02` (mediana: 55 %);
  - `net_rx`/`net_tx` passam de **1.300 / 1.100 kbps** em `app-01` (≈5× a mediana);
  - `disk_pct` salta para **~80 %** em `api-01` (mediana: 53 %);
  - `latency_ms` chega a **264 ms** em `db-01` (mediana: 41 ms).
- Nas séries temporais esses picos aparecem como **platôs de 15–25 minutos**, não como pontos isolados.
- `db-01` tem baseline mais alto em CPU/memória/disco/latência — isso é **perfil do servidor**, não anomalia
  (reforça a necessidade de baseline por host).
- As métricas são praticamente não correlacionadas no agregado, exceto rx↔tx: cada incidente afeta
  **uma dimensão específica**, o que ajuda a diferenciar suas causas.
""")

# ---------------------------------------------------------------- B
md(r"""
## 1.B — Dataset B: conexões de rede (Zeek `conn.log`)

| Coluna | Tipo | Descrição |
|---|---|---|
| `ts` | datetime | início da conexão |
| `id.orig_h` / `id.orig_p` | IP / int | host e porta de **origem** (rede interna 10.0.0.0/24) |
| `id.resp_h` / `id.resp_p` | IP / int | host e porta de **destino** (8 IPs externos) |
| `proto` | categórica | `tcp` / `udp` |
| `duration` | float (s) | duração da conexão |
| `orig_bytes` / `resp_bytes` | int | bytes enviados pela origem / pelo destino |
| `conn_state` | categórica | estado Zeek: `SF` (completa), `S0` (SYN sem resposta), `REJ` (rejeitada), `RSTO` (reset pela origem) |
""")

code(r"""
print(rede.dtypes, "\n")
print("Intervalo entre registros:", rede["ts"].diff().value_counts().to_dict())
print("Origens distintas:", rede["id.orig_h"].nunique(), "| destinos distintos:", rede["id.resp_h"].nunique(),
      "| portas de destino distintas:", rede["id.resp_p"].nunique())
display(rede[["duration", "orig_bytes", "resp_bytes"]].describe(percentiles=[.25, .5, .75, .95, .99]).T.round(2))
""")

code(r"""
fig, eixos = plt.subplots(1, 3, figsize=(15, 3.8))
rede["conn_state"].value_counts().plot.barh(ax=eixos[0], color=AZUL)
eixos[0].set_title("conn_state"); eixos[0].invert_yaxis()
rede["proto"].value_counts().plot.barh(ax=eixos[1], color=AZUL)
eixos[1].set_title("proto"); eixos[1].invert_yaxis()
rede["id.resp_p"].value_counts().plot.bar(ax=eixos[2], color=AZUL)
eixos[2].set_title("porta de destino (id.resp_p)"); eixos[2].tick_params(axis="x", rotation=0)
fig.tight_layout()
""")

code(r"""
fig, eixos = plt.subplots(1, 3, figsize=(15, 3.8))
for ax, c in zip(eixos, ["duration", "orig_bytes", "resp_bytes"]):
    ax.hist(np.log10(rede[c] + 1), bins=50, color=AZUL, edgecolor="white", linewidth=0.4)
    ax.set_title(f"log10({c} + 1)"); ax.set_ylabel("conexões")
fig.suptitle("Dataset B — distribuições em escala log (caudas longas)", fontweight="bold")
fig.tight_layout()
""")

code(r"""
top = rede["id.orig_h"].value_counts()
print("Conexões por origem — percentis:", top.quantile([.5, .9, .99]).to_dict())
display(top.head(8).rename("conexões").to_frame())

fig, ax = plt.subplots(figsize=(14, 3.5))
cores = [ANOMALO if n >= 13 else AZUL for n in top.values]
ax.bar(range(len(top)), top.values, color=cores, width=0.9)
ax.set_title("Conexões por IP de origem (215 origens) — poucas origens concentram volume")
ax.set_xlabel("IPs de origem ordenados"); ax.set_ylabel("conexões"); ax.set_xticks([])
for i, (ip, n) in enumerate(top.head(5).items()):
    ax.annotate(ip, (i, n), xytext=(8, -4), textcoords="offset points", fontsize=8)
fig.tight_layout()
""")

md(r"""
### O que chamou atenção no Dataset B
- `orig_bytes` tem **cauda extremamente longa**: mediana de 546 bytes, mas máximo de **1.054.328 bytes** (≈1.900× a mediana);
  a média (16,5 KB) é quase toda puxada por poucas conexões.
- `duration`: mediana 0,84 s, mas há conexões de **~45 s** — as mais longas são as mesmas de maior `orig_bytes`.
- Tráfego típico de cliente → servidor: **`resp_bytes` > `orig_bytes`** (download). Conexões onde a origem
  *envia* muito mais do que recebe fogem desse padrão.
- A mediana é de ~4 conexões por origem, mas **4 IPs (10.0.0.64, .39, .172, .205) têm 26–30 conexões** cada.
- **31 % das conexões não são `SF`** (S0/REJ/RSTO) — ruído de base alto, então "falha de conexão" sozinha não é
  suficiente como alarme.
- Existem conexões **UDP em portas TCP** (22, 443, 3306…) e portas legadas (23/telnet, 3389/RDP, 135/139/445 SMB)
  para destinos externos.
""")

# ---------------------------------------------------------------- C
md(r"""
## 1.C — Dataset C: eventos de autenticação (Windows Security Log)

| Coluna | Tipo | Descrição |
|---|---|---|
| `timestamp` | datetime | instante do evento (1 evento a cada 30 s) |
| `host` | categórica | servidor onde ocorreu o logon (`db-01`, `app-01`, `app-02`, `filesrv-01`, `web-01`) |
| `source_ip` | IP | origem do logon |
| `username` | categórica | conta (`alice`, `bruno`, `carla`, `diego`, `dba`, `svc_app`, `svc_backup`) |
| `event_id` | int / categórica | **4624** = logon bem-sucedido, **4625** = falha de logon |
| `outcome` | categórica | `Success` / `Failure` |
| `logon_type` | categórica | `Interactive` (console), `Network` (SMB/compartilhamento), `RemoteInteractive` (RDP) |
| `geo` | categórica | geolocalização do IP de origem |
""")

code(r"""
print(auth.dtypes, "\n")
print("Consistência event_id x outcome:")
display(pd.crosstab(auth["event_id"], auth["outcome"]))
auth["interno"] = auth["source_ip"].str.startswith("10.")
auth["pais_br"] = auth["geo"].str.startswith("BR")
print("Taxa global de falha: {:.1%}".format((auth["outcome"] == "Failure").mean()))
""")

code(r"""
fig, eixos = plt.subplots(1, 4, figsize=(16, 3.8))
for ax, c in zip(eixos, ["username", "host", "logon_type", "geo"]):
    tab = pd.crosstab(auth[c], auth["outcome"]).sort_values("Success")
    tab[["Success", "Failure"]].plot.barh(stacked=True, ax=ax, color=[AZUL, ANOMALO], width=0.8,
                                          edgecolor="white", linewidth=1)
    ax.set_title(c); ax.set_ylabel(""); ax.legend(loc="lower right")
fig.suptitle("Dataset C — eventos por dimensão (sucesso x falha)", fontweight="bold")
fig.tight_layout()
""")

code(r"""
por_ip = (auth.groupby("source_ip")
          .agg(geo=("geo", "first"), eventos=("outcome", "size"),
               falhas=("outcome", lambda s: (s == "Failure").sum()),
               usuarios=("username", "nunique"), hosts=("host", "nunique"),
               primeiro=("timestamp", "min"), ultimo=("timestamp", "max"))
          .assign(taxa_falha=lambda d: (d.falhas / d.eventos).round(2))
          .sort_values("taxa_falha", ascending=False))
display(por_ip)
""")

code(r"""
serie = (auth.set_index("timestamp").groupby("outcome").resample("10min").size().unstack(0).fillna(0))
fig, ax = plt.subplots(figsize=(14, 3.8))
ax.bar(serie.index, serie["Success"], width=pd.Timedelta("9min"), color=AZUL, label="Success", align="edge")
ax.bar(serie.index, serie["Failure"], width=pd.Timedelta("9min"), bottom=serie["Success"], color=ANOMALO,
       label="Failure", align="edge")
ax.xaxis.set_major_formatter(HORA); ax.legend(ncol=2, loc="upper left")
ax.set_title("Dataset C — eventos por janela de 10 min: picos de falha em ~11:10, ~14:40 e ~17:35")
ax.set_ylabel("eventos")
fig.tight_layout()
""")

md(r"""
### O que chamou atenção no Dataset C
- `event_id` e `outcome` são **100 % consistentes** (4624 ↔ Success, 4625 ↔ Failure) — sem problema de parsing.
- A taxa de falha global é de 17 %, mas a das **5 origens internas (10.0.0.x) é ~10 %**, enquanto:
  - **185.220.101.1 (NL)** e **198.51.100.42 (US-CA)** têm **100 % de falha**;
  - **91.198.174.12 (DE)** e **203.0.113.88 (US-VA)** misturam falhas com **rajadas de sucesso** em contas sensíveis.
- Dois IPs externos brasileiros (189.45.200.8 / BR-SP e 177.70.90.14 / BR-RJ) se comportam **exatamente como os
  internos** (7 usuários, ~10 % de falha, espalhados no dia) — provavelmente VPN/home-office: **externo ≠ malicioso**.
- `carla` e `dba` concentram as falhas (52 e 45), bem acima dos demais usuários (11–19).
- As falhas não são uniformes no tempo: há **três picos** bem definidos em janelas de 10 minutos.
- Contas de serviço (`svc_backup`, `svc_app`) fazem **logons interativos/RDP** — isso não deveria acontecer em
  nenhuma circunstância (possível configuração incorreta).
""")

# =============================================================================
# PARTE 2
# =============================================================================
md(r"""
---
# Parte 2 — Detecção de anomalias

## 2.0 Estratégia: detecção em camadas

Nenhum método isolado resolve os três domínios. Usamos **quatro camadas complementares** e só consideramos um
achado sólido quando há **concordância entre camadas** ou uma **explicação de domínio** clara:

| Camada | Técnica | Por que usar | Limitação |
|---|---|---|---|
| **1. Estatística robusta** | Z-score robusto (mediana/MAD) e IQR, **por entidade** (host / IP) | Interpretável, fácil de explicar em um alerta; mediana/MAD não são contaminadas pelos próprios outliers (o Z-score clássico com média/desvio é) | Univariado; não vê combinações raras |
| **2. ML não supervisionado** | **Isolation Forest** (e **LOF** como segunda opinião) | Multivariado, não precisa de rótulos, captura combinações raras (ex.: UDP + porta 53 + muitos bytes) | Menos explicável; exige escolher `contamination` |
| **3. Regras de domínio** | Assinaturas comportamentais (varredura, força bruta, exfiltração, tunelamento, *password spraying*, conta de serviço interativa) | Codifica conhecimento de segurança; detecta ataques "discretos" que **não são outliers numéricos** | Só pega o que já se conhece |
| **4. Persistência temporal** | Agrupamento em **episódios** (pontos anômalos consecutivos) e agregação por **janela de tempo** | Um incidente real dura minutos; um pico isolado de 1 minuto é ruído. Reduz falso positivo | Atrasa o alerta em alguns minutos |

> **Por que não só "o maior outlier"?** No Dataset C, por exemplo, uma rajada de **logons bem-sucedidos** da conta
> `dba` vindos da Alemanha não é extrema em nenhuma coluna numérica — só aparece com contexto (geo, histórico do IP,
> tipo de logon, privilégio da conta). Por isso as regras de domínio são uma camada obrigatória.
""")

# ---------------------------------------------------------------- 2.A
md(r"""
## 2.A — Detecção no Dataset A (infra)

1. **Z-score robusto por host** em cada métrica; ponto é anômalo se `|z| > 4` em alguma métrica.
2. **IQR por host** (`k = 3`, "outlier extremo") como checagem cruzada.
3. **Isolation Forest** sobre as 6 métricas **padronizadas por host** (RobustScaler dentro de cada host), `contamination = 0,10`.
4. **Episódios:** pontos sinalizados a ≤ 5 min um do outro formam um episódio; exige ≥ 5 minutos.
""")

code(r"""
zA = infra.groupby("host")[METRICAS].transform(z_robusto)
infra["z_max"] = zA.abs().max(axis=1)
infra["metrica_dominante"] = zA.abs().idxmax(axis=1)
infra["flag_z"] = infra["z_max"] > 4
infra["flag_iqr"] = infra.groupby("host")[METRICAS].transform(lambda s: fora_iqr(s, 3)).any(axis=1)

XA = infra.groupby("host")[METRICAS].transform(
    lambda s: RobustScaler().fit_transform(s.to_frame()).ravel())
iso_A = IsolationForest(n_estimators=300, contamination=0.10, random_state=SEED).fit(XA)
infra["score_if"] = -iso_A.score_samples(XA)
infra["flag_if"] = iso_A.predict(XA) == -1

resumo = pd.DataFrame({m: [infra[m].sum()] for m in ["flag_z", "flag_iqr", "flag_if"]}, index=["pontos sinalizados"])
display(resumo)
print("Concordância Z-robusto x Isolation Forest (Jaccard): {:.2f}".format(
    (infra.flag_z & infra.flag_if).sum() / (infra.flag_z | infra.flag_if).sum()))
display(pd.crosstab(infra["flag_z"], infra["flag_if"], rownames=["Z robusto"], colnames=["Isolation Forest"]))
""")

code(r"""
infra["flag"] = infra["flag_z"] | (infra["flag_if"] & infra["flag_iqr"])
infra["episodio"] = episodios(infra["timestamp"], infra["flag"], gap="5min", minimo=5)

ep_A = (infra.dropna(subset=["episodio"]).groupby("episodio")
        .agg(host=("host", "first"), inicio=("timestamp", "min"), fim=("timestamp", "max"),
             minutos=("timestamp", "size"), metrica=("metrica_dominante", lambda s: s.mode()[0]),
             z_max=("z_max", "max"), score_if_medio=("score_if", "mean"))
        .reset_index(drop=True))
# métricas afetadas = |z| mediano > 3 durante o episódio (um incidente pode mexer em mais de uma)
ep_A["metricas_afetadas"] = [
    ", ".join(m for m in METRICAS if zA.loc[(infra.host == r.host) & infra.timestamp.between(r.inicio, r.fim), m]
              .abs().median() > 3) for r in ep_A.itertuples()]
ep_A.index = [f"A{i+1}" for i in range(len(ep_A))]
pico = {r.Index: infra.loc[(infra.host == r.host) & infra.timestamp.between(r.inicio, r.fim), r.metrica].max()
        for r in ep_A.itertuples()}
base = infra.groupby("host")[METRICAS].median()
ep_A["pico"] = pd.Series(pico)
ep_A["mediana_host"] = [base.loc[r.host, r.metrica] for r in ep_A.itertuples()]
ep_A["x_mediana"] = (ep_A["pico"] / ep_A["mediana_host"]).round(1)
print("Pontos sinalizados fora de episódios (descartados como ruído):",
      int((infra.flag & infra.episodio.isna()).sum()))
print("Pontos que SÓ o Isolation Forest sinalizou e ficaram fora dos episódios:",
      int((infra.flag_if & ~infra.flag_z & infra.episodio.isna()).sum()))
display(ep_A.round(2))
""")

code(r"""
fig, eixos = plt.subplots(len(METRICAS), 1, figsize=(14, 12), sharex=True)
for ax, m in zip(eixos, METRICAS):
    ax.plot(infra["timestamp"], infra[m], color=NORMAL, lw=0.9, alpha=0.8)
    sel = infra["episodio"].notna() & (zA[m].abs() > 4)
    ax.scatter(infra.loc[sel, "timestamp"], infra.loc[sel, m], color=ANOMALO, s=10, zorder=3)
    ax.set_ylabel(m)
for r in ep_A.itertuples():
    for ax in eixos:
        ax.axvspan(r.inicio, r.fim, color=ANOMALO, alpha=0.08, lw=0)
    eixos[0].annotate(f"{r.Index}\n{r.host}", (r.inicio, eixos[0].get_ylim()[1]), fontsize=8,
                      va="top", ha="left", color="#7a1f1f")
eixos[-1].xaxis.set_major_formatter(HORA)
fig.suptitle("Dataset A — episódios anômalos (faixas) e pontos com |z robusto| > 4 em vermelho", fontweight="bold")
fig.tight_layout()
""")

md(r"""
**Resultado A:** as três técnicas convergem (Jaccard Z-robusto × Isolation Forest ≈ 0,91) para **5 episódios**,
um por host, cada um afetando **uma dimensão específica** durante 17–26 minutos. Os poucos pontos que só o Isolation
Forest sinalizou são isolados e caem fora dos episódios — a regra de persistência os descarta como ruído.
""")

# ---------------------------------------------------------------- 2.B
md(r"""
## 2.B — Detecção no Dataset B (rede)

Duas visões complementares:
1. **Por conexão** — Isolation Forest e LOF sobre *features* derivadas:
   `log(orig_bytes)`, `log(resp_bytes)`, `log(duration)`, razão de upload `orig/(orig+resp)`, falha de conexão,
   UDP, raridade da porta.
2. **Por IP de origem** (comportamento agregado) — volume, portas/destinos distintos, taxa de falha, bytes enviados,
   bytes em DNS; Z-score robusto + regras de domínio:

| Regra | Condição | Mapeia para |
|---|---|---|
| **R-SCAN** | ≥ 10 portas de destino distintas **e** ≥ 70 % das conexões falhas (S0/REJ/RSTO) | varredura de portas (MITRE T1046) |
| **R-BRUTE** | ≥ 10 conexões à mesma porta de login (22/23/3389) no mesmo destino **e** ≥ 70 % falhas ou sessões curtas | força bruta (T1110) |
| **R-EXFIL** | `orig_bytes` total > 1 MB de uma origem para **um mesmo destino externo** **e** razão de upload > 0,9 | exfiltração (T1041/T1048) |
| **R-DNS** | ≥ 5 requisições DNS (porta 53) com `orig_bytes` acima de mediana + 3·MAD (z robusto > 3) de todas as requisições DNS | tunelamento DNS (T1071.004) |
""")

code(r"""
FALHA = ["S0", "REJ", "RSTO"]
rede["falhou"] = rede["conn_state"].isin(FALHA).astype(int)
rede["udp"] = (rede["proto"] == "udp").astype(int)
rede["razao_upload"] = rede["orig_bytes"] / (rede["orig_bytes"] + rede["resp_bytes"]).clip(lower=1)
freq_porta = rede["id.resp_p"].map(rede["id.resp_p"].value_counts(normalize=True))
FEAT_B = pd.DataFrame({
    "log_orig": np.log1p(rede["orig_bytes"]), "log_resp": np.log1p(rede["resp_bytes"]),
    "log_dur": np.log1p(rede["duration"]), "razao_upload": rede["razao_upload"],
    "falhou": rede["falhou"], "udp": rede["udp"], "raridade_porta": -np.log(freq_porta)})
XB = RobustScaler().fit_transform(FEAT_B)

iso_B = IsolationForest(n_estimators=300, contamination=0.05, random_state=SEED).fit(XB)
rede["score_if"] = -iso_B.score_samples(XB)
rede["flag_if"] = iso_B.predict(XB) == -1
lof = LocalOutlierFactor(n_neighbors=30, contamination=0.05)
rede["flag_lof"] = lof.fit_predict(XB) == -1
rede["score_lof"] = -lof.negative_outlier_factor_

print("Isolation Forest:", rede.flag_if.sum(), "| LOF:", rede.flag_lof.sum(),
      "| ambos:", (rede.flag_if & rede.flag_lof).sum())
display(rede.sort_values("score_if", ascending=False)
        .head(12)[["ts", "id.orig_h", "id.resp_h", "id.resp_p", "proto", "duration", "orig_bytes",
                   "resp_bytes", "conn_state", "score_if", "flag_lof"]].round(3))
print("\nOrigens mais frequentes entre as conexões sinalizadas pelo Isolation Forest:")
display(rede.loc[rede.flag_if, "id.orig_h"].value_counts().head(6).to_frame("conexões sinalizadas"))
""")

code(r"""
# Limiar DNS robusto: z-robusto > 3 (mediana + 3·MAD) sobre TODAS as requisições DNS — não depende de saber quem é o suspeito.
bytes_dns = rede.loc[rede["id.resp_p"] == 53, "orig_bytes"]
limiar_dns = float(bytes_dns.median() + 3 * 1.4826 * (bytes_dns - bytes_dns.median()).abs().median())

por_origem = (rede.groupby("id.orig_h")
              .agg(conexoes=("ts", "size"), inicio=("ts", "min"), fim=("ts", "max"),
                   portas_distintas=("id.resp_p", "nunique"), destinos_distintos=("id.resp_h", "nunique"),
                   taxa_falha=("falhou", "mean"), orig_bytes_total=("orig_bytes", "sum"),
                   razao_upload=("razao_upload", "mean"),
                   dns_grande=("orig_bytes", lambda s: ((rede.loc[s.index, "id.resp_p"] == 53) & (s > limiar_dns)).sum()),
                   conn_login=("id.resp_p", lambda s: s.isin([22, 23, 3389]).sum()),
                   conexoes_if=("flag_if", "sum")))
for c in ["conexoes", "portas_distintas", "orig_bytes_total", "dns_grande", "conn_login"]:
    por_origem[f"z_{c}"] = z_robusto(np.log1p(por_origem[c]))

alvo_login = rede[rede["id.resp_p"].isin([22, 23, 3389])].groupby(["id.orig_h", "id.resp_h", "id.resp_p"]).agg(
    tentativas=("ts", "size"), falhas=("falhou", "mean"), dur_media=("duration", "mean"))
brute = alvo_login[(alvo_login.tentativas >= 10) & ((alvo_login.falhas >= 0.7) | (alvo_login.dur_media < 0.5))]

# Exfiltração é avaliada por PAR origem→destino (um host pode ter tráfego normal para outros destinos)
par = rede.groupby(["id.orig_h", "id.resp_h"]).agg(enviados=("orig_bytes", "sum"), recebidos=("resp_bytes", "sum"))
par["razao_upload"] = par.enviados / (par.enviados + par.recebidos)
exfil = par[(par.enviados > 1e6) & (par.razao_upload > 0.9)]

regras = pd.DataFrame(index=por_origem.index)
regras["R-SCAN"] = (por_origem.portas_distintas >= 10) & (por_origem.taxa_falha >= 0.7)
regras["R-BRUTE"] = regras.index.isin(brute.index.get_level_values(0))
regras["R-EXFIL"] = regras.index.isin(exfil.index.get_level_values(0))
regras["R-DNS"] = por_origem.dns_grande >= 5
suspeitos_B = por_origem[regras.any(axis=1)].join(regras)
print(f"Limiar robusto do tamanho de requisição DNS (mediana + 3·MAD): {limiar_dns:,.0f} bytes")
display(suspeitos_B.drop(columns=[c for c in suspeitos_B if c.startswith("z_")]).round(2))
print("Alvos de força bruta:"); display(brute.round(2))
print("Pares com exfiltração:"); display(exfil.round(3))
""")

code(r"""
display(por_origem.loc[suspeitos_B.index, ["conexoes", "conexoes_if"]]
        .rename(columns={"conexoes_if": "sinalizadas pelo Isolation Forest"}))
fig, eixos = plt.subplots(1, 2, figsize=(15, 5))
ax = eixos[0]
cor = np.where(rede["flag_if"], ANOMALO, NORMAL)
ax.scatter(rede["duration"], rede["orig_bytes"], c=cor, s=np.where(rede["flag_if"], 18, 8), alpha=0.7,
           edgecolor="white", linewidth=0.3)
ax.set_xscale("log"); ax.set_yscale("log")
ax.set_xlabel("duration (s, log)"); ax.set_ylabel("orig_bytes (log)")
ax.set_title("Por conexão — Isolation Forest (vermelho = anômala)")
ax.annotate("10.0.0.172 → 203.0.113.91:443\n~1 MB por conexão", (20, 7e5), xytext=(0.03, 2e5),
            fontsize=8, arrowprops=dict(arrowstyle="-", color="#555"))

ax = eixos[1]
cores_regras = {"R-SCAN": AMARELO, "R-BRUTE": VIOLETA, "R-EXFIL": ANOMALO, "R-DNS": AQUA}
ax.scatter(por_origem["portas_distintas"], por_origem["taxa_falha"], s=np.clip(por_origem.conexoes * 6, 10, 400),
           color="#c9d9ef", edgecolor=NORMAL, linewidth=0.5)
for ip, r in suspeitos_B.iterrows():
    regra = [k for k in cores_regras if r[k]][0]
    ax.scatter(r.portas_distintas, r.taxa_falha, s=max(r.conexoes * 6, 10), color=cores_regras[regra],
               edgecolor="white", linewidth=1.5, zorder=3)
    ax.annotate(f"{ip}\n{regra}", (r.portas_distintas, r.taxa_falha), xytext=(8, 0), textcoords="offset points",
                fontsize=8, va="center")
ax.set_xlabel("portas de destino distintas"); ax.set_ylabel("taxa de falha de conexão")
ax.set_title("Por IP de origem (tamanho = nº de conexões)")
fig.tight_layout()
""")

md(r"""
**Resultado B:** as regras isolam **4 IPs internos**, cada um com um padrão diferente, e nenhum outro IP.
O Isolation Forest, sem saber nada de segurança, concentra suas 50 conexões sinalizadas quase todas nesses mesmos hosts:
pega **as 21 conexões de exfiltração** (volume e duração extremos) e **a maior parte do scan** (UDP em porta TCP,
portas raras, falha) — mas só **parte do tunelamento DNS** e **nenhuma** tentativa da força bruta SSH, porque cada conexão
isolada desses ataques parece normal. Só a **agregação por origem** revela o padrão completo — por isso combinamos as camadas.
""")

# ---------------------------------------------------------------- 2.C
md(r"""
## 2.C — Detecção no Dataset C (autenticação)

Eventos de autenticação são **categóricos**; a unidade de análise útil é o **IP de origem em uma janela de 15 min**.
Para cada janela calculamos: eventos, falhas, taxa de falha, usuários distintos, hosts distintos, % RDP,
maior **sequência consecutiva** de eventos do mesmo IP (automação), se é externo/estrangeiro e se envolve conta
privilegiada (`dba`) ou de serviço (`svc_*`).

- **Isolation Forest** sobre essas janelas.
- **Regras de domínio** — avaliadas sobre **rajadas** (eventos da mesma chave com intervalo ≤ 5 min), o que equivale a uma
  janela deslizante e evita que um ataque seja "cortado ao meio" por uma janela fixa:

| Regra | Condição | Mapeia para |
|---|---|---|
| **R-BF** | ≥ 10 falhas do mesmo IP contra a mesma conta na mesma rajada | força bruta (T1110.001) |
| **R-SPRAY-DIST** | ≥ 10 falhas contra a **mesma conta** vindas de ≥ 3 IPs externos na mesma rajada | ataque distribuído / botnet (T1110.003) |
| **R-SPRAY** | ≥ 10 falhas de um IP contra ≥ 3 contas na mesma rajada | *password spraying* (T1110.003) |
| **R-SVC-INT** | conta de serviço com logon `RemoteInteractive`/`Interactive` vindo de IP externo | uso indevido de conta de serviço (T1078) |
| **R-PRIV-GEO** | logon **bem-sucedido** de conta privilegiada de país fora do BR, de IP que **já falhou antes** | conta válida comprometida (T1078) |
""")

code(r"""
auth = auth.sort_values("timestamp").reset_index(drop=True)
auth["falha"] = (auth["outcome"] == "Failure").astype(int)
auth["rdp"] = (auth["logon_type"] == "RemoteInteractive").astype(int)
auth["servico"] = auth["username"].str.startswith("svc_")
auth["privilegiada"] = auth["username"].eq("dba")
# sequência consecutiva: quantos eventos seguidos vieram do mesmo IP
auth["run_id"] = (auth["source_ip"] != auth["source_ip"].shift()).cumsum()
auth["run_len"] = auth.groupby("run_id")["run_id"].transform("size")
auth["janela"] = auth["timestamp"].dt.floor("15min")

jan = (auth.groupby(["source_ip", "janela"])
       .agg(geo=("geo", "first"), interno=("interno", "first"), eventos=("falha", "size"),
            falhas=("falha", "sum"), usuarios=("username", "nunique"), hosts=("host", "nunique"),
            pct_rdp=("rdp", "mean"), maior_sequencia=("run_len", "max"),
            servico=("servico", "sum"), privilegiada=("privilegiada", "sum"))
       .reset_index())
jan["taxa_falha"] = jan.falhas / jan.eventos
jan["estrangeiro"] = ~jan["geo"].str.startswith("BR")

FEAT_C = ["eventos", "falhas", "taxa_falha", "usuarios", "hosts", "pct_rdp", "maior_sequencia"]
iso_C = IsolationForest(n_estimators=300, contamination=0.05, random_state=SEED).fit(jan[FEAT_C])
jan["score_if"] = -iso_C.score_samples(jan[FEAT_C])
jan["flag_if"] = iso_C.predict(jan[FEAT_C]) == -1
display(jan.sort_values("score_if", ascending=False).head(12).round(2))
""")

code(r"""
def rajadas(df, chaves, gap="5min"):
    # Sessões de eventos da mesma chave com intervalo <= gap (janela deslizante, não presa a :00/:15/:30/:45).
    df = df.sort_values("timestamp")
    novo = df.groupby(chaves)["timestamp"].diff().gt(pd.Timedelta(gap)).astype(int)
    return df.assign(rajada=novo.groupby([df[c] for c in chaves]).cumsum()).groupby(chaves + ["rajada"])


achados = []
falhas = auth[auth.falha == 1]
# R-BF: mesmo IP + mesma conta
for (ip, user, _), g in rajadas(falhas, ["source_ip", "username"]):
    if len(g) >= 10:
        achados.append(("R-BF", ip, user, g.timestamp.min(), g.timestamp.max(), len(g)))
# R-SPRAY-DIST: mesma conta, muitos IPs externos
for (user, _), g in rajadas(falhas[~falhas.interno], ["username"]):
    if len(g) >= 10 and g.source_ip.nunique() >= 3:
        achados.append(("R-SPRAY-DIST", ", ".join(sorted(g.source_ip.unique())), user,
                        g.timestamp.min(), g.timestamp.max(), len(g)))
# R-SPRAY: um IP, muitas contas
for (ip, _), g in rajadas(falhas, ["source_ip"]):
    if len(g) >= 10 and g.username.nunique() >= 3:
        achados.append(("R-SPRAY", ip, ", ".join(sorted(g.username.unique())),
                        g.timestamp.min(), g.timestamp.max(), len(g)))
# R-SVC-INT
g = auth[auth.servico & ~auth.interno & ~auth.pais_br & auth.logon_type.isin(["RemoteInteractive", "Interactive"])]
for (ip, user), gg in g.groupby(["source_ip", "username"]):
    achados.append(("R-SVC-INT", ip, user, gg.timestamp.min(), gg.timestamp.max(), len(gg)))
# R-PRIV-GEO: sucesso privilegiado estrangeiro de IP com falha anterior
primeira_falha = auth[auth.falha == 1].groupby("source_ip")["timestamp"].min()
g = auth[(auth.outcome == "Success") & auth.privilegiada & ~auth.pais_br]
g = g[g.source_ip.map(primeira_falha).lt(g.timestamp)]
for (ip, user), gg in g.groupby(["source_ip", "username"]):
    achados.append(("R-PRIV-GEO", ip, user, gg.timestamp.min(), gg.timestamp.max(), len(gg)))

alertas_C = (pd.DataFrame(achados, columns=["regra", "origem", "conta(s)", "inicio", "fim", "eventos"])
             .sort_values("inicio").reset_index(drop=True))
display(alertas_C)
""")

code(r"""
fig, ax = plt.subplots(figsize=(14, 4.8))
ips = por_ip.sort_values("primeiro").index.tolist()
ypos = {ip: i for i, ip in enumerate(ips)}
ok = auth[auth.outcome == "Success"]; nok = auth[auth.outcome == "Failure"]
ax.scatter(ok.timestamp, ok.source_ip.map(ypos), marker="|", s=60, color=NORMAL, lw=1.2, label="Success (4624)")
ax.scatter(nok.timestamp, nok.source_ip.map(ypos), marker="x", s=18, color=ANOMALO, lw=1.1, label="Failure (4625)")
for r in alertas_C.itertuples():
    for ip in r.origem.split(", "):
        ax.add_patch(plt.Rectangle((mdates.date2num(r.inicio - pd.Timedelta("1min")), ypos[ip] - 0.4),
                                   (r.fim - r.inicio + pd.Timedelta("2min")) / pd.Timedelta("1D"), 0.8,
                                   fill=False, edgecolor="#333", lw=1, ls="--"))
ax.set_yticks(range(len(ips)))
ax.set_yticklabels([f"{ip} ({por_ip.loc[ip, 'geo']})" for ip in ips])
ax.xaxis.set_major_formatter(HORA); ax.grid(axis="y", visible=False)
ax.legend(ncol=2, loc="upper right", bbox_to_anchor=(1, -0.08))
ax.set_title("Dataset C — linha do tempo por IP de origem (caixas tracejadas = regras disparadas)")
fig.tight_layout()
""")

md(r"""
**Resultado C:** 6 alertas de regra (o *spraying* das 17:35 também dispara R-BF porque insiste 10× na conta `bruno`),
todos originados de **4 IPs estrangeiros**; os IPs brasileiros externos
(provável VPN) e os internos **não** disparam nenhuma regra. O Isolation Forest dá os maiores scores exatamente às
janelas desses 4 IPs (sequências consecutivas longas + taxa de falha 100 % ou 0 %), **mas também sinaliza algumas
janelas internas/BR** (ex.: `10.0.0.32` com 7 contas em 15 min, ou janelas com 1 único evento de falha) — são
combinações raras, porém **benignas**. É o exemplo clássico de "anomalia estatística ≠ ataque": o ML serve para
priorizar, e as regras de domínio para confirmar.
""")

md(r"""
## 2.D — Comparação dos métodos (o que cada camada encontrou)
""")

code(r"""
comparacao = pd.DataFrame([
    ["A", "5 episódios (CPU, memória, rede, disco, latência)", "sim (5/5)", "sim (5/5, + pontos isolados)", "persistência", "todas as camadas"],
    ["B", "Exfiltração 10.0.0.172", "sim (orig_bytes)", "sim (top scores)", "R-EXFIL", "todas as camadas"],
    ["B", "Tunelamento DNS 10.0.0.205", "sim (dns_grande)", "parcial (poucas conexões)", "R-DNS", "estatística + regra"],
    ["B", "Varredura 10.0.0.64", "sim (portas distintas)", "sim (maioria das conexões)", "R-SCAN", "todas as camadas"],
    ["B", "Força bruta SSH 10.0.0.39", "parcial (volume na porta 22)", "não", "R-BRUTE", "só agregado + regra"],
    ["C", "Força bruta dba@db-01", "n/a", "sim", "R-BF", "IF + regra"],
    ["C", "Spray distribuído em carla", "n/a", "parcial (por IP a janela é pequena)", "R-SPRAY-DIST", "principalmente regra"],
    ["C", "svc_backup via RDP dos EUA", "n/a", "sim (sequência longa)", "R-SVC-INT", "IF + regra"],
    ["C", "dba com sucesso da Alemanha", "n/a", "sim (sequência longa)", "R-PRIV-GEO", "IF + regra + contexto"],
    ["C", "Spray multi-conta 198.51.100.42", "n/a", "sim", "R-SPRAY", "IF + regra"],
], columns=["dataset", "achado", "estatística robusta", "Isolation Forest / LOF", "regra", "detectado por"])
display(comparacao)
""")

md(r"""
**Leitura:** os métodos estatísticos/ML são ótimos para **anomalias de volume** (A, exfiltração, DNS), mas ataques
de **baixo volume e alta cadência** (scan, força bruta, spraying) e o **uso de credencial válida** só aparecem com
agregação correta + conhecimento de domínio. A combinação reduz tanto falsos negativos quanto falsos positivos.
""")

# =============================================================================
# PARTE 3
# =============================================================================
md(r"""
---
# Parte 3 — Investigação

Selecionamos **6 situações**, cobrindo os três datasets e os dois lados (ITOps e Segurança).
Para cada uma: **Evidência → Motivo → Hipótese**.
""")

# ---------------------------------------------------------------- S1
md(r"""
## Situação 1 — Rede: exfiltração de ~15 MB de `10.0.0.172` para `203.0.113.91:443` (Dataset B)
### Evidência
""")

code(r"""
ex = rede[rede["id.orig_h"] == "10.0.0.172"].copy()
bloco = ex[ex["orig_bytes"] > 1e5]
display(bloco[["ts", "id.orig_h", "id.resp_h", "id.resp_p", "proto", "duration", "orig_bytes", "resp_bytes",
               "conn_state", "razao_upload", "score_if"]].round(3))
normal = rede[rede["id.orig_h"] != "10.0.0.172"]
print(f"Conexões do bloco: {len(bloco)} em {(bloco.ts.max()-bloco.ts.min())} | "
      f"total enviado: {bloco.orig_bytes.sum()/1e6:.1f} MB | recebido: {bloco.resp_bytes.sum()/1e3:.1f} KB")
print(f"orig_bytes mediano no bloco: {bloco.orig_bytes.median():,.0f} B  vs  resto da rede: {normal.orig_bytes.median():,.0f} B "
      f"({bloco.orig_bytes.median()/normal.orig_bytes.median():,.0f}x)")
print(f"Z-robusto (log) do orig_bytes mediano do bloco: {z_robusto(np.log1p(rede.orig_bytes)).loc[bloco.index].median():.1f}")
print(f"Todas as outras conexões de 10.0.0.172: {len(ex)-len(bloco)} (orig_bytes máx = {ex.drop(bloco.index).orig_bytes.max()})")
""")

code(r"""
fig, eixos = plt.subplots(1, 2, figsize=(15, 4))
ax = eixos[0]
mb = rede.set_index("ts")["orig_bytes"].resample("5min").sum() / 1e6
ax.bar(mb.index, mb.values, width=pd.Timedelta("4.5min"), align="edge",
       color=[ANOMALO if v > 1 else NORMAL for v in mb.values])
ax.xaxis.set_major_formatter(HORA); ax.set_ylabel("MB enviados (upload)")
ax.set_title("Upload total da rede a cada 5 min")
ax = eixos[1]
ax.scatter(normal.resp_bytes, normal.orig_bytes, s=8, color=NORMAL, alpha=0.5, label="demais conexões")
ax.scatter(bloco.resp_bytes, bloco.orig_bytes, s=25, color=ANOMALO, label="10.0.0.172 → 203.0.113.91")
ax.plot([1, 2e6], [1, 2e6], color=CINZA, ls="--", lw=1); ax.text(3e3, 5e3, "upload = download", fontsize=8, color=CINZA)
ax.set_xscale("symlog"); ax.set_yscale("log"); ax.set_xlabel("resp_bytes (download)"); ax.set_ylabel("orig_bytes (upload)")
ax.legend(loc="lower right"); ax.set_title("Assimetria upload x download")
fig.tight_layout()
""")

md(r"""
### Motivo
- 21 conexões consecutivas (11:30–11:37) com **~0,3–1 MB enviados cada**, totalizando **~15,8 MB**, enquanto a
  mediana da rede é 546 B — ≈ **1.400×** maior; são as 21 conexões de maior `orig_bytes` **e** de maior duração do dataset.
- **Razão de upload > 0,99**: o host interno manda dados e quase não recebe nada — o inverso do padrão cliente/servidor.
- Destino **único e externo**, porta 443 (tráfego cifrado, se mistura com HTTPS legítimo), sessões longas (15–45 s).
- Antes e depois dessa janela, o mesmo host tem comportamento totalmente normal (conexões de centenas de bytes).

### Hipótese
**Exfiltração de dados** via HTTPS para servidor controlado externamente (ou upload para armazenamento em nuvem não
sancionado). Hipóteses alternativas a descartar: backup legítimo *off-site* mal agendado (horário comercial, destino
não cadastrado) ou sincronização de ferramenta SaaS. Classificação: **comportamento incomum de rede / possível
vazamento de dados**.
""")

# ---------------------------------------------------------------- S2
md(r"""
## Situação 2 — Rede: tunelamento DNS a partir de `10.0.0.205` (Dataset B)
### Evidência
""")

code(r"""
d205 = rede[(rede["id.orig_h"] == "10.0.0.205") & (rede["id.resp_p"] == 53)]
dns_normal = rede[(rede["id.resp_p"] == 53) & (rede["id.orig_h"] != "10.0.0.205")]
display(d205[["ts", "id.resp_h", "id.resp_p", "proto", "duration", "orig_bytes", "resp_bytes", "conn_state", "score_if"]].round(3))
cmp_dns = pd.DataFrame({"DNS demais hosts": dns_normal.orig_bytes.describe(), "DNS 10.0.0.205": d205.orig_bytes.describe()}).T
display(cmp_dns[["count", "mean", "50%", "max"]].round(0))
print(f"Resolvedores distintos usados por 10.0.0.205 em 7 min: {d205['id.resp_h'].nunique()}")
""")

code(r"""
fig, ax = plt.subplots(figsize=(10, 3.6))
bins = np.logspace(1.3, 4, 40)
ax.hist(dns_normal.orig_bytes, bins=bins, color=NORMAL, alpha=0.85, label="consultas DNS (demais hosts)")
ax.hist(d205.orig_bytes, bins=bins, color=ANOMALO, alpha=0.9, label="10.0.0.205")
ax.axvline(limiar_dns, color=CINZA, ls="--", lw=1)
ax.text(limiar_dns * 1.05, ax.get_ylim()[1] * 0.85, f"limiar R-DNS ≈ {limiar_dns:,.0f} B", fontsize=8, color="#555")
ax.set_xscale("log"); ax.set_xlabel("orig_bytes (log)"); ax.set_ylabel("conexões"); ax.legend()
ax.set_title("Tamanho das requisições DNS: 10.0.0.205 envia ~7× mais que o normal, em rajada")
fig.tight_layout()
""")

md(r"""
### Motivo
- As requisições DNS dos demais hosts têm mediana de **~590 B** (máx. 2,3 KB, 68 conexões espalhadas em 6 horas). As 21
  requisições de `10.0.0.205` têm mediana de **~3,9 KB** (até **6,4 KB**) — ~7× o normal e acima de qualquer consulta legítima
  do período; payloads DNS grandes são o sinal clássico de dados codificados em subdomínios/registros TXT.
- **Volume concentrado:** 21 requisições DNS em 7 min (**14:04–14:11, uma a cada 22 s**) — um único host gerou quase um quarto
  de todo o DNS do dia, rotacionando entre **7 servidores DNS externos** (um host corporativo deveria usar o resolvedor interno).
- Direção invertida: `orig_bytes` ≫ `resp_bytes` (DNS normal recebe mais do que envia).

### Hipótese
**Canal encoberto / exfiltração por tunelamento DNS** (ferramentas como iodine/dnscat2), ou *beaconing* de malware usando
DNS como C2. Alternativa benigna a verificar: agente de segurança/telemetria que usa DNS TXT (raro com esse volume).
Classificação: **atividade automatizada suspeita + comportamento incomum de rede**.
""")

# ---------------------------------------------------------------- S3
md(r"""
## Situação 3 — Rede: reconhecimento (`10.0.0.64`) e força bruta SSH (`10.0.0.39`) (Dataset B)
### Evidência
""")

code(r"""
scan = rede[(rede["id.orig_h"] == "10.0.0.64") & (rede.ts < "2026-08-20 11:00")]
ssh = rede[(rede["id.orig_h"] == "10.0.0.39") & (rede["id.resp_p"] == 22)]
resumo_s3 = pd.DataFrame({
    "10.0.0.64 (scan)": [len(scan), f"{scan.ts.min():%H:%M:%S}–{scan.ts.max():%H:%M:%S}", scan["id.resp_p"].nunique(),
                         scan["id.resp_h"].nunique(), f"{scan.falhou.mean():.0%}", scan.duration.median(), scan.orig_bytes.median()],
    "10.0.0.39 (SSH)": [len(ssh), f"{ssh.ts.min():%H:%M:%S}–{ssh.ts.max():%H:%M:%S}", ssh["id.resp_p"].nunique(),
                        ssh["id.resp_h"].nunique(), f"{ssh.falhou.mean():.0%}", ssh.duration.median(), ssh.orig_bytes.median()],
    "rede (referência)": [len(rede), "09:00–15:06", "-", "-", f"{rede.falhou.mean():.0%}", rede.duration.median(), rede.orig_bytes.median()],
}, index=["conexões", "janela", "portas distintas", "destinos distintos", "taxa de falha", "duração mediana (s)",
          "orig_bytes mediano"])
display(resumo_s3)
print("Portas sondadas por 10.0.0.64:", sorted(int(p) for p in scan["id.resp_p"].unique()))
""")

code(r"""
fig, eixos = plt.subplots(1, 2, figsize=(15, 4))
ax = eixos[0]
cmap_estado = {"SF": NORMAL, "S0": AMARELO, "REJ": ANOMALO, "RSTO": VIOLETA}
for est, g in scan.groupby("conn_state"):
    ax.scatter(g.ts, g["id.resp_p"].astype(str), color=cmap_estado[est], s=30, label=est)
ax.xaxis.set_major_formatter(HORA); ax.set_title("10.0.0.64 — 1 porta diferente a cada 22 s, 0% sucesso")
ax.set_ylabel("porta de destino"); ax.legend(ncol=4, loc="upper right", bbox_to_anchor=(1, -0.1))
ax = eixos[1]
serie_ssh = rede[rede["id.resp_p"] == 22].set_index("ts").resample("5min")["falhou"].agg(["size", "sum"])
ax.bar(serie_ssh.index, serie_ssh["size"] - serie_ssh["sum"], width=pd.Timedelta("4.5min"), align="edge", color=NORMAL, label="SSH ok")
ax.bar(serie_ssh.index, serie_ssh["sum"], bottom=serie_ssh["size"] - serie_ssh["sum"], width=pd.Timedelta("4.5min"),
       align="edge", color=ANOMALO, label="SSH falho")
ax.xaxis.set_major_formatter(HORA); ax.legend(); ax.set_ylabel("conexões porta 22 / 5 min")
ax.set_title("Porta 22 na rede toda — rajada 12:52–13:02 = 10.0.0.39 → 70.73.79.152")
fig.tight_layout()
""")

md(r"""
### Motivo
- **10.0.0.64:** 29 conexões em 10 min para **11 portas distintas** (FTP, SSH, Telnet, SMTP, HTTP/S, RPC, NetBIOS, SMB,
  RDP, 8080) em **7 destinos**, **100 % sem sucesso** (S0/REJ/RSTO), conexões de ~0,1 s com < 130 B, várias em **UDP para
  portas TCP** — assinatura clássica de varredura. O anômalo é o **conjunto**: em volume, cada conexão é minúscula.
- **10.0.0.39:** 26 tentativas SSH em 10 min contra **um único destino** (`70.73.79.152:22`), **100 % falhas/reset**,
  sessões < 0,5 s e poucos bytes — o padrão de "tentar senha, ser rejeitado, repetir".
  `70.73.79.152` é o destino mais contatado da rede justamente por isso.

### Hipótese
**Reconhecimento seguido de tentativa de acesso** — um host interno comprometido (ou um usuário interno testando ferramentas)
mapeando serviços expostos e depois tentando força bruta em SSH. Alternativas: scanner de vulnerabilidades legítimo
(deveria estar em lista de exceção e agendado) ou script de automação com credencial errada em *retry loop*
(**configuração incorreta**). Classificação: **tentativa de acesso indevido / atividade automatizada**.
""")

# ---------------------------------------------------------------- S4
md(r"""
## Situação 4 — Infra: cinco incidentes operacionais, um por servidor (Dataset A)
### Evidência
""")

code(r"""
display(ep_A[["host", "inicio", "fim", "minutos", "metricas_afetadas", "metrica", "pico", "mediana_host",
             "x_mediana", "z_max"]].round(1))
fig, eixos = plt.subplots(1, 5, figsize=(17, 3.6), sharey=True)
for ax, r in zip(eixos, ep_A.itertuples()):
    g = infra.host == r.host
    afetadas = r.metricas_afetadas.split(", ")
    for m in METRICAS:
        if m not in afetadas:
            ax.plot(infra.loc[g, "timestamp"], zA.loc[g, m], color="#d6d4cf", lw=0.8)
    for m in afetadas:
        ax.plot(infra.loc[g, "timestamp"], zA.loc[g, m], color=CATEGORICA[METRICAS.index(m)], lw=1.2, label=m)
    ax.axvspan(r.inicio, r.fim, color=ANOMALO, alpha=0.10, lw=0)
    ax.axhline(4, color=CINZA, ls="--", lw=1)
    ax.set_title(f"{r.Index} {r.host}"); ax.xaxis.set_major_formatter(HORA)
    ax.tick_params(axis="x", rotation=45); ax.legend(loc="upper right")
eixos[0].set_ylabel("z robusto (por host)")
fig.suptitle("Dataset A — métricas afetadas em cada episódio (cinza = demais métricas; tracejado = limiar |z| = 4)",
             fontweight="bold", y=1.04)
fig.tight_layout()
""")

code(r"""
# Quais outras métricas mudam durante cada episódio? (efeito colateral ajuda a diagnosticar a causa)
efeito = []
for r in ep_A.itertuples():
    g = infra[infra.host == r.host]
    dentro = g.timestamp.between(r.inicio, r.fim)
    efeito.append((g.loc[dentro, METRICAS].median() / g.loc[~dentro, METRICAS].median()).round(2).rename(f"{r.Index} {r.host}"))
display(pd.DataFrame(efeito).style.background_gradient(cmap="Reds", vmin=0.8, vmax=3)
        .set_caption("Mediana durante o episódio ÷ mediana fora dele"))
""")

md(r"""
### Motivo e hipótese por episódio

| Ep. | Host / janela | Motivo (evidência) | Hipótese mais provável | Alternativa |
|---|---|---|---|---|
| **A1** | `web-01` 10:05–10:22 | CPU 72–97 % (z ≈ 5–8) por 18 min **e latência ~4×** (até 107 ms); rede e memória normais | **Sobrecarga de CPU** sem aumento de tráfego → processo descontrolado ou **cryptominer** (CPU alta sem mais requisições é suspeito) | loop de aplicação / job pesado agendado em horário errado |
| **A2** | `web-02` 13:10–13:32 | memória 77–99,8 % (mediana do host 55 %) por 23 min, latência ~2× | **Vazamento de memória** (*memory leak*) ou cache sem limite; risco de OOM-kill | pico de sessões/uploads |
| **A3** | `app-01` 16:30–16:46 | rx/tx **4–5×** a mediana (pico 1.334 kbps) por 17 min, latência ~2×, CPU/memória normais | **Transferência de dados em massa** (backup/replicação fora de janela ou **exfiltração**) | deploy/sincronização de artefatos |
| **A4** | `api-01` 19:30–19:55 | disco salta de ~53 % para **~78 %** e volta a ~52 % após 26 min | **Arquivos temporários/log verboso** ou dump grande apagado depois (ex.: *staging* de dados antes de exfiltrar, ou rotação de log) | job de compactação/ETL |
| **A5** | `db-01` 22:30–22:48 | latência **~5–6×** (até 264 ms), CPU/rede normais | **Contenção no banco** (locks, *full table scan*, I/O lento) ou problema de rede entre app e DB | backup/manutenção noturna (VACUUM/índices) |

A característica comum — **cada incidente afeta uma métrica, dura ~20 min e volta sozinho** — aponta para eventos de
carga/processo, não para falha de hardware (que tende a ser permanente). A1 e A3 merecem olhar de segurança;
A2, A4 e A5 são primariamente de ITOps.
""")

# ---------------------------------------------------------------- S5
md(r"""
## Situação 5 — Autenticação: conta de serviço `svc_backup` fazendo RDP dos EUA (Dataset C)
### Evidência
""")

code(r"""
svc = auth[auth.source_ip == "203.0.113.88"]
display(svc[["timestamp", "host", "source_ip", "username", "event_id", "outcome", "logon_type", "geo", "run_len"]].head(18))
print("Intervalo entre eventos de 203.0.113.88 na rajada:", svc.timestamp.diff().iloc[1:16].value_counts().to_dict())
print("\nLogons de svc_backup por origem e tipo:")
display(pd.crosstab(auth.loc[auth.username == "svc_backup", "source_ip"],
                    auth.loc[auth.username == "svc_backup", "logon_type"]))
print("Maior sequência consecutiva de um mesmo IP interno:", auth.loc[auth.interno, "run_len"].max(),
      "| desta origem:", svc.run_len.max())
""")

md(r"""
### Motivo
- **16 logons RDP (`RemoteInteractive`) bem-sucedidos seguidos**, um a cada 30 s exatos (12:55–13:02), da conta
  `svc_backup` no `app-01`, a partir de um IP dos **EUA (US-VA)** que nunca havia aparecido.
- Nenhum IP interno aparece em mais de uma sequência curta; aqui são **16 eventos consecutivos** do mesmo IP → cadência de **máquina**.
- Conta de serviço **não deveria ter logon interativo** em nenhuma hipótese. O mesmo IP depois participa do ataque
  distribuído contra `carla` (14:40–14:49) — a origem não é benigna.
- Observação lateral: `svc_backup` e `svc_app` fazem RDP **também de IPs internos** (54 e 43 vezes) → falha de
  higiene/configuração que amplia a superfície de ataque.

### Hipótese
**Credencial de conta de serviço vazada e usada por automação externa** (ex.: senha em script/repositório). Como é
logon **com sucesso**, o atacante já tinha a senha — não há força bruta visível. Alternativa: fornecedor de backup
acessando legitimamente por RDP a partir de nuvem nos EUA (precisa ser confirmado com o time e, se verdadeiro, é
**configuração incorreta** grave). Classificação: **comportamento suspeito de conta / atividade automatizada**.
""")

# ---------------------------------------------------------------- S6
md(r"""
## Situação 6 — Autenticação: campanha contra `dba` e `carla` terminando em **logon bem-sucedido de `dba` a partir da Alemanha** (Dataset C)
### Evidência
""")

code(r"""
ext = auth[auth.source_ip.isin(["185.220.101.1", "198.51.100.42", "203.0.113.88", "91.198.174.12"])]
fases = [
    ("1. Força bruta em dba@db-01", "185.220.101.1", "2026-08-20 11:10", "2026-08-20 11:30"),
    ("2. Ataque distribuído em carla (4 IPs)", None, "2026-08-20 14:35", "2026-08-20 14:52"),
    ("3. SUCESSO dba@db-01 via RDP (DE)", "91.198.174.12", "2026-08-20 16:15", "2026-08-20 16:30"),
    ("4. Spraying multi-conta", "198.51.100.42", "2026-08-20 17:30", "2026-08-20 17:50"),
]
linhas = []
for nome, ip, a, b in fases:
    g = ext[ext.timestamp.between(a, b)]
    if ip: g = g[g.source_ip == ip]
    linhas.append([nome, ", ".join(sorted(g.source_ip.unique())), ", ".join(sorted(g.geo.unique())),
                   ", ".join(g.username.value_counts().index), ", ".join(sorted(g.host.unique())),
                   f"{g.timestamp.min():%H:%M}–{g.timestamp.max():%H:%M}", len(g), int((g.outcome == "Failure").sum()),
                   int((g.outcome == "Success").sum())])
display(pd.DataFrame(linhas, columns=["fase", "IPs", "geo", "contas", "hosts", "janela", "eventos", "falhas", "sucessos"]))

print("Histórico do IP 91.198.174.12 ANTES do sucesso:")
display(auth[(auth.source_ip == "91.198.174.12") & (auth.timestamp < "2026-08-20 16:20")]
        [["timestamp", "host", "username", "outcome", "logon_type", "geo"]])
print("Logons bem-sucedidos da conta dba por país:")
display(pd.crosstab(auth.loc[auth.username.eq("dba") & auth.outcome.eq("Success"), "geo"],
                    auth.loc[auth.username.eq("dba") & auth.outcome.eq("Success"), "host"]))
""")

code(r"""
fig, ax = plt.subplots(figsize=(14, 3.6))
ctx = auth[auth.username.isin(["dba", "carla"])]
for (u, o), g in ctx.groupby(["username", "outcome"]):
    y = 1 if u == "dba" else 0
    estrangeiro = ~g.pais_br
    ax.scatter(g.loc[~estrangeiro, "timestamp"], np.full((~estrangeiro).sum(), y) + (0.12 if o == "Success" else -0.12),
               marker="|", s=90, color=CINZA if o == "Success" else "#e9a3a3", lw=1)
    ax.scatter(g.loc[estrangeiro, "timestamp"], np.full(estrangeiro.sum(), y) + (0.12 if o == "Success" else -0.12),
               marker="o" if o == "Success" else "x", s=30, color=NORMAL if o == "Success" else ANOMALO, lw=1.3,
               zorder=3)
for k, (nome, _, a, b) in enumerate(fases):
    ax.axvspan(pd.Timestamp(a), pd.Timestamp(b), color=AMARELO, alpha=0.12, lw=0)
    ax.text(pd.Timestamp(a), 1.40 + 0.22 * (k % 2), nome, fontsize=8, va="bottom")
ax.set_yticks([0, 1]); ax.set_yticklabels(["carla", "dba"]); ax.set_ylim(-0.5, 1.95)
ax.xaxis.set_major_formatter(HORA); ax.grid(axis="y", visible=False)
ax.set_title("Contas-alvo ao longo do dia — cinza/rosa = BR (normal) | ✕ vermelho = falha estrangeira | ● azul = SUCESSO estrangeiro", pad=10)
fig.tight_layout()
""")

md(r"""
### Motivo
- **Fase 1 (11:12–11:25):** 26 falhas RDP seguidas, a cada 30 s, contra a conta **privilegiada `dba`** no
  **servidor de banco `db-01`**, de `185.220.101.1` (NL — faixa 185.220.101.0/24 é conhecida por nós de saída **Tor**).
- **Fase 2 (14:37–14:50):** 26 falhas contra `carla` vindas de **4 IPs de 4 países** alternando entre si a cada 30 s
  — cada IP fica entre 5 e 9 falhas (abaixo de limiares de bloqueio por IP), mas a **conta** recebe 26.
  Evasão típica de *lockout* por IP.
- **Fase 3 (16:20–16:27):** **16 logons RDP bem-sucedidos da conta `dba` no `db-01`** vindos de `91.198.174.12` (DE) —
  **o mesmo IP que participou da fase 2** duas horas antes. Todos os demais logons bem-sucedidos de `dba` no dia vêm do Brasil.
- **Fase 4 (17:35–17:48):** 27 falhas de `198.51.100.42` espalhadas por **5 contas e 5 hosts** — *password spraying*.
- Os 4 IPs estrangeiros **se revezam** no dia e compartilham os mesmos alvos (`dba`, `carla`) → comportamento de
  **infraestrutura coordenada**, não de usuários independentes.

### Hipótese
**Campanha coordenada de acesso indevido com provável comprometimento da conta privilegiada `dba`.** O atacante tentou
força bruta direta (falhou), mudou para ataque distribuído e, de um IP da mesma infraestrutura, **conseguiu autenticar
como `dba` no servidor de banco de dados** — possivelmente com senha obtida por outro meio (vazamento, phishing, reuso)
ou por um acerto não visível neste recorte. A fase 4 indica que a campanha **continua** após o sucesso.
Alternativa a descartar: DBA legítimo em viagem à Alemanha usando RDP direto — improvável dado que o IP já havia
sido usado em ataque contra outra conta.
""")

# =============================================================================
# PARTE 4
# =============================================================================
md(r"""
---
# Parte 4 — Visão de Cybersecurity / ITOps

## Anomalia escolhida: **provável comprometimento da conta privilegiada `dba` no `db-01` (Situação 6)**

**Por que esta e não o maior outlier?** O maior outlier matemático do projeto é a exfiltração da Situação 1
(1.900× a mediana). Mas a Situação 6 é a mais **crítica** porque combina: (i) **credencial válida** (logon com sucesso —
o controle de senha já falhou), (ii) conta de **privilégio máximo** no ativo mais sensível (**banco de dados**),
(iii) **evidência de intenção** (tentativas anteriores coordenadas) e (iv) **campanha ainda ativa** depois do sucesso.
Um vazamento é consequência; uma credencial de DBA comprometida é a **causa** que habilita todos os outros impactos.

### 1. O que aconteceu?
Entre 11:12 e 17:48, quatro IPs estrangeiros (NL, US-CA, US-VA, DE) atuaram de forma coordenada contra o ambiente:
força bruta na conta `dba` (26 falhas), ataque distribuído contra `carla` (26 falhas de 4 IPs alternados),
logon bem-sucedido **via RDP** como `dba` no `db-01` a partir de `91.198.174.12` (16 sessões em 8 minutos, cadência de
30 s — automação) e, por fim, *password spraying* em 5 contas. Nenhum desses IPs tem histórico legítimo no dataset,
e todos os outros logons de `dba` vêm do Brasil.

### 2. Qual seria o risco?
| Dimensão | Impacto |
|---|---|
| **Confidencialidade** | acesso direto ao banco → roubo de dados de clientes/segurados (LGPD: notificação à ANPD e aos titulares, multas de até 2 % do faturamento) |
| **Integridade** | alteração/fraude de registros, criação de contas *backdoor* no SGBD |
| **Disponibilidade** | *ransomware* ou `DROP`/criptografia de bases; `db-01` é dependência de app/api |
| **Movimento lateral** | DBA costuma ter credenciais de serviço, *linked servers* e acesso a backups (`svc_backup` já aparece comprometida — Situação 5) |
| **Persistência** | RDP interativo permite instalar ferramentas, criar tarefas agendadas, desabilitar logs |
| **Reputação / regulatório** | incidente com dados sensíveis em seguradora envolve SUSEP e LGPD |

**Severidade: CRÍTICA** (alta probabilidade × alto impacto).
""")

md(r"""
### 3. Como detectaríamos isso em produção?

Estratégia em **4 níveis**, do mais simples ao mais sofisticado, alimentando um SIEM (Sentinel/Splunk/Elastic) com
os eventos 4624/4625/4672 dos DCs e servidores:

| # | Tipo | Regra / lógica | Severidade | Ação |
|---|---|---|---|---|
| D1 | **Regra + threshold** | ≥ 10 falhas (4625) do mesmo IP para a mesma conta em 15 min | média | bloquear IP no firewall/WAF por 1 h, abrir ticket |
| D2 | **Regra + threshold (por conta)** | ≥ 10 falhas contra a **mesma conta** vindas de ≥ 3 IPs em 15 min | alta | forçar MFA/step-up e bloqueio temporário da conta |
| D3 | **Correlação de eventos** | **4624 de conta privilegiada** (`dba`, admins, grupo *Tier 0*) de **país não permitido** **OU** de IP que gerou 4625 nas últimas 24 h | **crítica** | desabilitar conta, encerrar sessão RDP, isolar host (EDR), acionar resposta a incidente |
| D4 | **Estatística / UEBA** | baseline por usuário (países, hosts, tipo de logon, horário, cadência); alerta se Z-robusto de "novidade" > 4 ou Isolation Forest em janelas de 15 min acima do p99 histórico | alta | enriquecer com *threat intel* e enviar para triagem |
| D5 | **Higiene/configuração** | qualquer logon `Interactive`/`RemoteInteractive` de `svc_*` | alta | corrigir GPO "Deny log on through RDP" para contas de serviço |

**Dashboard (SOC):** falhas por conta × origem (heatmap por 15 min), mapa de logons privilegiados por país, top IPs
com *reputation score*, linha do tempo de logons por conta *Tier 0*, contador de alertas D1–D5.

**Correlação cruzada:** o alerta D3 deve ser enriquecido automaticamente com a rede (Dataset B — há upload anômalo
do host após o logon?) e a infraestrutura (Dataset A — CPU/rede/disco do `db-01` mudaram?).

Abaixo, a regra **D3** implementada como *detection-as-code* e reproduzida sobre o Dataset C como se fosse um
*stream* — mostra em que minuto o SOC seria acionado.
""")

code(r"""
PAISES_PERMITIDOS = {"BR-SP", "BR-RJ"}
CONTAS_PRIVILEGIADAS = {"dba"}


def detector_d3(eventos: pd.DataFrame, janela_historico="24h"):
    # Processa os eventos em ordem, mantendo estado (última falha por IP), como um motor de streaming faria.
    # Só guarda falhas de IPs de fora do perímetro confiável: usuário interno que erra a senha não é indício.
    ultima_falha, alertas = {}, []
    for e in eventos.sort_values("timestamp").itertuples():
        confiavel = e.source_ip.startswith("10.") or e.geo in PAISES_PERMITIDOS
        if e.outcome == "Failure":
            if not confiavel:
                ultima_falha[e.source_ip] = e.timestamp
            continue
        if e.username not in CONTAS_PRIVILEGIADAS:
            continue
        motivos = []
        if e.geo not in PAISES_PERMITIDOS:
            motivos.append(f"país não permitido ({e.geo})")
        if e.source_ip in ultima_falha and e.timestamp - ultima_falha[e.source_ip] <= pd.Timedelta(janela_historico):
            motivos.append(f"IP externo com falha de logon às {ultima_falha[e.source_ip]:%H:%M}")
        if motivos:
            alertas.append({"timestamp": e.timestamp, "conta": e.username, "host": e.host, "ip": e.source_ip,
                            "logon_type": e.logon_type, "motivos": " + ".join(motivos),
                            "severidade": "CRÍTICA" if len(motivos) == 2 else "ALTA"})
    return pd.DataFrame(alertas)


alertas_d3 = detector_d3(auth)
print(f"Alertas D3: {len(alertas_d3)} | primeiro disparo: {alertas_d3.timestamp.min():%H:%M:%S} "
      f"= 1º logon suspeito (tempo de detecção ≈ 0; atacante teria ~30 s de sessão antes do alerta)")
display(alertas_d3.head(3))
print("Alertas D3 fora do IP 91.198.174.12 (falsos positivos no dia):", int((alertas_d3.ip != "91.198.174.12").sum()))
""")

code(r"""
# Sensibilidade do threshold da regra D1/D2: quantas janelas de 15 min disparariam para cada limiar?
fal = auth[auth.falha == 1]
por_ip_conta = fal.groupby(["source_ip", "username", "janela"]).size()
por_conta = fal.groupby(["username", "janela"]).size()
limiares = range(2, 16)
sens = pd.DataFrame({
    "D1 janelas (IP+conta)": [int((por_ip_conta >= k).sum()) for k in limiares],
    "D1 — delas, de IP interno/BR": [int(((por_ip_conta >= k) & por_ip_conta.index.get_level_values(0).map(
        lambda ip: auth.loc[auth.source_ip == ip, "pais_br"].iloc[0])).sum()) for k in limiares],
    "D2 janelas (conta)": [int((por_conta >= k).sum()) for k in limiares],
}, index=pd.Index(limiares, name="limiar de falhas / 15 min"))
display(sens.T)
""")

md(r"""
**Calibração:** com limiar **≥ 5 falhas por IP+conta em 15 min**, nenhuma janela de origem brasileira/interna dispara
e todos os ataques são capturados — há folga entre o ruído normal (usuário que erra a senha 1–3 vezes) e o ataque
(10+). Em produção o limiar deve ser recalibrado com 30+ dias de histórico, por conta.

### 4. Qual seria a próxima investigação?
Para **confirmar ou descartar** o comprometimento de `dba`:

1. **Contato com o titular da conta `dba`:** estava na Alemanha / usando VPN às 16:20? (descarta o falso positivo mais barato).
2. **Eventos Windows complementares no `db-01`:** 4672 (privilégios especiais atribuídos), **4688** (processos criados na
   sessão), 4720/4732 (contas/grupos criados), 1102 (log limpo), 4648 (logon com credenciais explícitas → movimento lateral),
   `LogonID` para amarrar tudo à sessão de 16:20.
3. **Logs do SGBD:** consultas executadas pela sessão, `SELECT` em massa, exports/dumps, criação de usuários, `xp_cmdshell`.
4. **Rede do `db-01` (NetFlow/Zeek):** conexões de/para `91.198.174.12` e **upload anômalo após 16:20** — cruzar com a
   exfiltração da Situação 1 e com o pico de rede de `app-01` às 16:30 (Situação 4 / A3).
5. **Threat intelligence:** reputação dos 4 IPs (AbuseIPDB, GreyNoise, lista de nós Tor, ASN/hosting).
6. **Origem da senha:** busca por credenciais vazadas (HaveIBeenPwned corporativo), phishing recente contra o DBA,
   reuso da senha em outros sistemas; verificar se `dba` tem MFA e por que o RDP é **exposto à internet**.
7. **Escopo:** outros logons das 4 origens em VPN, e-mail, O365/AD, e uso de `svc_backup` após 12:55.

**Contenção imediata recomendada (em paralelo):** desabilitar/resetar `dba` e `svc_backup`, encerrar sessões RDP,
bloquear os 4 IPs, retirar RDP da internet (acesso só via VPN + MFA), isolar `db-01` com EDR para forense e
preservar logs (cadeia de custódia).
""")

# =============================================================================
# LINHA DO TEMPO + CONCLUSÃO
# =============================================================================
md(r"""
---
# 5. Linha do tempo consolidada (A + B + C)

Os três datasets **não compartilham chave de junção** (IPs internos do B não têm nome de host; os hosts do A são
coletados em blocos sequenciais), então a correlação abaixo é **temporal** e deve ser lida como **hipótese**,
não como prova. Ainda assim, algumas coincidências merecem atenção.
""")

code(r"""
eventos_tl = []
for r in ep_A.itertuples():
    eventos_tl.append(("A infra", f"{r.Index} {r.host} {r.metrica}", r.inicio, r.fim))
for ip, r in suspeitos_B.iterrows():
    regra = [k for k in ["R-SCAN", "R-BRUTE", "R-EXFIL", "R-DNS"] if r[k]][0]
    g = rede[rede["id.orig_h"] == ip]
    g = g[g.flag_if | g.falhou.astype(bool) | (g["id.resp_p"] == 53)] if regra != "R-EXFIL" else g[g.orig_bytes > 1e5]
    if regra == "R-SCAN": g = g[g.ts < "2026-08-20 11:00"]
    if regra == "R-BRUTE": g = g[g["id.resp_p"] == 22]
    if regra == "R-DNS": g = g[g["id.resp_p"] == 53]
    eventos_tl.append(("B rede", f"{regra} {ip}", g.ts.min(), g.ts.max()))
for r in alertas_C.itertuples():
    eventos_tl.append(("C auth", f"{r.regra} {r.origem if ',' not in r.origem else '4 IPs'} → {r._3}", r.inicio, r.fim))
tl = pd.DataFrame(eventos_tl, columns=["dataset", "evento", "inicio", "fim"]).sort_values("inicio").reset_index(drop=True)

fig, ax = plt.subplots(figsize=(15, 6))
cores_ds = {"A infra": AQUA, "B rede": VIOLETA, "C auth": ANOMALO}
for i, r in tl.iterrows():
    dur = max((r.fim - r.inicio) / pd.Timedelta("1D"), 4 / 1440)
    ax.barh(i, dur, left=mdates.date2num(r.inicio), color=cores_ds[r.dataset], height=0.6)
    ax.text(mdates.date2num(r.fim) + 0.002, i, f"{r.inicio:%H:%M} {r.evento}", va="center", fontsize=8)
ax.set_yticks([]); ax.invert_yaxis(); ax.xaxis.set_major_formatter(HORA)
ax.set_xlim(mdates.date2num(pd.Timestamp("2026-08-20 09:00")), mdates.date2num(pd.Timestamp("2026-08-21 01:30")))
from matplotlib.patches import Patch
ax.legend(handles=[Patch(color=c, label=k) for k, c in cores_ds.items()], ncol=3, loc="lower right")
ax.xaxis.set_major_locator(mdates.HourLocator(interval=2)); ax.grid(axis="y", visible=False)
ax.set_title("Linha do tempo consolidada de todas as anomalias detectadas (20/08)")
fig.tight_layout()
display(tl)
""")

md(r"""
**Coincidências temporais (hipóteses a validar):**
- **10:02–10:22** — varredura de portas (B, 10.0.0.64) começa 3 min antes da **CPU de `web-01` saturar** (A1).
  Se `web-01` fosse 10.0.0.64, a CPU alta seria a própria ferramenta de scan/malware rodando no host.
- **16:20–16:46** — o **logon de `dba` pela Alemanha** (C) termina às 16:27 e, 3 min depois, **`app-01` passa a
  enviar/receber 4–5× o tráfego normal** por 17 min (A3). Coerente com "acessou o banco → moveu dados".
- **11:12–11:37** — força bruta em `dba` (C) termina às 11:25 e, 5 min depois, começa a exfiltração de 15 MB (B).
- **12:52–13:02** — força bruta SSH (B, 10.0.0.39) e uso de `svc_backup` via RDP dos EUA (C) **simultâneos**.

Para transformar essas coincidências em evidência seria necessário um **inventário IP ↔ host** (DHCP/CMDB) e os
logs dos três domínios **no mesmo host e na mesma janela**.
""")

md(r"""
---
# 6. Conclusão

**Principal hipótese:** o ambiente sofreu, em 20/08, uma **campanha coordenada de acesso indevido** a partir de
infraestrutura externa (4 IPs em 4 países, incluindo faixa de saída Tor), que **resultou em logon bem-sucedido da
conta privilegiada `dba` no servidor de banco** via RDP exposto e no **uso indevido da conta de serviço `svc_backup`**.
No mesmo dia, a telemetria de rede mostra os estágios clássicos de um intruso interno — **reconhecimento → força bruta →
exfiltração (HTTPS e DNS)** — e a infraestrutura mostra **5 incidentes operacionais** (CPU, memória, rede, disco,
latência), dois deles com possível ligação ao incidente de segurança.

| # | Situação | Dataset | Classificação | Prioridade |
|---|---|---|---|---|
| 6 | `dba` autenticado da Alemanha após campanha coordenada | C | Acesso indevido / conta comprometida | **Crítica** |
| 1 | Exfiltração de ~15 MB via 443 | B | Vazamento de dados | **Crítica** |
| 2 | Tunelamento DNS | B | Canal encoberto / automação | Alta |
| 5 | `svc_backup` via RDP dos EUA | C | Credencial de serviço vazada / má configuração | Alta |
| 3 | Scan + força bruta SSH | B | Reconhecimento / tentativa de acesso | Alta |
| 4 | 5 episódios de infraestrutura | A | Sobrecarga / vazamento de memória / falha operacional | Média (A1, A3 → alta se ligados ao incidente) |

**Aprendizados:**
1. **Baseline por entidade** (host, IP, conta) é essencial — comparar `db-01` com `web-01` gera falso alarme.
2. **Estatística robusta** (mediana/MAD, IQR) e **Isolation Forest** encontram anomalias de volume; ataques de
   baixo volume (scan, spraying, credencial válida) só aparecem com **agregação** e **regras de domínio**.
3. **Persistência temporal** separa incidente de ruído.
4. O evento mais perigoso **não foi o maior outlier**: foi um logon *bem-sucedido*, detectável apenas por **contexto**.
5. **Decisão recomendada:** acionar resposta a incidente para `dba`/`svc_backup`, retirar RDP da internet, exigir MFA
   para contas privilegiadas, implantar as regras D1–D5 e correlacionar rede + infraestrutura + autenticação no SIEM.
""")

nb = nbf.v4.new_notebook()
nb["cells"] = celulas
nb["metadata"] = {
    "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
    "language_info": {"name": "python"},
}
destino = Path(__file__).with_name("checkpoint_cyber_anomalias.ipynb")
nbf.write(nb, destino)
print(f"Notebook gerado: {destino}")
