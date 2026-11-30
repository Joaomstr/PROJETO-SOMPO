import importlib.util
import json
import os
from pathlib import Path

import pytest

PASTA = Path(__file__).resolve().parents[1]

os.environ.setdefault("AWS_DEFAULT_REGION", "us-east-1")
os.environ.setdefault("AWS_ACCESS_KEY_ID", "testing")
os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "testing")


def carregar_modulo(nome, caminho):
    especificacao = importlib.util.spec_from_file_location(nome, caminho)
    modulo = importlib.util.module_from_spec(especificacao)
    especificacao.loader.exec_module(modulo)
    return modulo


@pytest.fixture(scope="session")
def medicoes():
    return json.loads((PASTA / "dados" / "medicoes.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def avaliar_risco():
    return carregar_modulo("avaliar_risco", PASTA / "lambdas" / "avaliar_risco" / "app.py")
