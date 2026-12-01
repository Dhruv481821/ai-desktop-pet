"""Privacy-safe Buddy / Couple Accountability stats sharing (zero screenshots/logs shared)."""

from __future__ import annotations

import base64
import json
import re
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from .storage import ActivityStorage

BUDDY_PREFIX = "PETBUDDY:"


@dataclass
class BuddyStats:
    """High-level daily accountability card — contains NO screenshots, titles, or URLs."""

    user_name: str
    date_str: str
    total_minutes: int
    productive_minutes: int
    productive_percent: int
    avg_focus_score: float
    goals_count: int
    updated_at: str


def build_my_buddy_stats(
    storage: ActivityStorage,
    user_name: str,
    date_str: str | None = None,
    now: datetime | None = None,
) -> BuddyStats:
    """Compute shareable high-level accountability stats for date_str."""
    ts = now or datetime.now()
    target_date = date_str or ts.strftime("%Y-%m-%d")
    stats = storage.get_day_stats(target_date)
    goals = storage.get_daily_goals(target_date)

    total_sec = int(stats.get("total_sec", 0))
    prod_sec = int(stats.get("productive_sec", 0))
    prod_pct = round((prod_sec / total_sec) * 100) if total_sec > 0 else 0

    return BuddyStats(
        user_name=(user_name or "Me").strip()[:32],
        date_str=target_date,
        total_minutes=round(total_sec / 60),
        productive_minutes=round(prod_sec / 60),
        productive_percent=prod_pct,
        avg_focus_score=float(stats.get("avg_focus_score", 0.0)),
        goals_count=len(goals),
        updated_at=ts.isoformat(timespec="seconds"),
    )


def encode_buddy_card(card: BuddyStats) -> str:
    """Encode a BuddyStats card into a compact shareable PETBUDDY:... token."""
    raw = json.dumps(asdict(card), separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii")
    return f"{BUDDY_PREFIX}{b64}"


def decode_buddy_card(token: str) -> BuddyStats:
    """Decode a PETBUDDY:... token back into BuddyStats."""
    cleaned = token.strip()
    if not cleaned.startswith(BUDDY_PREFIX):
        raise ValueError("Invalid Buddy Card code. It should start with 'PETBUDDY:'.")
    payload = cleaned[len(BUDDY_PREFIX) :].strip()
    data: dict[str, Any] = json.loads(base64.urlsafe_b64decode(payload.encode("ascii")).decode("utf-8"))
    valid = {k: v for k, v in data.items() if k in BuddyStats.__dataclass_fields__}
    return BuddyStats(**valid)


def _safe_filename(name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", name.strip()).strip("_") or "buddy"
    return f"{slug[:24].lower()}_stats.json"


def sync_with_shared_folder(
    folder: Path | str,
    my_card: BuddyStats,
) -> list[BuddyStats]:
    """Write my high-level stats JSON into a shared folder and read partner cards."""
    shared_dir = Path(folder)
    shared_dir.mkdir(parents=True, exist_ok=True)
    my_file = shared_dir / _safe_filename(my_card.user_name)
    my_file.write_text(json.dumps(asdict(my_card), indent=2), encoding="utf-8")

    partners: list[BuddyStats] = []
    for p in sorted(shared_dir.glob("*_stats.json")):
        if p.resolve() == my_file.resolve():
            continue
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            valid = {k: v for k, v in raw.items() if k in BuddyStats.__dataclass_fields__}
            partners.append(BuddyStats(**valid))
        except (OSError, json.JSONDecodeError, TypeError):
            continue
    return partners
