#!/usr/bin/env bash
# Extrai a CA raiz da plataforma e imprime o bloco pronto para o config.local.h
# do firmware SAM-001.3.
#
# POR QUE ISTO E UM SCRIPT E NAO UM CERTIFICADO COLADO NUM DOCUMENTO
# O ambiente onde o backend foi desenvolvido fica atras de um proxy que
# INTERCEPTA TLS: um `openssl s_client` la devolve o certificado do proxy, nao o
# da Vercel. Colar aquele PEM no firmware faria a placa recusar o servidor de
# verdade. Rodar isto na SUA maquina, em rede normal, e o unico jeito de obter a
# ancora correta.
#
#   ./scripts/extrair-ca-raiz.sh
#   ./scripts/extrair-ca-raiz.sh outro-host.exemplo.com
set -euo pipefail

HOST="${1:-projeto-sompo.vercel.app}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "# Host: $HOST" >&2
openssl s_client -showcerts -servername "$HOST" -connect "$HOST:443" </dev/null 2>/dev/null \
  | awk '/-----BEGIN CERTIFICATE-----/,/-----END CERTIFICATE-----/' > "$TMP/cadeia.pem"

if [ ! -s "$TMP/cadeia.pem" ]; then
  echo "ERRO: nenhuma cadeia recebida. Confira a rede e o nome do host." >&2
  exit 1
fi

# Quebra a cadeia em certificados individuais.
csplit -sz -f "$TMP/cert-" -b "%02d.pem" "$TMP/cadeia.pem" '/-----BEGIN CERTIFICATE-----/' '{*}'

echo >&2
echo "# Cadeia apresentada pelo servidor:" >&2
for c in "$TMP"/cert-*.pem; do
  s=$(openssl x509 -in "$c" -noout -subject 2>/dev/null | sed 's/^subject=//')
  i=$(openssl x509 -in "$c" -noout -issuer  2>/dev/null | sed 's/^issuer=//')
  echo "#   folha/intermediario: $s" >&2
  echo "#     emitido por:       $i" >&2
done

# O ULTIMO da cadeia costuma ser o INTERMEDIARIO, nao a raiz: servidores nao
# enviam a raiz, porque quem confia ja a tem. O nome do emissor do ultimo
# certificado e o nome da RAIZ que o firmware precisa.
ULTIMO=$(ls "$TMP"/cert-*.pem | tail -1)
RAIZ_NOME=$(openssl x509 -in "$ULTIMO" -noout -issuer | sed 's/^issuer=//')
echo >&2
echo "# ===============================================================" >&2
echo "# A RAIZ QUE VOCE PRECISA E:  $RAIZ_NOME" >&2
echo "# ===============================================================" >&2

# Procura essa raiz no armazem de confianca do proprio sistema.
for STORE in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt \
             /usr/local/etc/openssl@3/cert.pem /etc/ssl/cert.pem; do
  [ -f "$STORE" ] || continue
  python3 - "$STORE" "$RAIZ_NOME" <<'PY' && exit 0
import re, subprocess, sys
store, alvo = sys.argv[1], sys.argv[2]
blocos = re.findall(r"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----",
                    open(store, encoding="utf-8", errors="ignore").read(), re.S)
for b in blocos:
    r = subprocess.run(["openssl", "x509", "-noout", "-subject", "-fingerprint", "-sha256"],
                       input=b, capture_output=True, text=True)
    if r.returncode:
        continue
    linhas = r.stdout.strip().splitlines()
    subject = linhas[0].replace("subject=", "").strip()
    # Compara pelo CN, que e o que aparece no campo issuer.
    cn_alvo = alvo.split("CN = ")[-1].split(",")[0].strip() if "CN = " in alvo else alvo
    if cn_alvo and cn_alvo in subject:
        print("#define SAM_PLATFORM_ROOT_CA R\"PEM(")
        print(b)
        print(")PEM\"")
        print(f"// {subject}", file=sys.stderr)
        print(f"// {linhas[-1].strip()}", file=sys.stderr)
        sys.exit(0)
sys.exit(1)
PY
done

echo >&2
echo "# Raiz nao encontrada no armazem local. Baixe-a do site da autoridade" >&2
echo "# certificadora acima e confira a impressao digital SHA-256 publicada la." >&2
exit 1
