"""
GridSight - local database setup (Member 2)

Run from anywhere:   python db/setup_local_db.py
Safe to re-run: it only creates what's missing, and only loads tables that are still empty.

What it does
  1. creates the `gridsight` database if it doesn't exist yet
  2. runs db/schema.sql  (readings, daily_features, anomalies, reports)
  3. loads data/cleaned_hourly.csv      into `readings`   (same columns/logic as Rishabh's load_data.py)
  4. loads data/detected_anomalies.csv  into `anomalies`  (the Part 6 output)

Re-ran Part 6 and want fresh data in the database?
  python db/setup_local_db.py --reload     (empties `readings` and `anomalies`, then loads them again;
                                            `reports` is left alone)

Different PostgreSQL password or port? Edit DEFAULT_DB_URL below, or set the GRIDSIGHT_DB_URL
environment variable.
"""
import os
import sys
import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

DEFAULT_DB_URL = "postgresql://postgres:postgres@localhost:5432/gridsight"
DB_URL = os.environ.get("GRIDSIGHT_DB_URL", DEFAULT_DB_URL)

script_dir = os.path.dirname(os.path.abspath(__file__))
schema_path = os.path.join(script_dir, "schema.sql")
readings_csv = os.path.join(script_dir, "..", "data", "cleaned_hourly.csv")
anomalies_csv = os.path.join(script_dir, "..", "data", "detected_anomalies.csv")

url = make_url(DB_URL)
db_name = url.database

READING_COLUMNS = ["Global_active_power", "Global_reactive_power", "Voltage",
                   "Global_intensity", "Sub_metering_1", "Sub_metering_2", "Sub_metering_3"]
READING_COLUMNS_DB = ["global_active_power", "global_reactive_power", "voltage",
                      "global_intensity", "sub_metering_1", "sub_metering_2", "sub_metering_3"]


def ensure_database():
    """CREATE DATABASE has to run outside a transaction, and from a different database (`postgres`)."""
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.execute(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": db_name}).scalar()
        if exists:
            print(f"Database '{db_name}' already exists")
        else:
            conn.execute(text(f'CREATE DATABASE "{db_name}"'))
            print(f"Created database '{db_name}'")
    admin.dispose()


def run_schema(engine):
    with open(schema_path, encoding="utf-8") as f:
        sql = f.read()
    with engine.begin() as conn:
        conn.exec_driver_sql(sql)
    print("Schema ready (readings, daily_features, anomalies, reports)")


def count_rows(engine, table):
    with engine.connect() as conn:
        return conn.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar()


def load_readings(engine):
    if not os.path.exists(readings_csv):
        print("  readings: data/cleaned_hourly.csv not found - run  python backend/data_prep.py  first")
        return
    df = pd.read_csv(readings_csv, index_col=0, parse_dates=True)
    readings = df[READING_COLUMNS].copy()
    readings.columns = READING_COLUMNS_DB
    readings["timestamp"] = readings.index
    readings["source"] = "uci"
    readings.to_sql("readings", engine, if_exists="append", index=False, method="multi", chunksize=2000)
    print(f"  readings: loaded {len(readings)} rows")


def load_anomalies(engine):
    if not os.path.exists(anomalies_csv):
        print("  anomalies: data/detected_anomalies.csv not found - run  python notebooks/anomaly_model.py  first")
        return
    anomalies = pd.read_csv(anomalies_csv, parse_dates=["timestamp"])
    anomalies.to_sql("anomalies", engine, if_exists="append", index=False, method="multi", chunksize=2000)
    print(f"  anomalies: loaded {len(anomalies)} rows")


def main():
    reload = "--reload" in sys.argv
    try:
        ensure_database()
        engine = create_engine(url)
        run_schema(engine)

        if reload:
            with engine.begin() as conn:
                conn.execute(text("TRUNCATE readings, anomalies RESTART IDENTITY"))
            print("--reload: emptied readings and anomalies")

        print("Loading data:")
        for table, loader in (("readings", load_readings), ("anomalies", load_anomalies)):
            existing = count_rows(engine, table)
            if existing:
                print(f"  {table}: already has {existing} rows - skipping (use --reload to replace)")
            else:
                loader(engine)

        print("\nRow counts now:")
        for table in ("readings", "daily_features", "anomalies", "reports"):
            print(f"  {table:<15}{count_rows(engine, table):>8}")
        print("(readings should equal the row count data_prep.py printed)")

    except OperationalError as e:
        reason = str(e.orig).strip().splitlines()[0] if e.orig else str(e)
        print("\nCouldn't connect to PostgreSQL. Check that:")
        print("  1. the PostgreSQL service is running  (PowerShell:  Get-Service *postgres*)")
        print("  2. the user, password and port in DB_URL match your install "
              "(this script assumes postgres / postgres / 5432)")
        print(f"\nDetails: {reason}")
        sys.exit(1)


if __name__ == "__main__":
    main()
