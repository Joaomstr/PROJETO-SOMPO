"""
Converte dados/medicoes.json nos lotes do `aws dynamodb batch-write-item`
(no máximo 25 itens por lote). Só usa a biblioteca padrão do Python.

Uso: python3 gerar_lotes.py <medicoes.json> <tabela> <prefixo-de-saida>
"""
import json
import sys


def atributo(valor):
    if isinstance(valor, (int, float)):
        return {"N": str(valor)}
    return {"S": str(valor)}


def main(origem, tabela, prefixo):
    with open(origem, encoding="utf-8") as arquivo:
        itens = json.load(arquivo)

    for numero, inicio in enumerate(range(0, len(itens), 25), start=1):
        lote = itens[inicio : inicio + 25]
        requisicao = {
            tabela: [
                {"PutRequest": {"Item": {chave: atributo(valor) for chave, valor in item.items()}}}
                for item in lote
            ]
        }
        destino = f"{prefixo}-{numero}.json"
        with open(destino, "w", encoding="utf-8") as arquivo:
            json.dump(requisicao, arquivo, ensure_ascii=False)
        print(destino)


if __name__ == "__main__":
    main(*sys.argv[1:4])
