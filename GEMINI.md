# GridSight — Project Context & Guardrails (`GEMINI.md`)

## Project Overview & Team Ownership

**GridSight** — AI-Driven Household Energy Forecasting, Anomaly Detection & Insight Generation (3-member VIT Chennai IDP team).

| Member | Name | Scope |
|---|---|---|
| Member 1 | **Rishabh** | Data preparation & forecasting (`backend/data_prep.py`, `notebooks/forecast_model.py`, `models/forecasting_*.pkl`) |
| Member 2 | **Abhishek** | Segmentation, anomaly detection, core Flask API, DB setup & hardware ingestion (`notebooks/segmentation_model.py`, `notebooks/anomaly_model.py`, `db/*`, `backend/app.py`, `models/*`) |
| Member 3 | **Chaitanya** | GenAI report layer & React frontend (`backend/genai_report.py`, `backend/report_routes.py`, `frontend/`) |

---

## Backend Stack & API Contract

- **Stack**: Flask `3.1.3`, SQLAlchemy `2.0.52`, PostgreSQL (`psycopg2-binary==2.9.12`)
- **Database URL env var**: `GRIDSIGHT_DB_URL` (default: `postgresql://postgres:postgres@localhost:5432/gridsight`)
- **Port**: `5000` (`app.run(debug=True, port=5000)` on `127.0.0.1`; Part 10 will change to `host="0.0.0.0"`)
- **CORS**: `backend/app.py` optionally wraps `app` with `flask_cors.CORS(app)` inside `try/except ImportError`. `flask-cors` is **not** yet in `requirements.txt` (install locally or proxy through Vite dev server).
- **Database error handler**: `@app.errorhandler(OperationalError)` returns HTTP `503` with `{"error": "Can't reach PostgreSQL - is the service running? (<first line>)"}`.

### Existing Endpoints & Exact JSON Response Shapes

1. **`GET /`** — `200 OK`
   ```json
   {
     "service": "GridSight API",
     "endpoints": ["/health", "/forecast?horizon=7", "/segments", "/anomalies"]
   }
   ```

2. **`GET /health`**
   - `200 OK`:
     ```json
     {
       "status": "ok",
       "models": {
         "forecast": "<type(forecast_model).__name__>",
         "segmentation": "<n> clusters",
         "anomaly": "<anomaly_model.get('method') or type name>"
       },
       "database": "ok",
       "readings": 0,
       "anomalies": 0
     }
     ```
   - `503 Service Unavailable` (on DB failure):
     ```json
     {
       "status": "degraded",
       "models": { "forecast": "...", "segmentation": "...", "anomaly": "..." },
       "database": "unreachable: <first line>"
     }
     ```

3. **`GET /forecast?horizon=1..14`** (`horizon` optional int, default `7`)
   - `200 OK`:
     ```json
     {
       "generated_at": "<naive UTC ISO-8601>",
       "horizon_days": 7,
       "predictions": [
         { "date": "YYYY-MM-DD", "predicted_kwh": 0.0 }
       ],
       "model": "xgboost_v1"
     }
     ```
   - `400 Bad Request`: non-integer `horizon` or outside `1..14`
   - `503 Service Unavailable`: fewer than `169` `'uci'` hourly rows in `readings`

4. **`GET /segments`** (reads `data/daily_segments.csv` — NOT PostgreSQL)
   - `200 OK`:
     ```json
     {
       "generated_at": "<naive UTC ISO-8601>",
       "clusters": [
         { "cluster_label": "string", "day_count": 0, "avg_kwh": 0.0, "label": "string" }
       ],
       "days": [
         { "date": "YYYY-MM-DD", "cluster": "string", "peak_hour": 0 }
       ]
     }
     ```
     (`clusters[].label` duplicates `cluster_label`; `days` returns the last 10 rows with `cluster_label` renamed to `cluster`; `peak_hour` may be `null`.)
   - `503 Service Unavailable`: `data/daily_segments.csv` missing

5. **`GET /anomalies`** (runs `SELECT * FROM anomalies ORDER BY timestamp DESC LIMIT 20`)
   - `200 OK`:
     ```json
     {
       "generated_at": "<naive UTC ISO-8601>",
       "anomalies": [
         {
           "anomaly_id": 1,
           "timestamp": "YYYY-MM-DDTHH:MM:SS",
           "metric": "Global_active_power",
           "expected_value": 0.0,
           "actual_value": 0.0,
           "deviation_score": 0.0,
           "method": "zscore_hourly",
           "synthetic_flag": false
         }
       ]
     }
     ```
     (Nullable fields serialize as `null`.)

### Known Backend Caveats (Read-Only Reference)

- `backend/app.py` loads all 4 `models/*.pkl` files at module import time (`SystemExit` if missing).
- `GET /anomalies` calls `.dt.strftime(...)` unconditionally and crashes with `AttributeError` when the table is empty; it also has no date-range or limit query parameters.
- `GET /forecast` filters `WHERE source = 'uci'` only and anchors day 1 to the day after the last DB timestamp.
- `GET /segments` depends on gitignored `data/daily_segments.csv` (not present in a fresh clone).
- `db/setup_local_db.py` creates the DB, runs `db/schema.sql`, and loads `readings` and `anomalies` only; `daily_features` is never populated.

---

## Database Schema (`db/schema.sql`, PostgreSQL)

- **`readings`** (indexed on `timestamp` via `idx_readings_timestamp`):
  - `reading_id SERIAL PRIMARY KEY`
  - `timestamp TIMESTAMP NOT NULL`
  - `global_active_power FLOAT`
  - `global_reactive_power FLOAT`
  - `voltage FLOAT`
  - `global_intensity FLOAT`
  - `sub_metering_1 FLOAT`
  - `sub_metering_2 FLOAT`
  - `sub_metering_3 FLOAT`
  - `source VARCHAR(20) DEFAULT 'uci'` (`'uci'` or `'sensor'`)
- **`daily_features`**:
  - `date DATE PRIMARY KEY`
  - `total_kwh FLOAT`
  - `peak_hour INT`
  - `peak_to_avg_ratio FLOAT`
  - `weekday_flag BOOLEAN`
  - `season INT`
  - `rolling_7d_avg FLOAT`
  - `cluster_label VARCHAR(30)`
- **`anomalies`**:
  - `anomaly_id SERIAL PRIMARY KEY`
  - `timestamp TIMESTAMP`
  - `metric VARCHAR(50)`
  - `expected_value FLOAT`
  - `actual_value FLOAT`
  - `deviation_score FLOAT`
  - `method VARCHAR(30)`
  - `synthetic_flag BOOLEAN DEFAULT FALSE`
- **`reports`**:
  - `report_id SERIAL PRIMARY KEY`
  - `date_range VARCHAR(50)` *(keep formatted ranges concise, e.g., `YYYY-MM-DD to YYYY-MM-DD`)*
  - `generated_text TEXT`
  - `source_metrics_json JSONB`
  - `created_at TIMESTAMP DEFAULT NOW()`

---

## Strict Member 3 Scope Isolation

- **DO NOT MODIFY**:
  - `backend/data_prep.py`
  - `notebooks/*`
  - `models/*`
  - `db/schema.sql`
  - `db/setup_local_db.py`
  - `db/load_data.py`
- **Backend boundary**:
  - Place Member 3 backend logic in `backend/genai_report.py` and `backend/report_routes.py` (Flask Blueprint).
  - Limit edits in `backend/app.py` to minimal Blueprint registration lines to avoid merge conflicts with Member 2's Part 10 (`POST /hardware-reading`, `host="0.0.0.0"`).
  - **No HTTP loopback calls**: Never call `requests.get("http://localhost:5000/...")` inside Flask routes; gather forecast, segment, and anomaly metrics in-process (via shared helpers or direct DB/function calls).
- **Frontend boundary**:
  - Keep all frontend code inside `frontend/` using **React + Vite + Tailwind CSS v4 + Recharts + Lucide React + Axios**.
  - Design a distinct **GridSight** utility/energy dashboard UI with a fresh visual language (do NOT copy or reuse ZeroRisk styling/layout).

---

## GenAI Numeric Guardrail Contract

- **Default model**: `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`.

1. **System prompt rules**:
   - Explicitly forbid calculating, estimating, deriving new totals/averages/percentages, or inventing any numbers.
   - Explicitly forbid ML jargon: `MAPE`, `cluster`, `z-score`, `isolation forest`.
   - Write plain, homeowner-friendly utility insights grounded strictly in the provided JSON metrics.
2. **Deterministic verification**:
   - Every generated report must pass `validate_numbers(text, metrics)` checking that every multi-digit/numeric figure in the LLM output exists in the source `metrics` JSON.
   - Reject, retry, or fall back safely if validation fails — never return unverified numbers as factual output.
3. **Audit logging**:
   - Persist every generated report and its exact `source_metrics_json` payload into the PostgreSQL `reports` table (`date_range`, `generated_text`, `source_metrics_json`, default `created_at`).

---

## Windows & Sandbox Workflow Rules

- **Antigravity**: Edits project files and runs frontend Node commands (`npm --prefix frontend run lint`, `npm --prefix frontend run build`).
- **User (local PowerShell via ``Ctrl + ` ``)**: Runs all `pip`, `python`, `pytest`, and Flask server commands. Antigravity must NOT execute `python`, `pip`, or `pytest`.

---

## Git & Secret Hygiene

- Never commit, print, or log `.env`, `GEMINI_API_KEY`, database credentials, or anything inside `data/`.
- Keep `.env.example` strictly limited to placeholder values.
- Stay strictly on branch `chaitanya-work` — never check out, commit to, or alter `rishabh-work` or `abhishek-work`.
