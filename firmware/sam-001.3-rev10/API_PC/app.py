"""API local e painel de demonstracao do SAM-001.3."""

from __future__ import annotations

import csv
import json
import os
import threading
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request


CSV_FIELDS = [
    "server_received_at",
    "device_id",
    "operator_id",
    "equipment_type",
    "firmware_version",
    "sequence",
    "timestamp_unix",
    "uptime_ms",
    "motor_temperature_c",
    "ambient_temperature_c",
    "humidity_pct",
    "roll_deg",
    "pitch_deg",
    "tilt_deg",
    "vibration_rms_g",
    "impact_peak_g",
    "pressure_bar",
    "pressure_sensor_voltage_v",
    "can_online",
    "engine_rpm",
    "vehicle_speed_kmh",
    "engine_hours",
    "pto_governor_state",
    "alert_level",
    "alert_code",
    "wifi_rssi",
]


DASHBOARD_HTML = r"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>SAM-001.3 — Telemetria</title>
  <style>
    :root { color-scheme: dark; --bg:#07111e; --card:#102238; --line:#24405f; --ok:#42d392; --bad:#ff667a; --muted:#9eb3c9; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,sans-serif; background:linear-gradient(145deg,#06101d,#0d2035); color:#edf6ff; }
    main { width:min(1100px,94vw); margin:32px auto; }
    header { display:flex; justify-content:space-between; align-items:end; gap:16px; margin-bottom:20px; }
    h1 { margin:0; font-size:clamp(1.8rem,5vw,3rem); }
    #connection { color:var(--muted); }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:14px; }
    .card { padding:18px; border:1px solid var(--line); border-radius:16px; background:rgba(16,34,56,.92); box-shadow:0 12px 30px #0005; }
    .label { color:var(--muted); font-size:.9rem; }
    .value { margin-top:8px; font-size:1.7rem; font-weight:750; }
    .wide { grid-column:1/-1; }
    pre { overflow:auto; max-height:280px; white-space:pre-wrap; color:#bde0ff; }
    .ok { color:var(--ok); } .bad { color:var(--bad); }
  </style>
</head>
<body><main>
  <header><div><div class="label">Monitoramento de equipamento</div><h1>SAM-001.3</h1></div><div id="connection">Aguardando dados…</div></header>
  <section class="grid">
    <article class="card"><div class="label">Temperatura localizada</div><div class="value" id="motor">—</div></article>
    <article class="card"><div class="label">Ambiente / umidade</div><div class="value" id="ambient">—</div></article>
    <article class="card"><div class="label">Pressão</div><div class="value" id="pressure">—</div></article>
    <article class="card"><div class="label">Inclinação</div><div class="value" id="tilt">—</div></article>
    <article class="card"><div class="label">CAN — motor</div><div class="value" id="rpm">—</div></article>
    <article class="card"><div class="label">CAN — velocidade</div><div class="value" id="speed">—</div></article>
    <article class="card"><div class="label">Alerta</div><div class="value" id="alert">—</div></article>
    <article class="card"><div class="label">Sequência / firmware</div><div class="value" id="sequence">—</div></article>
    <article class="card wide"><div class="label">Pacote JSON mais recente</div><pre id="raw">Sem telemetria recebida.</pre></article>
  </section>
</main>
<script>
  const val = (x, unit='') => (x === null || x === undefined) ? '—' : `${x}${unit}`;
  async function update() {
    try {
      const response = await fetch('/telemetry/latest', {cache:'no-store'});
      if (!response.ok) throw new Error('sem dados');
      const d = await response.json();
      document.querySelector('#connection').textContent = `Recebido: ${d._server_received_at || 'agora'}`;
      document.querySelector('#connection').className = 'ok';
      document.querySelector('#motor').textContent = val(d.motor?.temperature_c, ' °C');
      document.querySelector('#ambient').textContent = `${val(d.environment?.temperature_c, ' °C')} / ${val(d.environment?.humidity_pct, ' %')}`;
      document.querySelector('#pressure').textContent = val(d.pressure?.bar, ' bar');
      document.querySelector('#tilt').textContent = `${val(d.motion?.tilt_deg, '°')} (R ${val(d.motion?.roll_deg, '°')} / P ${val(d.motion?.pitch_deg, '°')})`;
      document.querySelector('#rpm').textContent = val(d.can?.engine_rpm, ' rpm');
      document.querySelector('#speed').textContent = val(d.can?.vehicle_speed_kmh, ' km/h');
      const alert = document.querySelector('#alert');
      alert.textContent = `${d.alert?.level || '—'} — ${d.alert?.code || '—'}`;
      alert.className = `value ${d.alert?.active ? 'bad' : 'ok'}`;
      document.querySelector('#sequence').textContent = `#${d.sequence ?? '—'} / ${d.firmware_version ?? '—'}`;
      document.querySelector('#raw').textContent = JSON.stringify(d, null, 2);
    } catch (_) {
      document.querySelector('#connection').textContent = 'Aguardando o primeiro pacote…';
      document.querySelector('#connection').className = 'bad';
    }
  }
  update(); setInterval(update, 1000);
</script></body></html>"""


def nested(payload: dict[str, Any], *path: str) -> Any:
    value: Any = payload
    for key in path:
        if not isinstance(value, dict):
            return None
        value = value.get(key)
    return value


def flatten(payload: dict[str, Any], received_at: str) -> dict[str, Any]:
    return {
        "server_received_at": received_at,
        "device_id": payload.get("device_id"),
        "operator_id": payload.get("operator_id"),
        "equipment_type": payload.get("equipment_type"),
        "firmware_version": payload.get("firmware_version"),
        "sequence": payload.get("sequence"),
        "timestamp_unix": payload.get("timestamp_unix"),
        "uptime_ms": payload.get("uptime_ms"),
        "motor_temperature_c": nested(payload, "motor", "temperature_c"),
        "ambient_temperature_c": nested(payload, "environment", "temperature_c"),
        "humidity_pct": nested(payload, "environment", "humidity_pct"),
        "roll_deg": nested(payload, "motion", "roll_deg"),
        "pitch_deg": nested(payload, "motion", "pitch_deg"),
        "tilt_deg": nested(payload, "motion", "tilt_deg"),
        "vibration_rms_g": nested(payload, "motion", "vibration_rms_g"),
        "impact_peak_g": nested(payload, "motion", "impact_peak_g"),
        "pressure_bar": nested(payload, "pressure", "bar"),
        "pressure_sensor_voltage_v": nested(payload, "pressure", "sensor_voltage_v"),
        "can_online": nested(payload, "can", "online"),
        "engine_rpm": nested(payload, "can", "engine_rpm"),
        "vehicle_speed_kmh": nested(payload, "can", "vehicle_speed_kmh"),
        "engine_hours": nested(payload, "can", "engine_hours"),
        "pto_governor_state": nested(payload, "can", "pto_governor_state"),
        "alert_level": nested(payload, "alert", "level"),
        "alert_code": nested(payload, "alert", "code"),
        "wifi_rssi": nested(payload, "health", "wifi_rssi"),
    }


def create_app(data_dir: str | Path | None = None, api_key: str | None = None) -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024

    storage = Path(data_dir or os.environ.get("SAM_DATA_DIR", "data")).resolve()
    storage.mkdir(parents=True, exist_ok=True)
    jsonl_path = storage / "telemetry.jsonl"
    csv_path = storage / "telemetry.csv"
    required_key = os.environ.get("SAM_API_KEY", "") if api_key is None else api_key
    write_lock = threading.Lock()
    recent: deque[dict[str, Any]] = deque(maxlen=100)

    if jsonl_path.exists():
        try:
            for line in jsonl_path.read_text(encoding="utf-8").splitlines()[-100:]:
                recent.append(json.loads(line))
        except (OSError, json.JSONDecodeError):
            pass

    @app.get("/")
    def dashboard() -> Response:
        return Response(DASHBOARD_HTML, mimetype="text/html")

    @app.get("/health")
    def health():
        return jsonify(
            ok=True,
            service="sam-001-api",
            stored_packets=len(recent),
            server_time=datetime.now(timezone.utc).isoformat(),
        )

    @app.post("/telemetry")
    def receive_telemetry():
        if required_key and request.headers.get("X-API-Key", "") != required_key:
            return jsonify(ok=False, error="unauthorized"), 401
        if not request.is_json:
            return jsonify(ok=False, error="content_type_must_be_application_json"), 415

        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify(ok=False, error="json_object_required"), 400
        if not isinstance(payload.get("device_id"), str) or not payload["device_id"].strip():
            return jsonify(ok=False, error="device_id_required"), 422
        if not isinstance(payload.get("sequence"), int):
            return jsonify(ok=False, error="integer_sequence_required"), 422

        received_at = datetime.now(timezone.utc).isoformat()
        stored = dict(payload)
        stored["_server_received_at"] = received_at
        row = flatten(payload, received_at)

        with write_lock:
            with jsonl_path.open("a", encoding="utf-8") as jsonl_file:
                jsonl_file.write(json.dumps(stored, ensure_ascii=False, separators=(",", ":")) + "\n")

            write_header = not csv_path.exists() or csv_path.stat().st_size == 0
            with csv_path.open("a", encoding="utf-8", newline="") as csv_file:
                writer = csv.DictWriter(csv_file, fieldnames=CSV_FIELDS, extrasaction="ignore")
                if write_header:
                    writer.writeheader()
                writer.writerow(row)
            recent.append(stored)

        return jsonify(ok=True, received_sequence=payload["sequence"]), 202

    @app.get("/telemetry/latest")
    def latest_telemetry():
        if not recent:
            return jsonify(ok=False, error="no_telemetry_yet"), 404
        return jsonify(recent[-1])

    @app.get("/telemetry/recent")
    def recent_telemetry():
        try:
            limit = max(1, min(int(request.args.get("limit", "20")), 100))
        except ValueError:
            return jsonify(ok=False, error="invalid_limit"), 400
        return jsonify(list(recent)[-limit:])

    return app


if __name__ == "__main__":
    create_app().run(host="0.0.0.0", port=5000, debug=False, threaded=True)
