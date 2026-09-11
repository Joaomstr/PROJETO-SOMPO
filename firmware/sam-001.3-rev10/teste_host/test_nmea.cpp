// Testa o parser NMEA contra sentencas reais, com e sem fix.
// Parser de texto e onde erro se esconde, e uma coordenada errada nao parece
// errada: continua sendo um numero plausivel, so que a dezenas de km dali.
#include <cstdio>
#include <cmath>
#include "nmea.h"

static int falhas = 0;
static void ok(const char* nome, bool cond) {
  if (!cond) falhas++;
  std::printf("%s | %s\n", cond ? "  ok  " : " FALHA", nome);
}
static bool perto(double a, double b, double tol = 1e-5) {
  return std::isfinite(a) && std::fabs(a - b) < tol;
}

int main() {
  // ---- checksum ----
  ok("aceita checksum correto",
     nmea::checksumOk("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"));
  ok("recusa checksum corrompido",
     !nmea::checksumOk("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*48"));
  ok("recusa sentenca sem checksum", !nmea::checksumOk("$GPGGA,123519,4807.038,N"));
  ok("recusa lixo", !nmea::checksumOk("xyz") && !nmea::checksumOk(""));

  // ---- coordenada: o formato NAO e decimal ----
  ok("ddmm.mmmm vira graus decimais", perto(nmea::coordenada("4807.038", 'N'), 48.1173));
  ok("dddmm.mmmm com tres digitos de grau", perto(nmea::coordenada("01131.000", 'E'), 11.516667));
  ok("hemisferio S inverte o sinal", perto(nmea::coordenada("2254.5000", 'S'), -22.908333));
  ok("hemisferio W inverte o sinal", perto(nmea::coordenada("04310.5000", 'W'), -43.175));
  // Se alguem ler com atof direto, 4807.038 vira 4807 graus - o teste trava isso.
  ok("nao le o campo como se ja fosse decimal",
     !perto(nmea::coordenada("4807.038", 'N'), 4807.038, 1.0));
  ok("minuto invalido e recusado", std::isnan(nmea::coordenada("4867.000", 'N')));
  ok("campo vazio e recusado", std::isnan(nmea::coordenada("", 'N')));

  // ---- GGA com fix ----
  nmea::Posicao p;
  ok("GGA valido e aceito",
     nmea::parseGGA("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47", p));
  ok("GGA: latitude", perto(p.latitude, 48.1173));
  ok("GGA: longitude", perto(p.longitude, 11.516667));
  ok("GGA: satelites", p.satelites == 8);
  ok("GGA: hdop", perto(p.hdop, 0.9, 1e-3));
  ok("GGA: altitude", perto(p.altitudeM, 545.4, 1e-2));
  ok("GGA: marca que ha posicao", p.temPosicao);

  // ---- talker multi-GNSS e coordenada do hemisferio sul ----
  nmea::Posicao br;
  ok("aceita talker GN, nao so GP",
     nmea::parseGGA("$GNGGA,101530.00,2254.5000,S,04310.5000,W,1,09,0.8,12.4,M,-6.1,M,,*50", br));
  ok("GN: latitude negativa", perto(br.latitude, -22.908333));
  ok("GN: longitude negativa", perto(br.longitude, -43.175));

  // ---- GGA sem fix: le o resto, NAO inventa posicao ----
  nmea::Posicao sem;
  ok("GGA sem fix ainda e uma sentenca valida",
     nmea::parseGGA("$GPGGA,000000.00,,,,,0,00,99.99,,,,,,*66", sem));
  ok("GGA sem fix NAO tem posicao", !sem.temPosicao);
  ok("GGA sem fix: qualidade zero", sem.qualidadeFix == 0);
  ok("GGA sem fix: latitude fica NaN, nao zero", std::isnan(sem.latitude));

  // ---- RMC ----
  nmea::Posicao r;
  ok("RMC valido e aceito",
     nmea::parseRMC("$GNRMC,101530.00,A,2254.5000,S,04310.5000,W,12.5,84.4,110926,,,A*4D", r));
  ok("RMC: velocidade em nos", perto(r.velocidadeNos, 12.5, 1e-3));
  ok("RMC: rumo", perto(r.rumoGraus, 84.4, 1e-3));
  ok("RMC: posicao", perto(r.latitude, -22.908333) && perto(r.longitude, -43.175));

  nmea::Posicao rv;
  ok("RMC com status V e aceito como sentenca",
     nmea::parseRMC("$GPRMC,101530.00,V,,,,,,,110926,,,N*76", rv));
  ok("RMC com status V NAO da posicao", !rv.temPosicao);

  // ---- tipo errado nao e confundido ----
  nmea::Posicao x;
  ok("parseGGA recusa uma RMC",
     !nmea::parseGGA("$GNRMC,101530.00,A,2254.5000,S,04310.5000,W,12.5,84.4,110926,,,A*4D", x));
  ok("parseRMC recusa uma GGA",
     !nmea::parseRMC("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47", x));
  ok("sentenca corrompida nao vira posicao",
     !nmea::parseGGA("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*00", x));

  std::printf("\n%s\n", falhas == 0 ? "OK - parser NMEA se comporta." : "HOUVE FALHA");
  return falhas;
}
