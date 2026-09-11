#include "gps.h"

#include <cmath>

#include "config.h"
#include "nmea.h"
#include "pins.h"

namespace {
GpsSnapshot estado;
char linha[128];
uint8_t tamanho = 0;
bool coletando = false;
uint32_t ultimoFixMs = 0;
bool jaTeveFix = false;

#if SAM_GPS_ENABLED
HardwareSerial serialGps(2);
#endif

/** Aplica uma sentenca ja fechada. Devolve true quando ela trouxe posicao. */
bool aplicar(const char* frase, uint32_t now) {
  nmea::Posicao p;
  bool reconhecida = false;
  if (nmea::parseGGA(frase, p)) {
    reconhecida = true;
    estado.satellites = p.satelites;
    estado.fixQuality = p.qualidadeFix;
    if (std::isfinite(p.hdop)) estado.hdop = p.hdop;
    if (std::isfinite(p.altitudeM)) estado.altitudeM = p.altitudeM;
  } else if (nmea::parseRMC(frase, p)) {
    reconhecida = true;
    if (std::isfinite(p.velocidadeNos)) estado.speedKnots = p.velocidadeNos;
    if (std::isfinite(p.rumoGraus)) estado.courseDeg = p.rumoGraus;
  }
  if (!reconhecida) return false;

  ++estado.sentencesParsed;
  if (!p.temPosicao) return false;

  estado.latitude = p.latitude;
  estado.longitude = p.longitude;
  estado.hasFix = true;
  ultimoFixMs = now;
  jaTeveFix = true;
  return true;
}
}  // namespace

namespace gps {

void begin() {
  estado = GpsSnapshot();
#if SAM_GPS_ENABLED
  estado.enabled = true;
  // O TX do modulo entra no RX do ESP32. Trocar os dois e o erro mais comum da
  // bancada, e o sintoma e identico ao de modulo queimado: silencio absoluto.
  serialGps.begin(cfg::GPS_BAUD, SERIAL_8N1, pins::UART_RX, pins::UART_TX);
#else
  estado.enabled = false;
  estado.reason = "GPS_DESLIGADO_NA_CONFIG";
#endif
}

void update(uint32_t now) {
#if SAM_GPS_ENABLED
  // Teto por chamada para o loop principal nao ficar preso lendo a UART: a 9600
  // baud cabem ~960 bytes por segundo, e o loop roda muito mais que uma vez/s.
  for (uint16_t lidos = 0; lidos < 256 && serialGps.available() > 0; ++lidos) {
    const char c = static_cast<char>(serialGps.read());
    ++estado.bytesReceived;

    if (c == '$') {  // comeco de sentenca: o que vinha antes era lixo ou ruido
      coletando = true;
      tamanho = 0;
      linha[tamanho++] = c;
      continue;
    }
    if (!coletando) continue;

    if (c == '\r' || c == '\n') {
      linha[tamanho] = '\0';
      coletando = false;
      if (tamanho > 6) {
        if (!aplicar(linha, now) && !nmea::checksumOk(linha)) ++estado.checksumErrors;
      }
      tamanho = 0;
      continue;
    }

    if (tamanho >= sizeof(linha) - 1) {  // sentenca maior que o buffer: descarta
      coletando = false;
      tamanho = 0;
      continue;
    }
    linha[tamanho++] = c;
  }

  // FIX VELHO NAO E FIX. Passado o tempo limite sem posicao nova, o snapshot
  // volta a dizer que nao tem. Mostrar a ultima posicao conhecida como se fosse
  // a atual poe a maquina parada num ponto onde ela nao esta - e no gemeo isso
  // e pior do que nao mostrar nada, porque parece dado.
  if (estado.hasFix && jaTeveFix && (now - ultimoFixMs) > cfg::GPS_FIX_TIMEOUT_MS) {
    estado.hasFix = false;
    estado.reason = "FIX_EXPIRADO";
  } else if (estado.hasFix) {
    estado.reason = "";
  } else if (!jaTeveFix) {
    estado.reason = estado.bytesReceived == 0 ? "SEM_DADO_NA_UART" : "AGUARDANDO_PRIMEIRO_FIX";
  }
#else
  (void)now;
#endif
}

const GpsSnapshot& snapshot() { return estado; }

}  // namespace gps
