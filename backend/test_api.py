"""
GridSight - Basic live API smoke tests (Part 12, Step 58)

Requires the Flask server to be running at http://localhost:5000.
Run:  python backend/test_api.py   (or:  pytest backend/test_api.py -v)
"""
import requests

BASE = "http://localhost:5000"


def test_health():
    r = requests.get(f"{BASE}/health", timeout=10)
    assert r.status_code == 200, f"Expected 200 from /health, got {r.status_code}: {r.text}"


def test_forecast_shape():
    r = requests.get(f"{BASE}/forecast?horizon=7", timeout=15)
    assert r.status_code == 200, f"Expected 200 from /forecast, got {r.status_code}: {r.text}"
    data = r.json()
    assert len(data["predictions"]) == 7, f"Expected 7 predictions, got {len(data['predictions'])}"
    assert all("predicted_kwh" in item for item in data["predictions"]), (
        "Every prediction item must contain 'predicted_kwh'"
    )


def test_segments_has_clusters():
    r = requests.get(f"{BASE}/segments", timeout=10)
    assert r.status_code == 200, f"Expected 200 from /segments, got {r.status_code}: {r.text}"
    data = r.json()
    assert len(data["clusters"]) > 0, "Expected at least one cluster in /segments"


def test_anomalies_shape():
    r = requests.get(f"{BASE}/anomalies", timeout=10)
    assert r.status_code == 200, f"Expected 200 from /anomalies, got {r.status_code}: {r.text}"
    data = r.json()
    assert isinstance(data["anomalies"], list), "Expected 'anomalies' to be a list"


def test_report_shape():
    r = requests.get(f"{BASE}/report", timeout=60)
    assert r.status_code == 200, f"Expected 200 from /report, got {r.status_code}: {r.text}"
    data = r.json()
    for key in ("text", "validated", "flagged_numbers"):
        assert key in data, f"Missing '{key}' in /report response"


if __name__ == "__main__":
    test_health()
    test_forecast_shape()
    test_segments_has_clusters()
    test_anomalies_shape()
    test_report_shape()
    print("All tests passed")
