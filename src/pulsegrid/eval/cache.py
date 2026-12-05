"""Determinism-aware SQLite and append-only JSONL cache for VLM evaluation runs."""

import json
from pathlib import Path
import sqlite3

CREATE_TABLE_SQL: str = """
CREATE TABLE IF NOT EXISTS eval_cache (
    task_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    prompt_hash TEXT NOT NULL,
    image_sha256 TEXT NOT NULL,
    temperature REAL NOT NULL,
    repeat_idx INTEGER NOT NULL,
    raw_response TEXT NOT NULL,
    latency_ms REAL NOT NULL,
    utc_timestamp TEXT NOT NULL,
    PRIMARY KEY (
        task_id,
        model_id,
        prompt_hash,
        image_sha256,
        temperature,
        repeat_idx
    )
)
"""

SELECT_ONE_SQL: str = """
SELECT
    task_id,
    model_id,
    prompt_hash,
    image_sha256,
    temperature,
    repeat_idx,
    raw_response,
    latency_ms,
    utc_timestamp
FROM eval_cache
WHERE task_id = ?
  AND model_id = ?
  AND prompt_hash = ?
  AND image_sha256 = ?
  AND temperature = ?
  AND repeat_idx = ?
"""

UPSERT_SQL: str = """
INSERT OR REPLACE INTO eval_cache (
    task_id,
    model_id,
    prompt_hash,
    image_sha256,
    temperature,
    repeat_idx,
    raw_response,
    latency_ms,
    utc_timestamp
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
"""

SELECT_BY_MODEL_SQL: str = """
SELECT
    task_id,
    model_id,
    prompt_hash,
    image_sha256,
    temperature,
    repeat_idx,
    raw_response,
    latency_ms,
    utc_timestamp
FROM eval_cache
WHERE model_id = ?
ORDER BY task_id ASC, temperature ASC, repeat_idx ASC
"""


def _normalize_temperature(temperature: float) -> float:
    """Normalize temperature float precision to guarantee stable composite key matches."""
    return round(float(temperature), 6)


def _row_to_dict(row: sqlite3.Row) -> dict[str, object]:
    """Convert a sqlite3.Row from eval_cache into a plain JSON-serializable dict."""
    return {
        "task_id": str(row["task_id"]),
        "model_id": str(row["model_id"]),
        "prompt_hash": str(row["prompt_hash"]),
        "image_sha256": str(row["image_sha256"]),
        "temperature": float(row["temperature"]),
        "repeat_idx": int(row["repeat_idx"]),
        "raw_response": str(row["raw_response"]),
        "latency_ms": float(row["latency_ms"]),
        "utc_timestamp": str(row["utc_timestamp"]),
    }


class EvalCache:
    """Crash-safe SQLite + append-only JSONL evaluation response cache."""

    def __init__(self, db_path: Path, jsonl_path: Path) -> None:
        self.db_path = Path(db_path)
        self.jsonl_path = Path(jsonl_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.jsonl_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize_schema()

    def _connect(self) -> sqlite3.Connection:
        """Open a short-lived Windows/Linux-safe SQLite connection."""
        conn = sqlite3.connect(str(self.db_path), timeout=30.0)
        conn.row_factory = sqlite3.Row
        return conn

    def _initialize_schema(self) -> None:
        """Ensure the eval_cache table exists with its strict composite primary key."""
        conn = self._connect()
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute(CREATE_TABLE_SQL)
            conn.commit()
        finally:
            conn.close()

    def get(
        self,
        task_id: str,
        model_id: str,
        prompt_hash: str,
        image_sha256: str,
        temperature: float,
        repeat_idx: int,
    ) -> dict[str, object] | None:
        """Return a cached evaluation entry for the exact composite key, or None."""
        norm_temp = _normalize_temperature(temperature)
        conn = self._connect()
        try:
            cursor = conn.execute(
                SELECT_ONE_SQL,
                (
                    task_id,
                    model_id,
                    prompt_hash,
                    image_sha256,
                    norm_temp,
                    int(repeat_idx),
                ),
            )
            row = cursor.fetchone()
            if row is None:
                return None
            return _row_to_dict(row)
        finally:
            conn.close()

    def put(
        self,
        task_id: str,
        model_id: str,
        prompt_hash: str,
        image_sha256: str,
        temperature: float,
        repeat_idx: int,
        raw_response: str,
        latency_ms: float,
        utc_timestamp: str,
    ) -> dict[str, object]:
        """Persist an evaluation response to SQLite and immediately append to JSONL."""
        norm_temp = _normalize_temperature(temperature)
        record: dict[str, object] = {
            "task_id": task_id,
            "model_id": model_id,
            "prompt_hash": prompt_hash,
            "image_sha256": image_sha256,
            "temperature": norm_temp,
            "repeat_idx": int(repeat_idx),
            "raw_response": raw_response,
            "latency_ms": float(latency_ms),
            "utc_timestamp": utc_timestamp,
        }

        conn = self._connect()
        try:
            conn.execute(
                UPSERT_SQL,
                (
                    record["task_id"],
                    record["model_id"],
                    record["prompt_hash"],
                    record["image_sha256"],
                    record["temperature"],
                    record["repeat_idx"],
                    record["raw_response"],
                    record["latency_ms"],
                    record["utc_timestamp"],
                ),
            )
            conn.commit()
        finally:
            conn.close()

        serialized_line = json.dumps(record, sort_keys=True, ensure_ascii=True)
        with self.jsonl_path.open("a", encoding="utf-8", newline="\n") as handle:
            handle.write(f"{serialized_line}\n")
            handle.flush()

        return record

    def get_all_for_model(self, model_id: str) -> list[dict[str, object]]:
        """Retrieve all cached evaluation records for a specific model_id."""
        conn = self._connect()
        try:
            cursor = conn.execute(SELECT_BY_MODEL_SQL, (model_id,))
            rows = cursor.fetchall()
            return [_row_to_dict(row) for row in rows]
        finally:
            conn.close()
