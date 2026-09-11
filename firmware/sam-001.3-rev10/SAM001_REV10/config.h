#pragma once

#include <Arduino.h>

// ============ OS SEGREDOS FICAM FORA DO GIT ============
// Senha de Wi-Fi e token do dispositivo sao segredo, e este arquivo e versionado.
// Crie config.local.h (o git ignora, modelo em config.local.h.exemplo) definindo
// as macros SAM_*; o que ele nao definir cai nos padroes abaixo.
//
// Sem o arquivo local a placa COMPILA E LIGA: le sensores, acende LED, toca
// buzzer e imprime no Serial. So nao transmite, porque os dois destinos ficam
// vazios. E o comportamento certo para um clone recem-baixado.
#if __has_include("config.local.h")
#include "config.local.h"
#endif

// ---------- identidade ----------
#ifndef SAM_DEVICE_ID
#define SAM_DEVICE_ID "SAM-001.3-01"
#endif
#ifndef SAM_OPERATOR_ID
#define SAM_OPERATOR_ID "operador_demo"
#endif
#ifndef SAM_EQUIPMENT_TYPE
#define SAM_EQUIPMENT_TYPE "bancada_agricola_demo"
#endif

// CAMPO OU BANCADA. A plataforma trata como telemetria de campo APENAS o perfil
// "physical"; qualquer outro valor, e a ausencia do campo, entram como bancada e
// nao abrem alerta na fila de ninguem. Placa real sobre a mesa continua sendo
// bancada: o que a plataforma precisa saber nao e se o hardware existe, e se
// alguem deve ser acionado por causa do alerta.
#ifndef SAM_PROFILE
#define SAM_PROFILE "bancada"
#endif

// ---------- rede ----------
#ifndef SAM_WIFI_SSID
#define SAM_WIFI_SSID ""
#endif
#ifndef SAM_WIFI_PASSWORD
#define SAM_WIFI_PASSWORD ""
#endif

// DESTINO 1 - API Flask local (HTTP). Use o IPv4 da maquina que roda app.py.
// Nao use localhost: quem resolve esse nome e o ESP32, nao o seu computador.
// Exemplo: http://192.168.1.50:5000/telemetry
#ifndef SAM_API_URL
#define SAM_API_URL ""
#endif
#ifndef SAM_API_KEY
#define SAM_API_KEY ""
#endif

// DESTINO 2 - plataforma (HTTPS). O mesmo pacote vai para os dois: o painel
// local e a rede de seguranca da apresentacao, a plataforma e onde o dado vira
// score, alerta e historico. Cada destino tem sua propria pendencia na fila,
// entao um fora do ar nao duplica pacote no outro nem trava o envio.
// Exemplo: https://projeto-sompo.vercel.app/api/public/telemetria
#ifndef SAM_PLATFORM_URL
#define SAM_PLATFORM_URL ""
#endif
// Token de /provisionamento. Vai em Authorization: Bearer, fora da URL, porque o
// endereco inteiro entra no log de acesso do servidor.
#ifndef SAM_PLATFORM_TOKEN
#define SAM_PLATFORM_TOKEN ""
#endif

// ---------- TLS ----------
// Sem WiFiClientSecure o HTTPClient do ESP32 nao fala HTTPS: recusa a URL e o
// pacote nao sai. SAM_TLS_INSECURE=1 cifra a conexao mas NAO confere a identidade
// do servidor - protege o token de quem escuta a rede, nao de quem se passa pelo
// host. Fica ligado para a bancada e o firmware avisa no Serial no primeiro
// envio. Para campo, ponha 0 e cole a raiz da CA em SAM_TLS_ROOT_CA; ai o relogio
// passa a importar, porque validar certificado e comparar datas.
#ifndef SAM_TLS_INSECURE
#define SAM_TLS_INSECURE 1
#endif
#ifndef SAM_TLS_ROOT_CA
#define SAM_TLS_ROOT_CA ""
#endif

// ---------- GPS (J4) ----------
// O conector, os 3,3 V e os pinos 32/27 sempre existiram na PCB. Ligado por
// padrao: sem modulo conectado o pacote sai dizendo SEM_DADO_NA_UART, que e
// informacao util, e nao um silencio que parece defeito.
#ifndef SAM_GPS_ENABLED
#define SAM_GPS_ENABLED 1
#endif
// 9600 e o padrao de fabrica do NEO-6M/7M/8M. Baud errado nao da silencio: da
// sentenca chegando com checksum invalido, entao o contador de erro no pacote
// distingue os dois casos.
#ifndef SAM_GPS_BAUD
#define SAM_GPS_BAUD 9600
#endif

// ---------- CAN ----------
// Modo de bancada com apenas dois nos (SAM + simulador): false para o SAM dar ACK.
// Em uma rede real ja ativa, use true e valide bitrate/IDs antes de conectar.
#ifndef SAM_CAN_LISTEN_ONLY
#define SAM_CAN_LISTEN_ONLY false
#endif
#ifndef SAM_CAN_BITRATE_KBPS
#define SAM_CAN_BITRATE_KBPS 250
#endif

namespace cfg {
constexpr char DEVICE_ID[] = SAM_DEVICE_ID;
constexpr char OPERATOR_ID[] = SAM_OPERATOR_ID;
constexpr char EQUIPMENT_TYPE[] = SAM_EQUIPMENT_TYPE;
constexpr char PROFILE[] = SAM_PROFILE;

constexpr char WIFI_SSID[] = SAM_WIFI_SSID;
constexpr char WIFI_PASSWORD[] = SAM_WIFI_PASSWORD;
constexpr char API_URL[] = SAM_API_URL;
constexpr char API_KEY[] = SAM_API_KEY;
constexpr char PLATFORM_URL[] = SAM_PLATFORM_URL;
constexpr char PLATFORM_TOKEN[] = SAM_PLATFORM_TOKEN;
constexpr char TLS_ROOT_CA[] = SAM_TLS_ROOT_CA;

constexpr uint32_t GPS_BAUD = SAM_GPS_BAUD;
// Passado este tempo sem posicao nova, o fix expira. Fix velho apresentado como
// atual poe a maquina parada onde ela nao esta, e no gemeo isso e pior do que
// nao mostrar nada, porque parece dado.
constexpr uint32_t GPS_FIX_TIMEOUT_MS = 10000;

constexpr bool CAN_LISTEN_ONLY = SAM_CAN_LISTEN_ONLY;
constexpr uint16_t CAN_BITRATE_KBPS = SAM_CAN_BITRATE_KBPS;

constexpr char FIRMWARE_VERSION[] = "2.0.0-rev10";
constexpr uint32_t SERIAL_BAUD = 115200;

constexpr uint32_t IMU_INTERVAL_MS = 20;       // 50 Hz
constexpr uint32_t DHT_INTERVAL_MS = 2500;
constexpr uint32_t ONEWIRE_CONVERSION_MS = 800;
constexpr uint32_t PRESSURE_INTERVAL_MS = 200;
constexpr uint32_t TELEMETRY_INTERVAL_MS = 1000;
constexpr uint32_t WIFI_RETRY_MS = 10000;
constexpr uint32_t API_TIMEOUT_MS = 2500;
// O aperto de mao TLS custa segundos no ESP32: os 2,5 s do HTTP puro derrubariam
// a conexao com a plataforma antes de ela existir.
constexpr uint32_t TLS_TIMEOUT_MS = 8000;
constexpr uint32_t API_RETRY_BASE_MS = 3000;
constexpr uint32_t API_RETRY_MAX_MS = 30000;
constexpr uint8_t API_QUEUE_SIZE = 12;

constexpr uint32_t CAN_SIGNAL_TIMEOUT_MS = 3000;
constexpr uint32_t CAN_HOURS_TIMEOUT_MS = 15000;
constexpr uint8_t CAN_MAX_FRAMES_PER_LOOP = 32;

// DFRobot SEN0257: alimentacao 5 V, saida 0,5-4,5 V, faixa 0-1,6 MPa (0-16 bar).
constexpr float PRESSURE_SENSOR_MIN_V = 0.5F;
constexpr float PRESSURE_SENSOR_MAX_V = 4.5F;
constexpr float PRESSURE_MAX_BAR = 16.0F;
// DIVISOR R11/R12. A BOM da placa fabricada lista "R9-R12, 10 kohm, 4": os quatro
// sao de 10 k, entao a razao e 10/(10+10). O pacote REV10 vinha com 10/(12+10),
// que superestima a tensao reconstruida em 10% - com o sensor em repouso a 0,5 V
// isso reporta ~0,2 bar onde a pressao real e zero, e satura em 16 bar quando a
// real esta perto de 14,5. CONFIRA R11 NO MULTIMETRO: a placa e a unica fonte que
// decide, e se ela for mesmo 12 k e este numero que muda, nao a BOM.
constexpr float PRESSURE_DIVIDER_RATIO = 10.0F / 20.0F; // R12/(R11+R12) = 10k/(10k+10k)
constexpr uint8_t PRESSURE_ADC_SAMPLES = 16;

// Limiares didaticos da apresentacao. Nao sao limites de seguranca de uma maquina.
constexpr float AMBIENT_WARN_ON_C = 24.0F;
constexpr float AMBIENT_WARN_OFF_C = 23.0F;
constexpr float MOTOR_WARN_ON_C = 24.0F;
constexpr float MOTOR_WARN_OFF_C = 23.0F;
constexpr float TILT_CRITICAL_ON_DEG = 80.0F;
constexpr float TILT_CRITICAL_OFF_DEG = 70.0F;
constexpr float IMPACT_THRESHOLD_G = 2.5F;

// O alarme de pressao fica propositalmente desativado ate calibracao mecanica.
constexpr bool PRESSURE_LIMIT_ALARM_ENABLED = false;
constexpr float PRESSURE_LIMIT_BAR = 12.0F;

constexpr uint32_t ALERT_STARTUP_GRACE_MS = 8000;
constexpr uint32_t SENSOR_FAULT_CONFIRM_MS = 3000;
constexpr uint32_t IMPACT_LATCH_MS = 5000;
constexpr uint32_t ALERT_CODE_CYCLE_MS = 5000;
constexpr uint32_t ALERT_PULSE_ON_MS = 150;
constexpr uint32_t ALERT_PULSE_OFF_MS = 180;
}
