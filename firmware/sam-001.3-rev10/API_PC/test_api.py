import csv
import tempfile
import unittest
from pathlib import Path

from app import create_app


SAMPLE = {
    "device_id": "SAM-001.3-TEST",
    "operator_id": "teste",
    "equipment_type": "bancada",
    "firmware_version": "test",
    "sequence": 7,
    "uptime_ms": 1234,
    "timestamp_unix": None,
    "motor": {"temperature_c": 25.5},
    "environment": {"temperature_c": 24.0, "humidity_pct": 51.0},
    "motion": {"roll_deg": 1.2, "pitch_deg": 2.3, "tilt_deg": 2.3},
    "pressure": {"bar": 0.0, "sensor_voltage_v": 0.5},
    "can": {"online": True, "engine_rpm": 1800.0, "vehicle_speed_kmh": 12.5},
    "alert": {"level": "normal", "code": "NONE"},
    "health": {"wifi_rssi": -52},
}


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app(self.tmp.name, api_key="")
        self.client = self.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def test_health(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["ok"])

    def test_post_latest_and_files(self):
        response = self.client.post("/telemetry", json=SAMPLE)
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.get_json()["received_sequence"], 7)

        latest = self.client.get("/telemetry/latest")
        self.assertEqual(latest.status_code, 200)
        self.assertEqual(latest.get_json()["can"]["engine_rpm"], 1800.0)

        data_dir = Path(self.tmp.name)
        self.assertTrue((data_dir / "telemetry.jsonl").exists())
        with (data_dir / "telemetry.csv").open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        self.assertEqual(rows[0]["device_id"], "SAM-001.3-TEST")
        self.assertEqual(rows[0]["engine_rpm"], "1800.0")

    def test_validation(self):
        self.assertEqual(self.client.post("/telemetry", data="x").status_code, 415)
        self.assertEqual(self.client.post("/telemetry", json={}).status_code, 422)

    def test_optional_api_key(self):
        protected = create_app(self.tmp.name, api_key="segredo").test_client()
        self.assertEqual(protected.post("/telemetry", json=SAMPLE).status_code, 401)
        self.assertEqual(
            protected.post("/telemetry", json=SAMPLE, headers={"X-API-Key": "segredo"}).status_code,
            202,
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
