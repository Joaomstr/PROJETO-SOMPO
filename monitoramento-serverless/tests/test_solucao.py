"""
Testes locais da solução: as duas Lambdas e a Step Function inteira,
interpretando a definição ASL real (monitoramento.asl.json) contra DynamoDB e
SNS simulados pelo moto.
"""
import copy
import json
import re
import sys
from pathlib import Path

import boto3
import pytest
from moto import mock_aws

from conftest import PASTA, carregar_modulo

sys.path.insert(0, str(PASTA / "scripts"))
import gerar_lotes  # noqa: E402

ESPERADO = {
    "TRT-01": ("baixo", 87.8),
    "TRT-02": ("medio", 98.0),
    "TRT-03": ("alto", 108.3),
    "TRT-04": ("baixo", 85.1),
    "TRT-05": ("alto", 107.0),
    "TRT-06": ("medio", 95.7),
}


# ------------------------------------------------------------ Lambda 2
@pytest.mark.parametrize(
    "media, risco",
    [(80.0, "baixo"), (94.9, "baixo"), (95.0, "medio"), (104.9, "medio"), (105.0, "alto"), (120.0, "alto")],
)
def test_classificacao_nas_bordas(avaliar_risco, media, risco):
    assert avaliar_risco.classificar(media) == risco


def test_media_arredonda_meio_para_cima(avaliar_risco):
    assert avaliar_risco.media_de([100.0, 100.1]) == 100.1  # 100.05 -> 100.1


def test_avalia_cada_equipamento_dos_dados_de_exemplo(avaliar_risco, medicoes):
    por_equipamento = {}
    for m in medicoes:
        por_equipamento.setdefault(m["equipamentoId"], []).append(m)

    for equipamento_id, itens in por_equipamento.items():
        evento = {**itens[0], "medicoes": itens}
        saida = avaliar_risco.handler(evento, None)
        risco, media = ESPERADO[equipamento_id]
        assert saida["risco"] == risco, equipamento_id
        assert saida["mediaTemperaturaC"] == media, equipamento_id
        assert saida["quantidadeMedicoes"] == 5
        assert saida["assunto"].isascii() and len(saida["assunto"]) < 100
        assert equipamento_id in saida["mensagem"]


def test_equipamento_sem_medicoes_falha(avaliar_risco):
    with pytest.raises(ValueError):
        avaliar_risco.handler({"equipamentoId": "TRT-99", "medicoes": []}, None)


# ------------------------------------------------- ambiente AWS simulado
@pytest.fixture
def aws(tmp_path, medicoes):
    with mock_aws():
        dynamodb = boto3.client("dynamodb")
        dynamodb.create_table(
            TableName="SompoSafeMedicoes",
            AttributeDefinitions=[
                {"AttributeName": "equipamentoId", "AttributeType": "S"},
                {"AttributeName": "dataHora", "AttributeType": "S"},
            ],
            KeySchema=[
                {"AttributeName": "equipamentoId", "KeyType": "HASH"},
                {"AttributeName": "dataHora", "KeyType": "RANGE"},
            ],
            BillingMode="PAY_PER_REQUEST",
        )
        # grava exatamente os mesmos lotes que o deploy.sh grava
        gerar_lotes.main(str(PASTA / "dados" / "medicoes.json"), "SompoSafeMedicoes", str(tmp_path / "lote"))
        for lote in sorted(tmp_path.glob("lote-*.json")):
            dynamodb.batch_write_item(RequestItems=json.loads(lote.read_text(encoding="utf-8")))

        sns = boto3.client("sns")
        topico = sns.create_topic(Name="sompo-safe-alertas")["TopicArn"]
        ler = carregar_modulo("ler_medicoes", PASTA / "lambdas" / "ler_medicoes" / "app.py")
        yield {"ler": ler, "sns": sns, "topico": topico}


def test_ler_medicoes_agrupa_por_equipamento(aws):
    saida = aws["ler"].handler({}, None)
    assert saida["totalMedicoes"] == 30
    assert saida["totalEquipamentos"] == 6
    ids = [e["equipamentoId"] for e in saida["equipamentos"]]
    assert ids == sorted(ESPERADO)
    for equipamento in saida["equipamentos"]:
        horarios = [m["dataHora"] for m in equipamento["medicoes"]]
        assert horarios == sorted(horarios) and len(horarios) == 5
    json.dumps(saida)  # precisa ser serializável para a Step Function


# ------------------------------------------- interpretador ASL (subconjunto)
def _caminho(dado, caminho):
    if caminho == "$":
        return dado
    atual = dado
    for parte in caminho[2:].split("."):
        atual = atual[parte]
    return atual


def _parametros(modelo, dado):
    saida = {}
    for chave, valor in modelo.items():
        if chave.endswith(".$"):
            saida[chave[:-2]] = _caminho(dado, valor)
        elif isinstance(valor, dict):
            saida[chave] = _parametros(valor, dado)
        else:
            saida[chave] = valor
    return saida


def _aplicar_resultado(estado, entrada, resultado):
    if "ResultSelector" in estado:
        resultado = _parametros(estado["ResultSelector"], resultado)
    caminho = estado.get("ResultPath", "$")
    if caminho == "$":
        saida = resultado
    else:
        saida = copy.deepcopy(entrada)
        saida[caminho[2:]] = resultado
    if "OutputPath" in estado:
        saida = _caminho(saida, estado["OutputPath"])
    return saida


def executar(definicao, entrada, lambdas, sns, historico):
    nome = definicao["StartAt"]
    dado = entrada
    while True:
        estado = definicao["States"][nome]
        historico.append(nome)
        tipo = estado["Type"]
        if tipo == "Task":
            parametros = _parametros(estado["Parameters"], dado)
            if estado["Resource"] == "arn:aws:states:::lambda:invoke":
                resultado = {"Payload": lambdas[parametros["FunctionName"]](parametros["Payload"], None)}
            elif estado["Resource"] == "arn:aws:states:::sns:publish":
                resultado = sns.publish(**parametros)
            else:
                raise AssertionError(f"recurso não suportado: {estado['Resource']}")
            dado = _aplicar_resultado(estado, dado, json.loads(json.dumps(resultado, default=str)))
        elif tipo == "Map":
            itens = _caminho(dado, estado["ItemsPath"])
            resultados = [
                executar(estado["ItemProcessor"], item, lambdas, sns, historico) for item in itens
            ]
            dado = _aplicar_resultado(estado, dado, resultados)
        elif tipo == "Choice":
            proximo = estado["Default"]
            for regra in estado["Choices"]:
                if _caminho(dado, regra["Variable"]) == regra["StringEquals"]:
                    proximo = regra["Next"]
                    break
            nome = proximo
            continue
        elif tipo == "Pass":
            if "Parameters" in estado:
                dado = _parametros(estado["Parameters"], dado)
            else:
                dado = _aplicar_resultado(estado, dado, copy.deepcopy(estado["Result"]))
        else:
            raise AssertionError(f"tipo não suportado: {tipo}")

        if estado.get("End"):
            return dado
        nome = estado["Next"]


def _definicao(topico):
    texto = (PASTA / "statemachine" / "monitoramento.asl.json").read_text(encoding="utf-8")
    texto = (
        texto.replace("${LerMedicoesArn}", "arn:ler")
        .replace("${AvaliarRiscoArn}", "arn:avaliar")
        .replace("${TopicoAlertasArn}", topico)
    )
    assert not re.search(r"\$\{", texto), "placeholder sem substituir"
    return json.loads(texto)


def test_definicao_asl_bem_formada():
    definicao = json.loads((PASTA / "statemachine" / "monitoramento.asl.json").read_text(encoding="utf-8"))

    def checar(maquina):
        estados = maquina["States"]
        assert maquina["StartAt"] in estados
        for nome, estado in estados.items():
            alvos = [estado.get("Next"), estado.get("Default")]
            alvos += [regra["Next"] for regra in estado.get("Choices", [])]
            for alvo in filter(None, alvos):
                assert alvo in estados, f"{nome} -> {alvo} não existe"
            assert estado.get("End") or estado.get("Next") or estado["Type"] == "Choice", nome
            if estado["Type"] == "Map":
                checar(estado["ItemProcessor"])

    checar(definicao)
    tipos = json.dumps(definicao)
    assert '"Type": "Map"' in tipos and '"Type": "Choice"' in tipos and "sns:publish" in tipos


def test_step_function_notifica_so_os_equipamentos_de_risco_alto(aws, avaliar_risco):
    definicao = _definicao(aws["topico"])
    publicados = []

    class SnsEspiao:
        def publish(self, **kwargs):
            publicados.append(kwargs)
            return aws["sns"].publish(**kwargs)

    historico = []
    saida = executar(
        definicao,
        {},
        {"arn:ler": aws["ler"].handler, "arn:avaliar": avaliar_risco.handler},
        SnsEspiao(),
        historico,
    )

    assert saida["totalEquipamentos"] == 6 and saida["totalMedicoes"] == 30
    riscos = {r["equipamentoId"]: r["risco"] for r in saida["resultados"]}
    assert riscos == {k: v[0] for k, v in ESPERADO.items()}

    alertas = sorted(p["Subject"] for p in publicados)
    assert alertas == [
        "Sompo Safe - ALERTA risco ALTO - TRT-03",
        "Sompo Safe - ALERTA risco ALTO - TRT-05",
    ]
    assert all(p["TopicArn"] == aws["topico"] for p in publicados)
    enviados = [r for r in saida["resultados"] if r["notificacao"]["enviada"]]
    assert {r["equipamentoId"] for r in enviados} == {"TRT-03", "TRT-05"}
    assert historico.count("AvaliarRisco") == 6 and historico.count("NotificarRiscoAlto") == 2
    json.dumps(saida, ensure_ascii=False)
