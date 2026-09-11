// Testa a propriedade que a mascara de pendencia existe para garantir:
// com um destino fora do ar, o OUTRO nao recebe o mesmo pacote duas vezes.
#include <cstdio>
#include <map>
#include <string>
#include <cstdint>
uint32_t stubMillis = 1000;
std::map<std::string,int> stubPostCount;
std::map<std::string,int> stubResposta;
#include "network.cpp"  // compilado junto: da acesso ao namespace anonimo da fila

static int falhas = 0;
static void ok(const char* nome, bool cond) {
  if (!cond) falhas++;
  std::printf("%s | %s\n", cond ? "  ok  " : " FALHA", nome);
}

int main() {
  const std::string LOCAL = "http://192.168.1.50:5000/telemetry";
  const std::string PLAT  = "https://projeto-sompo.vercel.app/api/public/telemetria";

  network::begin();
  ok("os dois destinos estao configurados", destinosConfigurados() == (DEST_API_LOCAL | DEST_PLATAFORMA));

  TelemetryPacket p;
  p.sequence = 42;
  network::enqueue(p);
  ok("pacote entrou na fila", queueCount == 1);
  ok("nasce devendo aos dois destinos", queueBuffer[queueTail].pending == (DEST_API_LOCAL | DEST_PLATAFORMA));

  // Rodada 1: a plataforma esta fora do ar (500), o painel local aceita.
  stubResposta[PLAT] = 500;
  servirFila(stubMillis);
  ok("rodada 1: painel local recebeu o pacote", stubPostCount[LOCAL] == 1);
  ok("rodada 1: plataforma foi tentada", stubPostCount[PLAT] == 1);
  ok("rodada 1: pacote continua na fila", queueCount == 1);
  ok("rodada 1: so a plataforma segue pendente", queueBuffer[queueTail].pending == DEST_PLATAFORMA);
  ok("rodada 1: apiOk falso, porque um destino nao recebeu", network::lastApiOk() == false);

  // Rodada 2, ainda dentro do backoff da plataforma: ninguem deve ser chamado.
  servirFila(stubMillis);
  ok("dentro do backoff, nenhum POST novo", stubPostCount[LOCAL] == 1 && stubPostCount[PLAT] == 1);

  // Rodada 3: passou o backoff e a plataforma voltou.
  stubResposta[PLAT] = 200;
  stubMillis += 60000;
  servirFila(stubMillis);
  ok("plataforma recebeu na segunda tentativa", stubPostCount[PLAT] == 2);
  ok("PAINEL LOCAL NAO RECEBEU DUPLICATA", stubPostCount[LOCAL] == 1);
  ok("fila esvaziou", queueCount == 0);
  ok("apiOk verdadeiro com os dois em pe", network::lastApiOk() == true);

  std::printf("\n%s\n", falhas == 0 ? "OK - a mascara de pendencia se comporta." : "HOUVE FALHA");
  return falhas;
}
