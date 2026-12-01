"""SQLite persistence for tracked screen activities and daily summaries."""

from __future__ import annotations

from contextlib import closing, contextmanager
import json
import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Iterator

from .config import DB_PATH


@dataclass
class ActivityRecord:
    """Single tracked activity entry."""

    id: int
    date_str: str
    timestamp: str
    window_title: str
    process_name: str
    category: str
    summary: str
    productive: bool
    focus_score: int
    duration_sec: int
    ai_analyzed: bool


class ActivityStorage:
    """Thread-safe SQLite store for 5-second screen activity logs and summaries."""

    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_db()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(self.db_path, check_same_thread=False)) as conn:
            conn.row_factory = sqlite3.Row
            with conn:
                yield conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS activities (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    date_str TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    window_title TEXT NOT NULL,
                    process_name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    productive INTEGER NOT NULL DEFAULT 1,
                    focus_score INTEGER NOT NULL DEFAULT 5,
                    duration_sec INTEGER NOT NULL DEFAULT 5,
                    ai_analyzed INTEGER NOT NULL DEFAULT 1
                );

                CREATE INDEX IF NOT EXISTS idx_activities_date
                    ON activities (date_str, id);

                CREATE TABLE IF NOT EXISTS daily_summaries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    date_str TEXT NOT NULL UNIQUE,
                    created_at TEXT NOT NULL,
                    summary_markdown TEXT NOT NULL,
                    total_tracked_sec INTEGER NOT NULL DEFAULT 0,
                    category_breakdown_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS daily_goals (
                    date_str TEXT PRIMARY KEY,
                    goals_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS weekly_summaries (
                    week_key TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    summary_markdown TEXT NOT NULL,
                    total_tracked_sec INTEGER NOT NULL DEFAULT 0
                );
                """
            )

    def log_activity(
        self,
        *,
        window_title: str,
        process_name: str,
        category: str,
        summary: str,
        productive: bool,
        focus_score: int,
        duration_sec: int = 5,
        ai_analyzed: bool = True,
        now: datetime | None = None,
    ) -> int:
        """Insert a newly analyzed activity entry and return its row id."""
        ts = now or datetime.now()
        date_str = ts.strftime("%Y-%m-%d")
        iso_ts = ts.isoformat(timespec="seconds")
        with self._lock, self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO activities (
                    date_str, timestamp, window_title, process_name,
                    category, summary, productive, focus_score, duration_sec, ai_analyzed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    date_str,
                    iso_ts,
                    window_title,
                    process_name,
                    category,
                    summary,
                    int(productive),
                    max(1, min(10, int(focus_score))),
                    max(1, int(duration_sec)),
                    int(ai_analyzed),
                ),
            )
            return int(cursor.lastrowid)

    def extend_last_activity(
        self,
        date_str: str,
        add_seconds: int,
    ) -> bool:
        """Add duration to the most recent activity of the given day."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT id FROM activities WHERE date_str = ? ORDER BY id DESC LIMIT 1",
                (date_str,),
            ).fetchone()
            if not row:
                return False
            conn.execute(
                "UPDATE activities SET duration_sec = duration_sec + ? WHERE id = ?",
                (max(1, int(add_seconds)), row["id"]),
            )
            return True

    def get_day_activities(self, date_str: str) -> list[ActivityRecord]:
        """Return all activity rows for a given YYYY-MM-DD date."""
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM activities WHERE date_str = ? ORDER BY id ASC",
                (date_str,),
            ).fetchall()
        return [
            ActivityRecord(
                id=r["id"],
                date_str=r["date_str"],
                timestamp=r["timestamp"],
                window_title=r["window_title"],
                process_name=r["process_name"],
                category=r["category"],
                summary=r["summary"],
                productive=bool(r["productive"]),
                focus_score=int(r["focus_score"]),
                duration_sec=int(r["duration_sec"]),
                ai_analyzed=bool(r["ai_analyzed"]),
            )
            for r in rows
        ]

    def get_day_stats(self, date_str: str) -> dict[str, Any]:
        """Compute aggregate stats (total seconds, category breakdown, avg focus)."""
        activities = self.get_day_activities(date_str)
        total_sec = 0
        productive_sec = 0
        weighted_focus = 0
        by_category: dict[str, int] = {}
        by_process: dict[str, int] = {}

        for act in activities:
            dur = act.duration_sec
            total_sec += dur
            if act.productive:
                productive_sec += dur
            weighted_focus += act.focus_score * dur
            by_category[act.category] = by_category.get(act.category, 0) + dur
            proc = act.process_name or "Unknown"
            by_process[proc] = by_process.get(proc, 0) + dur

        avg_focus = round(weighted_focus / total_sec, 1) if total_sec > 0 else 0.0
        return {
            "date_str": date_str,
            "entry_count": len(activities),
            "total_sec": total_sec,
            "productive_sec": productive_sec,
            "avg_focus_score": avg_focus,
            "by_category_sec": dict(
                sorted(by_category.items(), key=lambda kv: kv[1], reverse=True)
            ),
            "by_process_sec": dict(
                sorted(by_process.items(), key=lambda kv: kv[1], reverse=True)
            ),
        }

    def save_daily_summary(
        self,
        date_str: str,
        summary_markdown: str,
        total_tracked_sec: int,
        category_breakdown_sec: dict[str, int],
        now: datetime | None = None,
    ) -> None:
        """Insert or update the daily summary for date_str."""
        ts = (now or datetime.now()).isoformat(timespec="seconds")
        breakdown_json = json.dumps(category_breakdown_sec)
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO daily_summaries (
                    date_str, created_at, summary_markdown,
                    total_tracked_sec, category_breakdown_json
                ) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(date_str) DO UPDATE SET
                    created_at = excluded.created_at,
                    summary_markdown = excluded.summary_markdown,
                    total_tracked_sec = excluded.total_tracked_sec,
                    category_breakdown_json = excluded.category_breakdown_json
                """,
                (date_str, ts, summary_markdown, total_tracked_sec, breakdown_json),
            )

    def get_daily_summary(self, date_str: str) -> dict[str, Any] | None:
        """Fetch saved daily summary for date_str if available."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM daily_summaries WHERE date_str = ?",
                (date_str,),
            ).fetchone()
        if not row:
            return None
        return {
            "date_str": row["date_str"],
            "created_at": row["created_at"],
            "summary_markdown": row["summary_markdown"],
            "total_tracked_sec": int(row["total_tracked_sec"]),
            "category_breakdown_sec": json.loads(row["category_breakdown_json"] or "{}"),
        }

    def list_summary_dates(self) -> list[str]:
        """Return all dates that have either summaries or activities, newest first."""
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT date_str FROM daily_summaries
                UNION
                SELECT date_str FROM activities
                ORDER BY date_str DESC
                """
            ).fetchall()
        return [r["date_str"] for r in rows]

    def save_daily_goals(
        self,
        date_str: str,
        goals: list[str],
        now: datetime | None = None,
    ) -> None:
        """Save up to 5 daily focus goals for date_str."""
        clean = [g.strip() for g in goals if g.strip()][:5]
        ts = (now or datetime.now()).isoformat(timespec="seconds")
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO daily_goals (date_str, goals_json, created_at)
                VALUES (?, ?, ?)
                ON CONFLICT(date_str) DO UPDATE SET
                    goals_json = excluded.goals_json,
                    created_at = excluded.created_at
                """,
                (date_str, json.dumps(clean), ts),
            )

    def get_daily_goals(self, date_str: str) -> list[str]:
        """Fetch saved morning goals for date_str, or empty list if none set."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT goals_json FROM daily_goals WHERE date_str = ?",
                (date_str,),
            ).fetchone()
        if not row:
            return []
        try:
            items = json.loads(row["goals_json"] or "[]")
            return [str(x).strip() for x in items if str(x).strip()]
        except json.JSONDecodeError:
            return []

    def has_daily_goals_entry(self, date_str: str) -> bool:
        """Return True if user already saved or skipped goals for date_str."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT 1 FROM daily_goals WHERE date_str = ?",
                (date_str,),
            ).fetchone()
        return row is not None

    def get_hourly_breakdown(self, date_str: str) -> list[dict[str, int]]:
        """Return 24-hour productive vs non-productive seconds for date_str."""
        hours = [{"hour": h, "productive_sec": 0, "distraction_sec": 0, "total_sec": 0} for h in range(24)]
        for act in self.get_day_activities(date_str):
            try:
                hour = int(act.timestamp.split("T")[-1][:2])
            except (IndexError, ValueError):
                continue
            if 0 <= hour < 24:
                bucket = hours[hour]
                bucket["total_sec"] += act.duration_sec
                if act.productive:
                    bucket["productive_sec"] += act.duration_sec
                elif act.category != "Idle":
                    bucket["distraction_sec"] += act.duration_sec
        return hours

    def get_multi_day_stats(
        self,
        days: int = 7,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        """Return daily summary metrics for the last N days in chronological order."""
        anchor = (end_date or datetime.now()).date()
        results: list[dict[str, Any]] = []
        for offset in range(days - 1, -1, -1):
            day = (anchor - timedelta(days=offset)).strftime("%Y-%m-%d")
            stats = self.get_day_stats(day)
            results.append(
                {
                    "date_str": day,
                    "total_sec": stats["total_sec"],
                    "productive_sec": stats["productive_sec"],
                    "avg_focus_score": stats["avg_focus_score"],
                    "by_category_sec": stats["by_category_sec"],
                }
            )
        return results

    def save_weekly_summary(
        self,
        week_key: str,
        summary_markdown: str,
        total_tracked_sec: int,
        now: datetime | None = None,
    ) -> None:
        """Insert or update the Sunday Weekly Wrapped summary for week_key (e.g. 2026-W49)."""
        ts = (now or datetime.now()).isoformat(timespec="seconds")
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO weekly_summaries (
                    week_key, created_at, summary_markdown, total_tracked_sec
                ) VALUES (?, ?, ?, ?)
                ON CONFLICT(week_key) DO UPDATE SET
                    created_at = excluded.created_at,
                    summary_markdown = excluded.summary_markdown,
                    total_tracked_sec = excluded.total_tracked_sec
                """,
                (week_key, ts, summary_markdown, total_tracked_sec),
            )

    def get_weekly_summary(self, week_key: str) -> dict[str, Any] | None:
        """Fetch saved Weekly Wrapped summary for week_key if available."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM weekly_summaries WHERE week_key = ?",
                (week_key,),
            ).fetchone()
        if not row:
            return None
        return {
            "week_key": row["week_key"],
            "created_at": row["created_at"],
            "summary_markdown": row["summary_markdown"],
            "total_tracked_sec": int(row["total_tracked_sec"]),
        }
