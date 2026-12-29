"""Offline tests for the Part 8 GenAI numeric guardrail (no live API or DB required)."""
import os
import sys

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from backend.genai_report import generate_report, validate_numbers

SAMPLE_METRICS = {
    "forecast": {
        "horizon_days": 7,
        "predictions": [
            {"date": "2010-11-27", "predicted_kwh": 24.50},
            {"date": "2010-12-03", "predicted_kwh": 19.8},
        ],
        "model": "xgboost_v1",
    },
    "segments": {
        "clusters": [
            {"cluster_label": "active_day", "day_count": 100, "avg_kwh": 28.4, "label": "active_day"},
        ],
        "days": [
            {"date": "2010-11-26", "cluster": "active_day", "peak_hour": 19},
        ],
    },
    "anomalies": {
        "anomalies": [
            {
                "anomaly_id": 12,
                "timestamp": "2010-11-26T21:00:00",
                "metric": "Global_active_power",
                "expected_value": 1.4,
                "actual_value": 5.6,
                "deviation_score": -4.2,
                "method": "zscore_hourly",
                "synthetic_flag": False,
            }
        ],
    },
}


def test_validate_numbers_passes_when_all_numbers_exist():
    text = (
        "Over the next 7 days starting 2010-11-27, expected usage starts at 24.5 kWh "
        "and ends at 19.80 kWh on 2010-12-03. Recent busy days averaged 28.4 kWh, "
        "with one unusual reading of 5.6 kW instead of the usual 1.4 kW (a difference score of 4.2)."
    )
    is_valid, bad_numbers = validate_numbers(text, SAMPLE_METRICS)
    assert is_valid is True
    assert bad_numbers == []


def test_validate_numbers_catches_injected_hallucinated_number():
    text = (
        "Over the next 7 days, daily usage is expected to reach 24.5 kWh, "
        "which is 38% higher than last month and could hit 99.9 kWh."
    )
    is_valid, bad_numbers = validate_numbers(text, SAMPLE_METRICS)
    assert is_valid is False
    assert bad_numbers == ["38", "99.9"]


def test_validate_numbers_ignores_booleans():
    metrics = {"flag": False, "other": True}
    is_valid, bad_numbers = validate_numbers("There were 0 issues and 1 alert.", metrics)
    assert is_valid is False
    assert bad_numbers == ["0", "1"]


def test_generate_report_clean_output():
    calls = []

    def mock_generator(prompt: str) -> str:
        calls.append(prompt)
        return (
            "Over the next 7 days from 2010-11-27 to 2010-12-03, expected daily usage "
            "ranges from 24.5 kWh to 19.8 kWh. Busy days recently averaged 28.4 kWh, "
            "and one late reading reached 5.6 kW instead of the usual 1.4 kW."
        )

    result = generate_report(SAMPLE_METRICS, _generator=mock_generator)
    assert len(calls) == 1
    assert result["validated"] is True
    assert result["flagged_numbers"] == []
    assert "24.5 kWh" in result["text"]


def test_generate_report_rejects_and_regenerates_on_bad_number():
    responses = [
        "Expect around 42.7 kWh over the next 7 days, much higher than 28.4 kWh.",
        "Over the next 7 days starting 2010-11-27, expected usage is 24.5 kWh and 19.8 kWh on 2010-12-03.",
    ]
    calls = []

    def mock_generator(prompt: str) -> str:
        calls.append(prompt)
        return responses[len(calls) - 1]

    result = generate_report(SAMPLE_METRICS, _generator=mock_generator)
    assert len(calls) == 2
    assert "42.7" in calls[1]
    assert result["validated"] is True
    assert result["flagged_numbers"] == []
    assert result["text"] == responses[1]


def test_generate_report_flags_persistent_bad_number_after_retry():
    calls = []

    def mock_generator(prompt: str) -> str:
        calls.append(prompt)
        return "Usage may surge to 88.5 kWh over the next 7 days."

    result = generate_report(SAMPLE_METRICS, _generator=mock_generator)
    assert len(calls) == 2
    assert "88.5" in calls[1]
    assert result["validated"] is False
    assert result["flagged_numbers"] == ["88.5"]
