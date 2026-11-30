"""
Lambda 1 — Leitura das medições (Sompo Safe · monitoramento serverless)

Lê todas as medições de temperatura do motor gravadas pelos rastreadores
SAM-001 na tabela DynamoDB e devolve a lista de equipamentos, cada um com as
suas medições. A Step Function usa essa lista como entrada do Map state, que
processa cada equipamento individualmente.
"""
import os
from decimal import Decimal

import boto3

TABELA_MEDICOES = os.environ.get("TABELA_MEDICOES", "SompoSafeMedicoes")

_dynamodb = boto3.resource("dynamodb")


def _para_float(valor):
    """O DynamoDB devolve números como Decimal, que não serializa em JSON."""
    return float(valor) if isinstance(valor, Decimal) else float(valor)


def ler_todas_as_medicoes(tabela):
    """Scan paginado: segue o LastEvaluatedKey até o fim da tabela."""
    itens, chave = [], None
    while True:
        argumentos = {"ExclusiveStartKey": chave} if chave else {}
        resposta = tabela.scan(**argumentos)
        itens.extend(resposta.get("Items", []))
        chave = resposta.get("LastEvaluatedKey")
        if not chave:
            return itens


def agrupar_por_equipamento(itens):
    """Agrupa as medições por equipamento, em ordem cronológica."""
    grupos = {}
    for item in itens:
        equipamento_id = item["equipamentoId"]
        grupo = grupos.setdefault(
            equipamento_id,
            {
                "equipamentoId": equipamento_id,
                "modelo": item.get("modelo", ""),
                "fazenda": item.get("fazenda", ""),
                "dispositivoId": item.get("dispositivoId", ""),
                "medicoes": [],
            },
        )
        grupo["medicoes"].append(
            {
                "dataHora": item["dataHora"],
                "temperaturaMotorC": _para_float(item["temperaturaMotorC"]),
            }
        )

    equipamentos = sorted(grupos.values(), key=lambda g: g["equipamentoId"])
    for grupo in equipamentos:
        grupo["medicoes"].sort(key=lambda m: m["dataHora"])
    return equipamentos


def handler(event, context):
    tabela = _dynamodb.Table(TABELA_MEDICOES)
    itens = ler_todas_as_medicoes(tabela)
    equipamentos = agrupar_por_equipamento(itens)

    print(f"{len(itens)} medições lidas de {TABELA_MEDICOES} ({len(equipamentos)} equipamentos)")
    return {
        "tabela": TABELA_MEDICOES,
        "totalMedicoes": len(itens),
        "totalEquipamentos": len(equipamentos),
        "equipamentos": equipamentos,
    }
