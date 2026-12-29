-- GridSight database schema. Safe to run more than once (IF NOT EXISTS everywhere).

CREATE TABLE IF NOT EXISTS readings (
    reading_id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP NOT NULL,
    global_active_power FLOAT,
    global_reactive_power FLOAT,
    voltage FLOAT,
    global_intensity FLOAT,
    sub_metering_1 FLOAT,
    sub_metering_2 FLOAT,
    sub_metering_3 FLOAT,
    source VARCHAR(20) DEFAULT 'uci'   -- 'uci' or 'sensor': tells historical vs live-hardware rows apart
);

CREATE TABLE IF NOT EXISTS daily_features (
    date DATE PRIMARY KEY,
    total_kwh FLOAT,
    peak_hour INT,
    peak_to_avg_ratio FLOAT,
    weekday_flag BOOLEAN,
    season INT,
    rolling_7d_avg FLOAT,
    cluster_label VARCHAR(30)
);

-- Added by Member 2 (Part 6/7): flagged anomalies, historical and live
CREATE TABLE IF NOT EXISTS anomalies (
    anomaly_id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP,
    metric VARCHAR(50),
    expected_value FLOAT,
    actual_value FLOAT,
    deviation_score FLOAT,
    method VARCHAR(30),
    synthetic_flag BOOLEAN DEFAULT FALSE
);

-- Added by Member 2 for Member 3's Part 8 (GenAI reports), so nobody hits a missing table later
CREATE TABLE IF NOT EXISTS reports (
    report_id SERIAL PRIMARY KEY,
    date_range VARCHAR(50),
    generated_text TEXT,
    source_metrics_json JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_readings_timestamp ON readings(timestamp);
