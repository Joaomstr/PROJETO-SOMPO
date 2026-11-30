// Gerado por scripts/gerar-trechos.mjs a partir dos arquivos reais. Não editar.
export const TRECHOS = {
  "python": {
    "arquivo": "lambdas/avaliar_risco/app.py",
    "de": 29,
    "linhas": [
      "def media_de(temperaturas):",
      "    \"\"\"Média com 1 casa decimal, arredondando 0,05 para cima.\"\"\"",
      "    media = Decimal(str(sum(temperaturas))) / Decimal(len(temperaturas))",
      "    return float(media.quantize(Decimal(\"0.1\"), rounding=ROUND_HALF_UP))",
      "",
      "",
      "def classificar(media_c):",
      "    if media_c >= LIMITE_ALTO_C:",
      "        return \"alto\"",
      "    if media_c >= LIMITE_MEDIO_C:",
      "        return \"medio\"",
      "    return \"baixo\""
    ]
  },
  "asl": {
    "arquivo": "statemachine/monitoramento.asl.json",
    "de": 64,
    "linhas": [
      "          \"VerificarRisco\": {",
      "            \"Type\": \"Choice\",",
      "            \"Comment\": \"Choice state: so o risco alto aciona o SNS\",",
      "            \"Choices\": [",
      "              {",
      "                \"Variable\": \"$.risco\",",
      "                \"StringEquals\": \"alto\",",
      "                \"Next\": \"NotificarRiscoAlto\"",
      "              },",
      "              {",
      "                \"Variable\": \"$.risco\",",
      "                \"StringEquals\": \"medio\",",
      "                \"Next\": \"RiscoMedio\"",
      "              }",
      "            ],",
      "            \"Default\": \"RiscoBaixo\"",
      "          },",
      "          \"NotificarRiscoAlto\": {",
      "            \"Type\": \"Task\",",
      "            \"Comment\": \"Publica o alerta no topico SNS, que envia o e-mail\",",
      "            \"Resource\": \"arn:aws:states:::sns:publish\",",
      "            \"Parameters\": {",
      "              \"TopicArn\": \"${TopicoAlertasArn}\",",
      "              \"Subject.$\": \"$.assunto\",",
      "              \"Message.$\": \"$.mensagem\"",
      "            },"
    ]
  }
} as const;
