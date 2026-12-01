"""Configuration management for the AI Desktop Pet."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

if getattr(sys, "frozen", False):
    APP_DIR = Path(sys.executable).resolve().parent
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", APP_DIR))
else:
    APP_DIR = Path(__file__).resolve().parent.parent
    BUNDLE_DIR = APP_DIR

ASSETS_DIR = BUNDLE_DIR / "pet_app" / "assets"
DATA_DIR = APP_DIR / "data"
SUMMARIES_DIR = DATA_DIR / "summaries"
CONFIG_PATH = DATA_DIR / "config.json"
DB_PATH = DATA_DIR / "activity.db"


def default_screenshot_dir() -> str:
    """Use D:\\AI_Pet_Screenshots if D: drive exists; otherwise use LocalAppData/Home."""
    if os.name == "nt":
        if Path("D:\\").exists():
            return r"D:\AI_Pet_Screenshots"
        base = Path(os.environ.get("LOCALAPPDATA") or Path.home())
        return str(base / "AI_Pet_Screenshots")
    return str(Path.home() / "AI_Pet_Screenshots")


@dataclass
class AppConfig:
    """User-configurable settings for tracking, AI analysis, and the pet UI."""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.6-flash"
    summary_model: str = "gemini-3.6-flash"
    capture_interval_sec: int = 5
    deduplicate_unchanged: bool = True
    diff_threshold_percent: float = 2.0
    max_heartbeat_sec: int = 60
    summary_hour: int = 22
    summary_minute: int = 0
    pet_character: str = "fox"
    pet_scale: float = 1.0
    pet_x: int = -1
    pet_y: int = -1
    summary_language: str = "hinglish"
    screenshot_dir: str = field(default_factory=default_screenshot_dir)
    auto_delete_after_summary: bool = True
    focus_nudge_enabled: bool = True
    focus_nudge_minutes: int = 15
    break_reminder_enabled: bool = True
    break_reminder_minutes: int = 50
    prompt_morning_goals: bool = True
    voice_summary_enabled: bool = True
    voice_name: str = "en-IN-NeerjaExpressiveNeural"
    sleep_guard_enabled: bool = True
    sleep_guard_hour: int = 23
    sleep_guard_minute: int = 30
    buddy_name: str = "Me"
    buddy_sync_folder: str = ""
    foxdesk_api_base: str = "https://foxdesk-ai.vercel.app"
    foxdesk_email: str = ""
    foxdesk_access_token: str = ""
    unlocked_pets: list[str] = field(default_factory=lambda: ["fox", "cat", "bot"])
    vip_active: bool = False
    privacy_keywords: list[str] = field(
        default_factory=lambda: [
            "incognito",
            "inprivate",
            "password",
            "1password",
            "bitwarden",
            "keepass",
            "netbanking",
            "otp",
        ]
    )

    def resolve_api_key(self) -> str:
        """Return configured API key or fall back to GEMINI_API_KEY env var."""
        return (self.gemini_api_key or os.environ.get("GEMINI_API_KEY", "")).strip()


def ensure_data_dirs() -> None:
    """Create local data and summaries directories if missing."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SUMMARIES_DIR.mkdir(parents=True, exist_ok=True)


def load_config(path: Path = CONFIG_PATH) -> AppConfig:
    """Load configuration from JSON, falling back to defaults."""
    ensure_data_dirs()
    if not path.exists():
        cfg = AppConfig()
        save_config(cfg, path)
        return cfg

    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        valid_fields = {k: v for k, v in raw.items() if k in AppConfig.__dataclass_fields__}
        cfg = AppConfig(**valid_fields)
        anchor = Path(cfg.screenshot_dir).anchor
        if anchor and not Path(anchor).exists():
            cfg.screenshot_dir = default_screenshot_dir()
        return cfg
    except (OSError, json.JSONDecodeError, TypeError):
        return AppConfig()


def save_config(config: AppConfig, path: Path = CONFIG_PATH) -> None:
    """Persist configuration to JSON."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(asdict(config), indent=2), encoding="utf-8")
