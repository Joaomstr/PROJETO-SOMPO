#pragma once

// ============ OS SEGREDOS FICAM FORA DO GIT ============
// Dois valores desta configuracao sao segredo: a senha do Wi-Fi e o token que
// autentica a placa na ingestao. Este arquivo e versionado, entao nenhum dos
// dois pode morar nele - um `git push` distraido publica o token que deixa
// qualquer um escrever telemetria no lugar do dispositivo.
//
// O que a placa usa de verdade vem de `config.local.h`, que o git ignora. Copie
// `config.local.h.exemplo`, preencha e grave: o que o arquivo local definir
// vence, o que ele nao definir cai nos padroes daqui.
//
// Sem o arquivo local a placa COMPILA E LIGA - so nao transmite, porque
// BACKEND_URL fica vazio. E o comportamento certo para um clone recem-baixado:
// medir e mostrar no Serial, sem tentar falar com um servidor que nao e o dele.
#if __has_include("config.local.h")
#include "config.local.h"
#endif

#ifndef SAM_PROFILE_WOKWI
#define SAM_PROFILE_WOKWI 0
#endif

#ifndef SAM_WIFI_SSID
#define SAM_WIFI_SSID "PREENCHER_SSID"
#endif

#ifndef SAM_WIFI_PASSWORD
#define SAM_WIFI_PASSWORD "PREENCHER_SENHA"
#endif

// Endereco do endpoint. Pode vir com `?id=..&token=..` (e o que /provisionamento
// entrega pronto) ou limpo, com o token em SAM_DEVICE_TOKEN - ver abaixo.
#ifndef SAM_BACKEND_URL
#define SAM_BACKEND_URL ""
#endif

#ifndef SAM_DEVICE_ID
#define SAM_DEVICE_ID "SAM-001"
#endif

// Token do dispositivo enviado como `Authorization: Bearer`. Preferivel ao token
// na querystring: URL inteira entra no log de acesso do servidor, cabecalho nao.
// O endpoint aceita as duas formas, entao quem colou a URL completa de
// /provisionamento continua funcionando sem mexer aqui.
#ifndef SAM_DEVICE_TOKEN
#define SAM_DEVICE_TOKEN ""
#endif

// ============ TLS ============
// O endpoint e HTTPS, e no ESP32 isso nao e detalhe de URL. `HTTPClient` sozinho
// nao fala TLS: sem um `WiFiClientSecure`, `begin()` recusa a URL e a placa fica
// muda - sem pacote, sem erro de rede, sem nada para olhar alem de um retorno
// que o codigo antigo descartava em silencio.
//
// SAM_TLS_INSECURE=1 cifra a conexao mas NAO confere quem esta do outro lado.
// Protege o token de quem so escuta a rede, nao de quem consegue se passar pelo
// servidor. Fica ligado por padrao para a subida de bancada, quando a pergunta e
// "o pacote chega?" - e o firmware anuncia isso no Serial no primeiro envio,
// porque furo declarado e diferente de furo silencioso.
//
// Para campo, ponha 0 e cole o certificado raiz da CA do host em
// SAM_TLS_ROOT_CA. Ai o relogio passa a importar: validar certificado e comparar
// datas, e o ESP32 acorda em 1970 - o firmware sincroniza por NTP e se recusa a
// transmitir enquanto a hora nao fechar, em vez de culpar o servidor.
#ifndef SAM_TLS_INSECURE
#define SAM_TLS_INSECURE 1
#endif

#ifndef SAM_TLS_ROOT_CA
#define SAM_TLS_ROOT_CA ""
#endif

#ifndef SAM_NTP_SERVER
#define SAM_NTP_SERVER "pool.ntp.org"
#endif

// O aperto de mao TLS custa segundos no ESP32. Os 3 s que bastavam para HTTP puro
// derrubariam a conexao antes de ela existir.
#ifndef SAM_HTTPS_TIMEOUT_MS
#define SAM_HTTPS_TIMEOUT_MS 8000
#endif

static const char WIFI_SSID[] = SAM_WIFI_SSID;
static const char WIFI_PASSWORD[] = SAM_WIFI_PASSWORD;
static const char BACKEND_URL[] = SAM_BACKEND_URL;
static const char DEVICE_ID[] = SAM_DEVICE_ID;
static const char DEVICE_TOKEN[] = SAM_DEVICE_TOKEN;
static const char TLS_ROOT_CA[] = SAM_TLS_ROOT_CA;
static const char NTP_SERVER[] = SAM_NTP_SERVER;

constexpr float ALERT_TEMPERATURE_C = 60.0f;
constexpr float ALERT_HUMIDITY_PERCENT = 95.0f;
constexpr float ALERT_TILT_DEG = 30.0f;
constexpr float ALERT_VIBRATION_G = 0.80f;
constexpr float PRESSURE_DIVIDER_GAIN = SAM_PROFILE_WOKWI ? 1.0f : 2.0f;
constexpr bool ENABLE_PRESSURE_ALERT = false;
constexpr float ALERT_PRESSURE_INPUT_V_MIN = 0.25f;
constexpr float ALERT_PRESSURE_INPUT_V_MAX = 4.75f;
