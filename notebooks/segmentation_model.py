"""
GridSight - Segmentation Model (Part 5, Member 2)
Clusters DAYS (not households) into usage-pattern groups based on daily load-profile features.

Reads:  data/cleaned_hourly.csv        (produced by backend/data_prep.py)
Writes: models/segmentation_model.pkl  (scaler + kmeans model + cluster name mapping)
        data/daily_segments.csv        (per-day cluster labels; used by /segments in backend/app.py)
"""
import os
import joblib
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

script_dir = os.path.dirname(os.path.abspath(__file__))
data_path = os.path.join(script_dir, "..", "data", "cleaned_hourly.csv")
model_path = os.path.join(script_dir, "..", "models", "segmentation_model.pkl")
segments_csv_path = os.path.join(script_dir, "..", "data", "daily_segments.csv")

# --- Step 21: one row per day, with load-profile features ---
df = pd.read_csv(data_path, index_col=0, parse_dates=True)
df["date"] = df.index.date

records = []
for date, group in df.groupby("date"):
    total_kwh = group["Global_active_power"].sum()
    records.append({
        "date": date,
        "total_kwh": total_kwh,
        "peak_hour": group["Global_active_power"].idxmax().hour if len(group) else None,
        "peak_to_avg_ratio": group["Global_active_power"].max() / (group["Global_active_power"].mean() + 1e-6),
        "weekday_flag": 1 if group.index[0].dayofweek < 5 else 0,
        "hourly_variance": group["Global_active_power"].var(),
        "kitchen_share": group["Sub_metering_1"].sum() / (total_kwh + 1e-6),
        "laundry_share": group["Sub_metering_2"].sum() / (total_kwh + 1e-6),
        "waterheater_ac_share": group["Sub_metering_3"].sum() / (total_kwh + 1e-6),
    })
daily = pd.DataFrame(records)

# --- Step 22: standardize (required so total_kwh doesn't dominate distance) ---
feature_cols = ["total_kwh", "peak_hour", "peak_to_avg_ratio", "weekday_flag",
                 "hourly_variance", "kitchen_share", "laundry_share", "waterheater_ac_share"]
X = daily[feature_cols].fillna(0)
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# --- Step 23: pick k via elbow + silhouette ---
print("Evaluating cluster counts:")
best_k, best_score = None, -1
for k in range(2, 8):
    km_try = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = km_try.fit_predict(X_scaled)
    score = silhouette_score(X_scaled, labels)
    print(f"  k={k}  inertia={km_try.inertia_:.1f}  silhouette={score:.3f}")
    if score > best_score:
        best_k, best_score = k, score
print(f"-> Best silhouette score at k={best_k} (override final_k below if you disagree after reading the printout)")

# --- Step 24: fit final model ---
final_k = best_k
km = KMeans(n_clusters=final_k, random_state=42, n_init=10)
daily["cluster"] = km.fit_predict(X_scaled)

print("\nPer-cluster averages (use this to assign real names below):")
print(daily.groupby("cluster")[feature_cols].mean())

# TODO: after reading the printout above, replace with real labels, e.g.:
# cluster_names = {0: "steady_baseline", 1: "high_morning_peak", 2: "erratic", 3: "low_usage_away"}
cluster_names = {0: "active_day", 1: "quiet_day"}
daily["cluster_label"] = daily["cluster"].map(cluster_names)

daily.to_csv(segments_csv_path, index=False)
joblib.dump((scaler, km, cluster_names), model_path)
print(f"\nSaved {len(daily)} labeled days to {segments_csv_path}")
print(f"Saved model to {model_path}")
