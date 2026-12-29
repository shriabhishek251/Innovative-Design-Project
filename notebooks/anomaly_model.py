"""
GridSight - Anomaly Detection Model (Part 6, Member 2) - v2

Reads:  data/cleaned_hourly.csv
Writes: models/anomaly_model.pkl      (the winning detector, saved as a plain dict - see bottom of file)
        data/detected_anomalies.csv  (historical rows it flagged, shaped like the `anomalies` table)

Three detectors race on the same fake-fault test:
  zscore_24h     compare each hour to the previous 24 hours         (the guide's baseline)
  zscore_hourly  compare each hour to what's normal for THAT hour   (weekday/weekend kept separate)
  iforest        Isolation Forest on power/voltage/rolling stats    (the guide's multivariate method)

Why the hourly one: a 24-hour window spans night lows AND evening peaks, so its "normal band" is
wide, and a 4x spike at 3am still looks ordinary. Knowing the time of day gives the detector context.

Method notes (same as v1):
  - rolling stats are recomputed on whichever copy of the data a detector is judging, so the
    fake-fault test never leans on stats borrowed from the clean data
  - the hourly baseline is fit on your REAL data only, then used to judge the corrupted copy
  - the saved model is never one that was trained on fake faults
"""
import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.metrics import precision_score, recall_score, f1_score

script_dir = os.path.dirname(os.path.abspath(__file__))
data_path = os.path.join(script_dir, "..", "data", "cleaned_hourly.csv")
model_path = os.path.join(script_dir, "..", "models", "anomaly_model.pkl")
detected_csv_path = os.path.join(script_dir, "..", "data", "detected_anomalies.csv")

IFOREST_FEATURES = ["Global_active_power", "Global_reactive_power", "Voltage",
                     "Global_intensity", "rolling_mean", "rolling_std"]
THRESHOLDS = [3, 4, 5]   # how many "standard deviations away" counts as an anomaly
MIN_STD = 0.1            # kW floor: stops a very quiet hour turning a tiny wobble into a huge score


def add_rolling_features(frame):
    """Guide Step 25: rolling mean / std / z-score over the previous 24 hours."""
    frame = frame.copy()
    frame["rolling_mean"] = frame["Global_active_power"].rolling(24, min_periods=1).mean()
    frame["rolling_std"] = frame["Global_active_power"].rolling(24, min_periods=1).std().fillna(0.1)
    frame["z_score"] = (frame["Global_active_power"] - frame["rolling_mean"]) / (frame["rolling_std"] + 1e-6)
    return frame


def _slot(frame):
    """(is_weekend, hour_of_day) for every row, as plain integer arrays."""
    weekend = np.asarray(frame.index.dayofweek >= 5, dtype=int)
    hour = np.asarray(frame.index.hour, dtype=int)
    return weekend, hour


def fit_hourly_baseline(frame):
    """What's normal for each hour of the day: mean and spread of Global_active_power,
    kept separately for weekdays (row 0) and weekends (row 1). Plain lists, so it loads anywhere."""
    weekend, hour = _slot(frame)
    power = frame["Global_active_power"]
    grouped = power.groupby([weekend, hour])
    mean = grouped.mean().unstack().reindex(index=[0, 1], columns=range(24)).fillna(power.mean())
    std = grouped.std().unstack().reindex(index=[0, 1], columns=range(24)).fillna(power.std())
    return {"unit": "kW", "min_std": MIN_STD, "mean": mean.values.tolist(), "std": std.values.tolist()}


def add_hourly_features(frame, baseline):
    """Expected value for each row's hour-of-day, and how far off the actual value is."""
    frame = frame.copy()
    weekend, hour = _slot(frame)
    mean = np.array(baseline["mean"])[weekend, hour]
    std = np.maximum(np.array(baseline["std"])[weekend, hour], baseline["min_std"])
    frame["hourly_expected"] = mean
    frame["hourly_z"] = (frame["Global_active_power"].to_numpy() - mean) / std
    return frame


def flag_iforest(frame, contamination=0.02, random_state=42):
    features = frame[IFOREST_FEATURES].fillna(0)
    iso = IsolationForest(contamination=contamination, random_state=random_state)
    preds = (iso.fit_predict(features) == -1).astype(int)
    return preds, iso


# --- your real data: build every detector's inputs ---
df = pd.read_csv(data_path, index_col=0, parse_dates=True)
df = add_rolling_features(df)
baseline = fit_hourly_baseline(df)            # fit on REAL data only
df = add_hourly_features(df, baseline)
df["iforest_flag"], _ = flag_iforest(df)
n_days = len(df) / 24

# --- Step 28: inject fake faults into a COPY, to measure against a known answer ---
np.random.seed(42)
df_test = df.copy()
df_test["is_synthetic_anomaly"] = 0
n_synthetic = int(len(df_test) * 0.01)
synthetic_idx = np.random.choice(df_test.index, size=n_synthetic, replace=False)
for idx in synthetic_idx:
    factor = np.random.uniform(3, 5)
    df_test.loc[idx, "Global_active_power"] *= factor
    df_test.loc[idx, "is_synthetic_anomaly"] = 1

# every detector re-judges the CORRUPTED copy (the hourly one with the baseline from real data)
df_test = add_rolling_features(df_test)
df_test = add_hourly_features(df_test, baseline)
df_test["iforest_flag"], _ = flag_iforest(df_test)
truth = df_test["is_synthetic_anomaly"]


def score(pred):
    return (precision_score(truth, pred, zero_division=0),
            recall_score(truth, pred, zero_division=0),
            f1_score(truth, pred, zero_division=0))


Z_COLUMNS = {"zscore_24h": "z_score", "zscore_hourly": "hourly_z"}
results = []
for name, zcol in Z_COLUMNS.items():
    for t in THRESHOLDS:
        p, r, f1 = score((df_test[zcol].abs() > t).astype(int))
        alerts = (df[zcol].abs() > t).sum() / n_days * 30
        results.append({"method": name, "threshold": t, "precision": p, "recall": r, "f1": f1, "alerts": alerts})
p, r, f1 = score(df_test["iforest_flag"])
results.append({"method": "iforest", "threshold": None, "precision": p, "recall": r, "f1": f1,
                "alerts": df["iforest_flag"].sum() / n_days * 30})

print(f"Fake faults injected: {n_synthetic} of {len(df_test)} hours.  "
      f"'alerts/30d' = how often each setting fires on your real, untouched data.\n")
print(f"{'method':<15}{'threshold':>10}{'precision':>11}{'recall':>8}{'f1':>6}{'alerts/30d':>12}")
for r in results:
    thr = "-" if r["threshold"] is None else str(r["threshold"])
    print(f"{r['method']:<15}{thr:>10}{r['precision']:>11.2f}{r['recall']:>8.2f}{r['f1']:>6.2f}{r['alerts']:>12.1f}")

best = max(results, key=lambda r: r["f1"])
best_label = best["method"] if best["threshold"] is None else f"{best['method']} at threshold {best['threshold']}"
print(f"\n-> best F1: {best_label}")
print("   Precision reads low because your real data already contains genuine spikes the answer key "
      "doesn't know about; they count as 'false alarms'. Trust recall and alerts/30d more.")

# Ceiling check: a fake fault that still looks normal for its hour can't be caught by anything watching power
weekend, hour = _slot(df)
slot_p99 = df["Global_active_power"].groupby([weekend, hour]).transform(lambda s: s.quantile(0.99))
faulty_values = df_test.loc[synthetic_idx, "Global_active_power"].to_numpy()
catchable = (faulty_values > slot_p99.loc[synthetic_idx].to_numpy()).mean()
print(f"   Ceiling: only {catchable:.0%} of the fake faults ended up above the 99th percentile of real readings "
      f"for their hour. The rest look normal for that time of day, so recall near {catchable:.2f} is about "
      f"the best any power-only detector can do at a ~1% alert rate.")

# --- Step 29: fit the FINAL detector on your real (non-corrupted) data, and save it ---
final = next(r for r in results if r["method"] == "zscore_hourly" and r["threshold"] == 4)   # to force a different row of the table, e.g.:
               # final = next(r for r in results if r["method"] == "zscore_hourly" and r["threshold"] == 3)

if final["method"] == "iforest":
    flags, model = flag_iforest(df)
    is_anomaly = flags == 1
    expected = df["rolling_mean"].to_numpy()
    deviation = -model.score_samples(df[IFOREST_FEATURES].fillna(0))   # higher = more unusual
    to_save = {"method": "iforest", "model": model, "features": IFOREST_FEATURES}
elif final["method"] == "zscore_hourly":
    is_anomaly = (df["hourly_z"].abs() > final["threshold"]).to_numpy()
    expected = df["hourly_expected"].to_numpy()
    deviation = df["hourly_z"].to_numpy()
    to_save = {"method": "zscore_hourly", "threshold": final["threshold"], "baseline": baseline}
else:
    is_anomaly = (df["z_score"].abs() > final["threshold"]).to_numpy()
    expected = df["rolling_mean"].to_numpy()
    deviation = df["z_score"].to_numpy()
    to_save = {"method": "zscore_24h", "window": 24, "threshold": final["threshold"]}

flagged = pd.DataFrame({
    "timestamp": df.index[is_anomaly],
    "metric": "Global_active_power",
    "expected_value": expected[is_anomaly],
    "actual_value": df["Global_active_power"].to_numpy()[is_anomaly],
    "deviation_score": deviation[is_anomaly],
    "method": final["method"],
    "synthetic_flag": False,
})

flagged.to_csv(detected_csv_path, index=False)
joblib.dump(to_save, model_path)

print(f"\nSaved '{final['method']}' as the final detector.")
print(f"Saved {len(flagged)} flagged historical rows to {detected_csv_path}")
print(f"Saved model to {model_path}")