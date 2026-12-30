"""
GridSight - Backend API (Part 7, Member 2)

Same endpoints and response shapes as the implementation guide (Steps 30-33), so Member 3's
report layer and dashboard can plug straight in:

  GET /health                 are the models loaded and is the database reachable?
  GET /forecast?horizon=7     predicted kWh for each of the next `horizon` days
  GET /segments               usage-pattern clusters + the 10 most recent days
  GET /anomalies              the 20 most recent flagged anomalies

Run (from anywhere):   python backend/app.py      then open  http://localhost:5000/health
Different PostgreSQL password? Set the GRIDSIGHT_DB_URL environment variable, or edit DB_URL below.
"""
import os
import json  # not used in this file yet: the /report endpoint Member 3 adds in Part 8 calls json.dumps here
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

app = Flask(__name__)

try:
    from flask_cors import CORS
    CORS(app)
except ImportError:
    print("Note: flask-cors isn't installed. That's fine for the Streamlit dashboard; a browser-based "
          "(React) dashboard would need:  pip install flask-cors")

BASE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

DB_URL = os.environ.get("GRIDSIGHT_DB_URL", "postgresql://postgres:postgres@localhost:5432/gridsight")
engine = create_engine(DB_URL, pool_pre_ping=True, pool_recycle=300)


def load_model(filename, made_by):
    path = os.path.join(BASE_DIR, "models", filename)
    if not os.path.exists(path):
        raise SystemExit(f"Missing models/{filename} - run  python notebooks/{made_by}  first.")
    return joblib.load(path)


forecast_model = load_model("forecasting_model.pkl", "forecast_model.py")
forecast_features = load_model("forecasting_features.pkl", "forecast_model.py")
scaler, km_model, cluster_names = load_model("segmentation_model.pkl", "segmentation_model.py")
anomaly_model = load_model("anomaly_model.pkl", "anomaly_model.py")   # a plain dict, e.g. {"method": "zscore_hourly", ...}


def utc_now_iso():
    return datetime.now(timezone.utc).replace(tzinfo=None).isoformat()


def records(df):
    """DataFrame -> list of plain dicts that jsonify can handle (NaN/NaT become null)."""
    return df.astype(object).where(df.notna(), None).to_dict("records")


@app.errorhandler(OperationalError)
def database_unreachable(e):
    """If PostgreSQL is down or the password is wrong, say so in JSON instead of a Flask error page."""
    reason = str(e.orig).strip().splitlines()[0] if e.orig else "unknown reason"
    return jsonify({"error": f"Can't reach PostgreSQL - is the service running? ({reason})"}), 503

@app.route("/")
def index():
    return jsonify({"service": "GridSight API",
                    "endpoints": ["/health", "/forecast?horizon=7", "/segments", "/anomalies", "/report"]})

# ---------------------------------------------------------------- /health
@app.route("/health")
def health():
    info = {
        "status": "ok",
        "models": {
            "forecast": type(forecast_model).__name__,
            "segmentation": f"{len(cluster_names)} clusters",
            "anomaly": anomaly_model.get("method") if isinstance(anomaly_model, dict) else type(anomaly_model).__name__,
        },
    }
    try:
        with engine.connect() as conn:
            info["database"] = "ok"
            info["readings"] = conn.execute(text("SELECT COUNT(*) FROM readings")).scalar()
            info["anomalies"] = conn.execute(text("SELECT COUNT(*) FROM anomalies")).scalar()
    except Exception as e:
        info["status"] = "degraded"
        info["database"] = "unreachable: " + str(e).strip().splitlines()[0]
        return jsonify(info), 503
    return jsonify(info)


# ---------------------------------------------------------------- /forecast
HISTORY_HOURS = 200      # rows pulled from the database (the guide's value); the model needs at least 169
MIN_HISTORY_HOURS = 169  # lag_168h looks back 168 hours
MAX_HORIZON_DAYS = 14


def next_hour_features(history, ts):
    """The 14 features for hour `ts`, built ONLY from `history` (hourly kW up to ts - 1 hour).

    These are the same definitions the model was trained on (backend/data_prep.py and
    notebooks/forecast_model.py): every rolling window is taken over the PREVIOUS hours only.
    """
    last24 = history[-24:]
    return {
        "hour": ts.hour,
        "day_of_week": ts.dayofweek,
        "is_weekend": int(ts.dayofweek >= 5),
        "month": ts.month,
        "rolling_mean_24h": float(np.mean(last24)),
        "rolling_mean_7d": float(np.mean(history[-168:])),
        "rolling_mean_3h": float(np.mean(history[-3:])),
        "rolling_min_24h": float(np.min(last24)),
        "rolling_max_24h": float(np.max(last24)),
        "lag_1h": history[-1],
        "lag_2h": history[-2],
        "lag_3h": history[-3],
        "lag_24h": history[-24],
        "lag_168h": history[-168],
    }


@app.route("/forecast")
def forecast():
    try:
        horizon = int(request.args.get("horizon", 7))
    except ValueError:
        return jsonify({"error": "horizon must be a whole number of days"}), 400
    if not 1 <= horizon <= MAX_HORIZON_DAYS:
        return jsonify({"error": f"horizon must be between 1 and {MAX_HORIZON_DAYS} days"}), 400

    df = pd.read_sql(
        text("SELECT timestamp, global_active_power FROM readings "
             "WHERE source = 'uci' ORDER BY timestamp DESC LIMIT :n"),
        engine, params={"n": HISTORY_HOURS})
    if len(df) < MIN_HISTORY_HOURS:
        return jsonify({"error": f"Not enough history in the readings table "
                                 f"(need at least {MIN_HISTORY_HOURS} hourly rows, found {len(df)})"}), 503

    series = df.sort_values("timestamp").set_index("timestamp")["global_active_power"].astype(float)
    series = series.ffill().bfill()
    history = series.tolist()
    last_ts = series.index[-1]

    # Forecast day 1 = the first calendar day after the last reading in the database.
    first_day = (last_ts + pd.Timedelta(days=1)).normalize()
    final_hour = first_day + pd.Timedelta(days=horizon) - pd.Timedelta(hours=1)
    n_steps = int((final_hour - last_ts) / pd.Timedelta(hours=1))

    # Recursive forecast: predict one hour, add it to the history, predict the next, and so on.
    hourly = []
    ts = last_ts
    for _ in range(n_steps):
        ts = ts + pd.Timedelta(hours=1)
        row = pd.DataFrame([next_hour_features(history, ts)])[forecast_features]
        pred = max(float(forecast_model.predict(row)[0]), 0.0)   # power can't be negative
        history.append(pred)
        hourly.append((ts, pred))

    # Each hourly prediction is an average in kW, so one hour of it is that many kWh: a day's kWh is the sum of its 24 hours.
    hourly_df = pd.DataFrame(hourly, columns=["ts", "kw"])
    hourly_df = hourly_df[hourly_df["ts"] >= first_day]
    daily = hourly_df.groupby(hourly_df["ts"].dt.date)["kw"].sum()
    predictions = [{"date": str(day), "predicted_kwh": round(float(kwh), 2)} for day, kwh in daily.items()]

    return jsonify({
        "generated_at": utc_now_iso(),
        "horizon_days": horizon,
        "predictions": predictions,
        "model": "xgboost_v1",
    })


# ---------------------------------------------------------------- /segments
@app.route("/segments")
def segments():
    csv_path = os.path.join(BASE_DIR, "data", "daily_segments.csv")
    if not os.path.exists(csv_path):
        return jsonify({"error": "data/daily_segments.csv not found - run  python notebooks/segmentation_model.py"}), 503
    daily = pd.read_csv(csv_path)

    cluster_summary = daily.groupby("cluster_label").agg(
        day_count=("date", "count"), avg_kwh=("total_kwh", "mean")).reset_index()
    cluster_summary["avg_kwh"] = cluster_summary["avg_kwh"].round(2)
    # The guide's Streamlit dashboard (Step 40) reads a column called "label", while Step 32 names it
    # "cluster_label", so both are sent.
    cluster_summary["label"] = cluster_summary["cluster_label"]

    recent_days = daily.tail(10)[["date", "cluster_label", "peak_hour"]].rename(columns={"cluster_label": "cluster"})
    return jsonify({
        "generated_at": utc_now_iso(),
        "clusters": records(cluster_summary),
        "days": records(recent_days),
    })


# ---------------------------------------------------------------- /anomalies
@app.route("/anomalies")
def anomalies():
    result = pd.read_sql(text("SELECT * FROM anomalies ORDER BY timestamp DESC LIMIT 20"), engine)
    result["timestamp"] = result["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%S")
    return jsonify({
        "generated_at": utc_now_iso(),
        "anomalies": records(result),
    })


# ---------------------------------------------------------------- /report
try:
    from backend.genai_report import generate_report
except ImportError:
    from genai_report import generate_report


@app.route("/report")
def report():
    with app.test_client() as client:
        forecast_resp = client.get("/forecast?horizon=7")
        segments_resp = client.get("/segments")
        anomalies_resp = client.get("/anomalies")

    for name, resp in (
        ("forecast", forecast_resp),
        ("segments", segments_resp),
        ("anomalies", anomalies_resp),
    ):
        if resp.status_code != 200:
            detail = resp.get_json(silent=True) or {}
            reason = detail.get("error", f"HTTP {resp.status_code}")
            return jsonify({"error": f"Failed to collect {name} data for report: {reason}"}), 503

    forecast_data = forecast_resp.get_json()
    segments_data = segments_resp.get_json()
    anomalies_data = anomalies_resp.get_json()

    metrics = {
        "forecast": forecast_data,
        "segments": segments_data,
        "anomalies": anomalies_data,
    }
    try:
        result = generate_report(metrics)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 503

    predictions = forecast_data.get("predictions") or []
    if predictions:
        date_range = f"{predictions[0]['date']} to {predictions[-1]['date']}"
    else:
        date_range = "unknown"

    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO reports (date_range, generated_text, source_metrics_json) "
                "VALUES (:date_range, :generated_text, CAST(:source_metrics_json AS JSONB))"
            ),
            {
                "date_range": date_range[:50],
                "generated_text": result["text"],
                "source_metrics_json": json.dumps(metrics),
            },
        )

    return jsonify(result)


# Part 10 will add POST /hardware-reading here.

if __name__ == "__main__":
    # debug=True restarts the server whenever you save this file. Part 10 will need host="0.0.0.0"
    # so the Raspberry Pi can reach it.
    app.run(debug=True, port=5000)
