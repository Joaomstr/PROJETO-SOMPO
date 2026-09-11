#pragma once

#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>

/*
 * Parser NMEA puro - sem Arduino, sem Serial, sem estado global.
 *
 * Fica separado de gps.cpp pelo mesmo motivo que sam_math.h fica separado de
 * sensors.cpp: parser de texto e onde erro se esconde, e o unico jeito de nao
 * descobrir isso em campo e testar no PC. teste_host/test_nmea.cpp roda estas
 * funcoes contra sentencas reais, com e sem fix.
 *
 * Trata qualquer talker (GPGGA, GNGGA, GLGGA...), porque receptor multi-GNSS
 * emite GN e nao GP - casar so com "GP" e o erro classico que faz o modulo
 * parecer mudo quando ele esta falando o tempo todo.
 */
namespace nmea {

/** Confere o checksum XOR entre '$' e '*'. Sentenca corrompida nao vira posicao. */
inline bool checksumOk(const char* frase) {
  if (!frase || frase[0] != '$') return false;
  uint8_t calculado = 0;
  size_t i = 1;
  for (; frase[i] && frase[i] != '*'; ++i) calculado ^= static_cast<uint8_t>(frase[i]);
  if (frase[i] != '*') return false;  // sem checksum: recusa, nao adivinha
  const char a = frase[i + 1];
  const char b = frase[i + 2];
  if (!a || !b) return false;
  auto hex = [](char c) -> int {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
  };
  const int alto = hex(a);
  const int baixo = hex(b);
  if (alto < 0 || baixo < 0) return false;
  return calculado == static_cast<uint8_t>((alto << 4) | baixo);
}

/** Copia o campo `indice` (0 = cabecalho) para `saida`. Vazio devolve string vazia. */
inline bool campo(const char* frase, uint8_t indice, char* saida, size_t tam) {
  if (!frase || !saida || tam == 0) return false;
  saida[0] = '\0';
  uint8_t atual = 0;
  const char* p = frase;
  const char* inicio = frase;
  for (;; ++p) {
    const bool fim = (*p == '\0' || *p == '*');
    if (*p == ',' || fim) {
      if (atual == indice) {
        size_t n = static_cast<size_t>(p - inicio);
        if (n >= tam) n = tam - 1;
        std::memcpy(saida, inicio, n);
        saida[n] = '\0';
        return true;
      }
      if (fim) return false;
      ++atual;
      inicio = p + 1;
    }
  }
}

/** "GGA" / "RMC" a partir do cabecalho, ignorando o talker de dois caracteres. */
inline bool tipoEh(const char* frase, const char* tipo) {
  // $ + 2 do talker + 3 do tipo = precisa de ao menos 6 caracteres.
  if (!frase || std::strlen(frase) < 6 || frase[0] != '$') return false;
  return std::strncmp(frase + 3, tipo, 3) == 0;
}

/**
 * Converte ddmm.mmmm (ou dddmm.mmmm) + hemisferio em graus decimais.
 *
 * O formato NMEA NAO e decimal: "2312.3456" e 23 graus e 12,3456 minutos, nao
 * 23,123456 graus. Ler direto com atof erra por dezenas de quilometros - e o
 * erro nao parece erro, porque o numero continua plausivel.
 */
inline double coordenada(const char* ddmm, char hemisferio) {
  if (!ddmm || !*ddmm) return NAN;
  const char* ponto = std::strchr(ddmm, '.');
  if (!ponto) return NAN;
  const size_t digitosAntes = static_cast<size_t>(ponto - ddmm);
  if (digitosAntes < 3) return NAN;  // precisa de ao menos dd + mm
  const size_t nGrau = digitosAntes - 2;

  char grauTxt[5] = {0};
  if (nGrau >= sizeof(grauTxt)) return NAN;
  std::memcpy(grauTxt, ddmm, nGrau);

  const double graus = std::atof(grauTxt);
  const double minutos = std::atof(ddmm + nGrau);
  if (minutos < 0.0 || minutos >= 60.0) return NAN;

  double valor = graus + minutos / 60.0;
  if (hemisferio == 'S' || hemisferio == 'W') valor = -valor;
  return valor;
}

struct Posicao {
  bool temPosicao = false;
  double latitude = NAN;
  double longitude = NAN;
  float altitudeM = NAN;
  float velocidadeNos = NAN;
  float rumoGraus = NAN;
  float hdop = NAN;
  uint8_t satelites = 0;
  uint8_t qualidadeFix = 0;
};

/** $--GGA: posicao, qualidade do fix, satelites, HDOP e altitude. */
inline bool parseGGA(const char* frase, Posicao& fora) {
  if (!tipoEh(frase, "GGA") || !checksumOk(frase)) return false;
  char buf[20], hemi[4];

  if (!campo(frase, 6, buf, sizeof(buf))) return false;
  fora.qualidadeFix = static_cast<uint8_t>(std::atoi(buf));
  if (!campo(frase, 7, buf, sizeof(buf))) return false;
  fora.satelites = static_cast<uint8_t>(std::atoi(buf));
  if (campo(frase, 8, buf, sizeof(buf)) && buf[0]) fora.hdop = static_cast<float>(std::atof(buf));
  if (campo(frase, 9, buf, sizeof(buf)) && buf[0])
    fora.altitudeM = static_cast<float>(std::atof(buf));

  // Qualidade 0 e "sem fix": os campos de posicao vem vazios e nao ha o que ler.
  if (fora.qualidadeFix == 0) return true;

  if (!campo(frase, 2, buf, sizeof(buf)) || !buf[0]) return true;
  if (!campo(frase, 3, hemi, sizeof(hemi))) return true;
  const double lat = coordenada(buf, hemi[0]);
  if (!campo(frase, 4, buf, sizeof(buf)) || !buf[0]) return true;
  if (!campo(frase, 5, hemi, sizeof(hemi))) return true;
  const double lon = coordenada(buf, hemi[0]);
  if (std::isnan(lat) || std::isnan(lon)) return true;

  fora.latitude = lat;
  fora.longitude = lon;
  fora.temPosicao = true;
  return true;
}

/** $--RMC: posicao, velocidade sobre o solo e rumo. Status 'V' = dado invalido. */
inline bool parseRMC(const char* frase, Posicao& fora) {
  if (!tipoEh(frase, "RMC") || !checksumOk(frase)) return false;
  char buf[20], hemi[4];

  if (!campo(frase, 2, buf, sizeof(buf))) return false;
  const bool ativo = buf[0] == 'A';

  if (campo(frase, 7, buf, sizeof(buf)) && buf[0])
    fora.velocidadeNos = static_cast<float>(std::atof(buf));
  if (campo(frase, 8, buf, sizeof(buf)) && buf[0])
    fora.rumoGraus = static_cast<float>(std::atof(buf));

  if (!ativo) return true;

  if (!campo(frase, 3, buf, sizeof(buf)) || !buf[0]) return true;
  if (!campo(frase, 4, hemi, sizeof(hemi))) return true;
  const double lat = coordenada(buf, hemi[0]);
  if (!campo(frase, 5, buf, sizeof(buf)) || !buf[0]) return true;
  if (!campo(frase, 6, hemi, sizeof(hemi))) return true;
  const double lon = coordenada(buf, hemi[0]);
  if (std::isnan(lat) || std::isnan(lon)) return true;

  fora.latitude = lat;
  fora.longitude = lon;
  fora.temPosicao = true;
  return true;
}

}  // namespace nmea
