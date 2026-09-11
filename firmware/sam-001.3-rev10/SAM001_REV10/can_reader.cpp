#include "can_reader.h"

#include <driver/twai.h>

#include "config.h"
#include "pins.h"
#include "sam_math.h"

namespace {
constexpr uint32_t PGN_EEC1 = 61444;  // 0xF004 - rotacao do motor
constexpr uint32_t PGN_CCVS1 = 65265; // 0xFEF1 - velocidade do veiculo/PTO
constexpr uint32_t PGN_HOURS = 65253; // 0xFEE5 - horas do motor

CanSnapshot current;
uint32_t lastRpmMs = 0;
uint32_t lastSpeedMs = 0;
uint32_t lastHoursMs = 0;
uint32_t lastPtoMs = 0;

twai_timing_config_t timingConfig() {
  return cfg::CAN_BITRATE_KBPS == 500
      ? TWAI_TIMING_CONFIG_500KBITS()
      : TWAI_TIMING_CONFIG_250KBITS();
}

void parseFrame(const twai_message_t& message, uint32_t now) {
  if (!message.extd || message.data_length_code < 8) return;

  const uint32_t pgn = sammath::j1939Pgn(message.identifier);
  current.sourceAddress = sammath::j1939SourceAddress(message.identifier);

  if (pgn == PGN_EEC1) {
    float rpm = NAN;
    if (sammath::decodeEngineRpm(message.data, rpm)) {
      current.engineRpm = rpm;
      current.engineRpmValid = true;
      lastRpmMs = now;
    }
  } else if (pgn == PGN_CCVS1) {
    float speed = NAN;
    if (sammath::decodeVehicleSpeed(message.data, speed)) {
      current.vehicleSpeedKmh = speed;
      current.vehicleSpeedValid = true;
      lastSpeedMs = now;
    }

    uint8_t state = 31;
    if (sammath::decodePtoGovernorState(message.data, state)) {
      current.ptoGovernorState = state;
      current.ptoGovernorStateValid = true;
      lastPtoMs = now;
    }
  } else if (pgn == PGN_HOURS) {
    float hours = NAN;
    if (sammath::decodeEngineHours(message.data, hours)) {
      current.engineHours = hours;
      current.engineHoursValid = true;
      lastHoursMs = now;
    }
  }
}

void serviceAlerts() {
  uint32_t alerts = 0;
  if (twai_read_alerts(&alerts, 0) != ESP_OK) return;

  if (alerts & TWAI_ALERT_RX_QUEUE_FULL) ++current.rxQueueFullCount;
  if (alerts & TWAI_ALERT_BUS_ERROR) ++current.busErrorCount;
  if (alerts & TWAI_ALERT_ERR_PASS) ++current.errorPassiveCount;

  if (alerts & TWAI_ALERT_BUS_OFF) {
    ++current.busOffCount;
    current.busOnline = false;
    if (!current.recovering && twai_initiate_recovery() == ESP_OK) {
      current.recovering = true;
    }
  }

  if (alerts & TWAI_ALERT_BUS_RECOVERED) {
    ++current.busRecoveredCount;
    current.recovering = false;
    // A recuperacao deixa o controlador parado. Reinicia a recepcao.
    twai_start();
  }
}
}

namespace canbus {
bool begin() {
  twai_general_config_t general = TWAI_GENERAL_CONFIG_DEFAULT(
      static_cast<gpio_num_t>(pins::CAN_TX),
      static_cast<gpio_num_t>(pins::CAN_RX),
      cfg::CAN_LISTEN_ONLY ? TWAI_MODE_LISTEN_ONLY : TWAI_MODE_NORMAL);
  general.alerts_enabled = TWAI_ALERT_BUS_OFF | TWAI_ALERT_BUS_RECOVERED |
                           TWAI_ALERT_ERR_PASS | TWAI_ALERT_RX_QUEUE_FULL |
                           TWAI_ALERT_BUS_ERROR;
  general.rx_queue_len = 32;
  general.tx_queue_len = cfg::CAN_LISTEN_ONLY ? 0 : 4;

  const twai_timing_config_t timing = timingConfig();
  const twai_filter_config_t filter = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&general, &timing, &filter) != ESP_OK) return false;
  if (twai_start() != ESP_OK) {
    twai_driver_uninstall();
    return false;
  }

  current.driverReady = true;
  return true;
}

void update(uint32_t now) {
  if (!current.driverReady) return;
  serviceAlerts();

  twai_message_t message{};
  uint8_t processed = 0;
  while (!current.recovering && processed < cfg::CAN_MAX_FRAMES_PER_LOOP &&
         twai_receive(&message, 0) == ESP_OK) {
    ++processed;
    ++current.frameCount;
    current.lastFrameMs = now;
    current.busOnline = true;
    parseFrame(message, now);
  }

  if (current.busOnline && sammath::elapsed(now, current.lastFrameMs, cfg::CAN_SIGNAL_TIMEOUT_MS)) {
    current.busOnline = false;
  }
  if (current.engineRpmValid && sammath::elapsed(now, lastRpmMs, cfg::CAN_SIGNAL_TIMEOUT_MS)) {
    current.engineRpmValid = false;
  }
  if (current.vehicleSpeedValid && sammath::elapsed(now, lastSpeedMs, cfg::CAN_SIGNAL_TIMEOUT_MS)) {
    current.vehicleSpeedValid = false;
  }
  if (current.ptoGovernorStateValid && sammath::elapsed(now, lastPtoMs, cfg::CAN_SIGNAL_TIMEOUT_MS)) {
    current.ptoGovernorStateValid = false;
  }
  if (current.engineHoursValid && sammath::elapsed(now, lastHoursMs, cfg::CAN_HOURS_TIMEOUT_MS)) {
    current.engineHoursValid = false;
  }
}

CanSnapshot snapshot(uint32_t now) {
  update(now);
  return current;
}
}
