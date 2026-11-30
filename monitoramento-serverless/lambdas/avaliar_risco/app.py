"""
Lambda 2 — Avaliação de risco por equipamento (Sompo Safe · monitoramento serverless)

Chamada pelo Map state da Step Function, uma vez para cada equipamento.
Recebe as medições daquele trator, calcula a média da temperatura do motor e
classifica o risco em baixo / medio / alto.

Faixas (as mesmas do modelo de risco do portal, src/dominio/risco.ts): a
temperatura de trabalho normal de um trator de médio porte fica entre 80 °C e
95 °C, e acima de 105 °C há risco real de empenamento do cabeçote.
"""
import os
from decimal import ROUND_HALF_UP, Decimal

LIMITE_MEDIO_C = float(os.environ.get("LIMITE_MEDIO_C", "95"))
LIMITE_ALTO_C = float(os.environ.get("LIMITE_ALTO_C", "105"))

ROTULOS = {"baixo": "BAIXO", "medio": "MÉDIO", "alto": "ALTO"}
# O assunto de um e-mail do SNS só aceita ASCII: sem acento e sem travessão.
ROTULOS_ASCII = {"baixo": "BAIXO", "medio": "MEDIO", "alto": "ALTO"}
RECOMENDACOES = {
    "alto": "reduzir a carga e parar o trator para inspecionar o sistema de "
    "arrefecimento antes de retomar a operação.",
    "medio": "acompanhar a temperatura e revisar radiador e ventoinha no fim do turno.",
    "baixo": "nenhuma ação necessária; motor dentro da faixa de trabalho.",
}


def media_de(temperaturas):
    """Média com 1 casa decimal, arredondando 0,05 para cima."""
    media = Decimal(str(sum(temperaturas))) / Decimal(len(temperaturas))
    return float(media.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def classificar(media_c):
    if media_c >= LIMITE_ALTO_C:
        return "alto"
    if media_c >= LIMITE_MEDIO_C:
        return "medio"
    return "baixo"


def _c(valor):
    """Formata temperatura no padrão brasileiro: 108,4 °C."""
    return f"{valor:.1f}".replace(".", ",") + " °C"


def montar_mensagem(equipamento, media, maxima, quantidade, risco):
    linhas = [
        f"RISCO {ROTULOS[risco]} - Sompo Safe",
        "",
        f"Equipamento: {equipamento.get('equipamentoId', '')} ({equipamento.get('modelo', '')})",
        f"Fazenda: {equipamento.get('fazenda', '')}",
        f"Rastreador: {equipamento.get('dispositivoId', '')}",
        f"Média da temperatura do motor: {_c(media)} ({quantidade} medições)",
        f"Maior temperatura registrada: {_c(maxima)}",
        f"Faixas: baixo abaixo de {_c(LIMITE_MEDIO_C)}, médio até {_c(LIMITE_ALTO_C)}, "
        f"alto a partir de {_c(LIMITE_ALTO_C)}",
        "",
        f"Recomendação: {RECOMENDACOES[risco]}",
        "",
        "Mensagem gerada pela Step Function sompo-safe-monitoramento.",
    ]
    return "\n".join(linhas)


def handler(event, context):
    equipamento_id = event.get("equipamentoId")
    medicoes = event.get("medicoes") or []
    temperaturas = [float(m["temperaturaMotorC"]) for m in medicoes]
    if not temperaturas:
        raise ValueError(f"Equipamento {equipamento_id} chegou sem medições")

    media = media_de(temperaturas)
    maxima = max(temperaturas)
    risco = classificar(media)

    print(f"{equipamento_id}: média {media} °C em {len(temperaturas)} medições -> risco {risco}")
    return {
        "equipamentoId": equipamento_id,
        "modelo": event.get("modelo", ""),
        "fazenda": event.get("fazenda", ""),
        "dispositivoId": event.get("dispositivoId", ""),
        "quantidadeMedicoes": len(temperaturas),
        "mediaTemperaturaC": media,
        "maxTemperaturaC": maxima,
        "risco": risco,
        "assunto": f"Sompo Safe - ALERTA risco {ROTULOS_ASCII[risco]} - {equipamento_id}",
        "mensagem": montar_mensagem(event, media, maxima, len(temperaturas), risco),
    }
