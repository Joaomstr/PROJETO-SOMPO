# Checkpoint — Detecção de Anomalias (Cybersecurity & ITOps)

Análise independente do portal: não faz parte do build nem do deploy.

| Arquivo | Conteúdo |
|---|---|
| `checkpoint_cyber_anomalias.ipynb` | **Entregável 1** — notebook já executado (exploração, detecção, investigação de 6 situações, visão Cyber/ITOps, conclusão) |
| `roteiro_video.md` | Roteiro minutado para o **entregável 2** (vídeo ≤ 7 min) |
| `gerar_notebook.py` | Fonte do notebook (edite aqui e regenere) |
| `dados/` | Datasets A (infra), B (rede) e C (autenticação) |

## Como executar

```bash
pip install pandas numpy scikit-learn matplotlib seaborn jupyter
cd analises/checkpoint-cyber
jupyter notebook checkpoint_cyber_anomalias.ipynb        # abrir e "Run All"
# ou regenerar e executar do zero:
python gerar_notebook.py
jupyter nbconvert --to notebook --execute --inplace checkpoint_cyber_anomalias.ipynb
```

No Google Colab: envie o `.ipynb` e a pasta `dados/` (mesmo nível) e execute tudo.

## Principais achados

| # | Situação | Dataset | Prioridade |
|---|---|---|---|
| 6 | Campanha coordenada de 4 IPs estrangeiros que termina em **logon RDP bem-sucedido de `dba` no `db-01`** a partir da Alemanha | C | **Crítica** (escolhida para a Parte 4) |
| 1 | Exfiltração de ~15,8 MB de `10.0.0.172` para `203.0.113.91:443` em 7 min | B | Crítica |
| 2 | Tunelamento DNS a partir de `10.0.0.205` | B | Alta |
| 5 | Conta de serviço `svc_backup` com RDP automatizado a partir dos EUA | C | Alta |
| 3 | Varredura de portas (`10.0.0.64`) e força bruta SSH (`10.0.0.39`) | B | Alta |
| 4 | 5 incidentes de infraestrutura (CPU, memória, rede, disco, latência) | A | Média |
