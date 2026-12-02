"""Unit tests for AI Desktop Pet core tracking, privacy, storage, and 10 PM scheduler."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from PIL import Image, ImageDraw
from PyQt6.QtWidgets import QApplication

from pet_app.autostart import build_autostart_command, is_autostart_enabled, set_autostart_enabled
from pet_app.config import AppConfig, default_screenshot_dir, load_config, save_config
from pet_app.gemini_client import ActivityInsight
from pet_app.scheduler import DailySummaryScheduler
from pet_app.screenshot_vault import ScreenshotVault, VaultScopeError
from pet_app.storage import ActivityStorage
from pet_app.tracker import ScreenTracker, ScreenUnavailableError, compute_diff_percent, make_thumbnail
from pet_app.window_info import ForegroundWindowInfo, is_privacy_blocked


_QAPP: QApplication | None = None


def _ensure_qapp() -> QApplication:
    global _QAPP
    app = QApplication.instance()
    if app is None:
        _QAPP = QApplication([])
        app = _QAPP
    return app


def test_config_roundtrip(tmp_path: Path) -> None:
    cfg_path = tmp_path / "config.json"
    cfg = AppConfig(gemini_api_key="test-key-123", summary_hour=22, capture_interval_sec=5)
    save_config(cfg, cfg_path)
    loaded = load_config(cfg_path)
    assert loaded.gemini_api_key == "test-key-123"
    assert loaded.summary_hour == 22
    assert loaded.capture_interval_sec == 5


def test_privacy_keyword_blocking() -> None:
    keywords = ["incognito", "password", "netbanking"]
    assert is_privacy_blocked("Google Chrome - Incognito", "chrome.exe", keywords) is True
    assert is_privacy_blocked("HDFC NetBanking", "msedge.exe", keywords) is True
    assert is_privacy_blocked("main.py - VS Code", "Code.exe", keywords) is False


def test_image_diff_detection() -> None:
    img1 = Image.new("RGB", (200, 200), color=(20, 20, 20))
    img2 = Image.new("RGB", (200, 200), color=(20, 20, 20))
    img3 = Image.new("RGB", (200, 200), color=(20, 20, 20))
    draw = ImageDraw.Draw(img3)
    draw.rectangle([20, 20, 180, 180], fill=(240, 240, 240))

    t1 = make_thumbnail(img1)
    t2 = make_thumbnail(img2)
    t3 = make_thumbnail(img3)

    assert compute_diff_percent(t1, t2) == 0.0
    assert compute_diff_percent(t1, t3) > 40.0


def test_storage_logging_and_extension(tmp_path: Path) -> None:
    db = ActivityStorage(tmp_path / "test.db")
    dt = datetime(2026, 12, 1, 14, 30, 0)
    db.log_activity(
        window_title="main.py - VS Code",
        process_name="Code.exe",
        category="Coding",
        summary="Writing Python desktop pet code",
        productive=True,
        focus_score=9,
        duration_sec=5,
        now=dt,
    )
    assert db.extend_last_activity("2026-12-01", 5) is True

    acts = db.get_day_activities("2026-12-01")
    assert len(acts) == 1
    assert acts[0].duration_sec == 10

    stats = db.get_day_stats("2026-12-01")
    assert stats["total_sec"] == 10
    assert stats["productive_sec"] == 10
    assert stats["avg_focus_score"] == 9.0


class _FakeGeminiClient:
    call_count = 0

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    def analyze_screenshot(self, image_bytes: bytes, window_title: str, process_name: str, model: str) -> ActivityInsight:
        _FakeGeminiClient.call_count += 1
        assert len(image_bytes) > 0
        return ActivityInsight(
            category="Coding",
            summary=f"Working in {process_name}",
            productive=True,
            focus_score=8,
        )

    def generate_daily_summary(
        self,
        date_str: str,
        activities,
        stats,
        language: str,
        model: str,
        goals: list[str] | None = None,
    ) -> str:
        goals_part = f" Goals: {', '.join(goals)}" if goals else ""
        return (
            f"# Daily Summary {date_str}\n\n"
            f"Tracked {stats['total_sec']}s across {len(activities)} entries.{goals_part}"
        )

    def generate_weekly_summary(
        self,
        week_key: str,
        weekly_days,
        goals_by_day=None,
        language: str = "hinglish",
        model: str = "gemini-3.6-flash",
    ) -> str:
        total = sum(d.get("total_sec", 0) for d in weekly_days)
        return f"# Weekly Wrapped {week_key}\n\nTotal {total}s tracked."

    def ask_pet(
        self,
        question: str,
        activities,
        stats,
        goals=None,
        image_bytes=None,
        language: str = "hinglish",
        model: str = "gemini-3.6-flash",
    ) -> str:
        return f"Answer for '{question}': {len(activities)} entries tracked."


def test_tracker_dedup_and_privacy_flow(tmp_path: Path) -> None:
    _ensure_qapp()
    _FakeGeminiClient.call_count = 0
    db = ActivityStorage(tmp_path / "tracker.db")
    vault_dir = tmp_path / "AI_Pet_Screenshots"
    vault = ScreenshotVault(vault_dir, allowed_root=vault_dir)
    cfg = AppConfig(gemini_api_key="fake-key", deduplicate_unchanged=True, capture_interval_sec=5)

    tracker = ScreenTracker(lambda: cfg, db, client_factory=_FakeGeminiClient, vault=vault)
    same_img = Image.new("RGB", (320, 200), color=(30, 60, 90))

    with (
        patch("pet_app.tracker.capture_primary_screen", side_effect=lambda: same_img.copy()),
        patch(
            "pet_app.tracker.get_foreground_window_info",
            return_value=ForegroundWindowInfo(title="app.py - VS Code", process_name="Code.exe"),
        ),
    ):
        assert tracker.process_single_tick(datetime(2026, 12, 1, 10, 0, 0)) == "analyzed"
        # Same screen & window within 60s should extend duration without extra Gemini call
        assert tracker.process_single_tick(datetime(2026, 12, 1, 10, 0, 5)) == "extended_heartbeat"

    assert _FakeGeminiClient.call_count == 1
    assert vault.count_day_screenshots("2026-12-01") == 2
    acts = db.get_day_activities("2026-12-01")
    assert len(acts) == 1
    assert acts[0].duration_sec == 10

    # Privacy window should skip screenshot capture completely
    with patch(
        "pet_app.tracker.get_foreground_window_info",
        return_value=ForegroundWindowInfo(title="New Incognito Tab", process_name="chrome.exe"),
    ):
        assert tracker.process_single_tick(datetime(2026, 12, 1, 10, 0, 10)) == "privacy_blocked"

    # Locked screen should gracefully mark idle without raising an error
    with (
        patch("pet_app.tracker.capture_primary_screen", side_effect=ScreenUnavailableError("locked")),
        patch(
            "pet_app.tracker.get_foreground_window_info",
            return_value=ForegroundWindowInfo(title="LockApp", process_name="LockApp.exe"),
        ),
    ):
        assert tracker.process_single_tick(datetime(2026, 12, 1, 10, 0, 15)) == "screen_unavailable"


def test_scheduler_triggers_after_10pm_and_cleans_vault(tmp_path: Path) -> None:
    _ensure_qapp()
    db = ActivityStorage(tmp_path / "sched.db")
    summaries_dir = tmp_path / "summaries"
    vault_dir = tmp_path / "AI_Pet_Screenshots"
    vault = ScreenshotVault(vault_dir, allowed_root=vault_dir)
    vault.save_screenshot(b"fake-jpg-1", datetime(2026, 12, 1, 15, 0, 0))
    vault.save_screenshot(b"fake-jpg-2", datetime(2026, 12, 1, 15, 0, 5))
    assert vault.count_day_screenshots("2026-12-01") == 2

    cfg = AppConfig(gemini_api_key="fake-key", summary_hour=22, summary_minute=0)

    db.log_activity(
        window_title="Notes.md",
        process_name="Code.exe",
        category="Study",
        summary="Studying system design",
        productive=True,
        focus_score=8,
        duration_sec=1800,
        now=datetime(2026, 12, 1, 15, 0, 0),
    )

    scheduler = DailySummaryScheduler(
        lambda: cfg,
        db,
        client_factory=_FakeGeminiClient,
        summaries_dir=summaries_dir,
        vault=vault,
    )

    assert scheduler.should_trigger_auto_summary(datetime(2026, 12, 1, 21, 59, 0)) is False
    assert scheduler.should_trigger_auto_summary(datetime(2026, 12, 1, 22, 1, 0)) is True

    md = scheduler.generate_sync("2026-12-01")
    assert "Daily Summary 2026-12-01" in md
    assert (summaries_dir / "2026-12-01.md").exists()
    assert vault.count_day_screenshots("2026-12-01") == 0
    assert vault.root_dir.exists()
    assert scheduler.should_trigger_auto_summary(datetime(2026, 12, 1, 22, 5, 0)) is False


def test_screenshot_vault_strict_scope(tmp_path: Path) -> None:
    import pytest

    allowed = tmp_path / "AI_Pet_Screenshots"
    other = tmp_path / "OtherFolder"
    other.mkdir()

    with pytest.raises(VaultScopeError):
        ScreenshotVault(other, allowed_root=allowed)

    with pytest.raises(VaultScopeError):
        ScreenshotVault(Path(r"D:\\"), allowed_root=Path(r"D:\\"))

    vault = ScreenshotVault(allowed, allowed_root=allowed)
    with pytest.raises(VaultScopeError):
        vault.cleanup_day("../OtherFolder")


def test_autostart_command_and_registry_toggle() -> None:
    cmd = build_autostart_command()
    assert "pythonw.exe" in cmd.lower()
    assert "main.py" in cmd

    test_key = "AIDesktopPet_TestOnly"
    try:
        set_autostart_enabled(True, value_name=test_key)
        assert is_autostart_enabled(value_name=test_key) is True
        set_autostart_enabled(False, value_name=test_key)
        assert is_autostart_enabled(value_name=test_key) is False
    finally:
        set_autostart_enabled(False, value_name=test_key)


def test_daily_goals_and_analytics_queries(tmp_path: Path) -> None:
    _ensure_qapp()
    db = ActivityStorage(tmp_path / "goals.db")
    assert db.has_daily_goals_entry("2026-12-01") is False
    db.save_daily_goals("2026-12-01", ["Build APIs", "Solve 2 DSA problems"])
    assert db.has_daily_goals_entry("2026-12-01") is True
    assert db.get_daily_goals("2026-12-01") == ["Build APIs", "Solve 2 DSA problems"]

    db.log_activity(
        window_title="main.py",
        process_name="Code.exe",
        category="Coding",
        summary="Building APIs",
        productive=True,
        focus_score=9,
        duration_sec=1200,
        now=datetime(2026, 12, 1, 10, 15, 0),
    )
    db.log_activity(
        window_title="YouTube",
        process_name="chrome.exe",
        category="Entertainment",
        summary="Watching videos",
        productive=False,
        focus_score=3,
        duration_sec=300,
        now=datetime(2026, 12, 1, 10, 45, 0),
    )

    hours = db.get_hourly_breakdown("2026-12-01")
    assert len(hours) == 24
    assert hours[10]["productive_sec"] == 1200
    assert hours[10]["distraction_sec"] == 300

    weekly = db.get_multi_day_stats(days=7, end_date=datetime(2026, 12, 1))
    assert len(weekly) == 7
    assert weekly[-1]["date_str"] == "2026-12-01"
    assert weekly[-1]["productive_sec"] == 1200

    cfg = AppConfig(gemini_api_key="fake-key")
    vault_dir = tmp_path / "vault"
    vault = ScreenshotVault(vault_dir, allowed_root=vault_dir)
    sched = DailySummaryScheduler(
        lambda: cfg, db, client_factory=_FakeGeminiClient, summaries_dir=tmp_path / "sum", vault=vault
    )
    md = sched.generate_sync("2026-12-01")
    assert "Build APIs" in md


def test_wellness_nudge_streak_and_breaks() -> None:
    _ensure_qapp()
    from pet_app.wellness import WellnessMonitor

    cfg = AppConfig(focus_nudge_minutes=1, break_reminder_minutes=5, focus_nudge_enabled=True, break_reminder_enabled=True)
    mon = WellnessMonitor(lambda: cfg)
    nudges: list[int] = []
    streaks: list[int] = []
    breaks: list[int] = []
    mon.focus_nudge_triggered.connect(nudges.append)
    mon.focus_streak_celebrated.connect(streaks.append)
    mon.break_reminder_triggered.connect(breaks.append)

    # 60s distraction triggers focus nudge
    mon.on_activity_tick(category="Entertainment", productive=False, duration_sec=60)
    assert nudges == [1]

    # 60s Entertainment + 300s Coding = 6 min continuous screen triggers 5-min break reminder
    mon.on_activity_tick(category="Coding", productive=True, duration_sec=300)
    assert breaks == [6]

    # 3600s total productive streak triggers 60-min celebration
    mon.on_activity_tick(category="Coding", productive=True, duration_sec=3300)
    assert streaks == [60]

    # 3-min idle break resets continuous active screen counter
    mon.on_activity_tick(category="Idle", productive=False, duration_sec=180, is_paused_or_unavailable=True)
    assert mon.active_screen_minutes == 0


def test_voice_markdown_cleanup_and_ui_smoke(tmp_path: Path) -> None:
    _ensure_qapp()
    from pet_app.analytics_dialog import AnalyticsDashboardDialog, MorningGoalsDialog
    from pet_app.pet_widget import DesktopPetWidget
    from pet_app.ui_dialogs import DailySummaryDialog, SettingsDialog
    from pet_app.voice_speaker import markdown_to_speech_text

    spoken = markdown_to_speech_text("# Title\n- **Coding**: `2h 10m` [link](https://example.com)")
    assert "Title" in spoken and "Coding" in spoken and "https://" not in spoken

    db = ActivityStorage(tmp_path / "ui.db")
    AnalyticsDashboardDialog(db).repaint()
    MorningGoalsDialog(db, "2026-12-01")
    DailySummaryDialog(db)
    SettingsDialog(AppConfig())

    pet = DesktopPetWidget(character="fox")
    assert "fox" in pet._sprites and "fox_focused" in pet._sprites and "fox_happy" in pet._sprites
    for state in ("watching", "focused", "sleeping", "paused", "distracted", "happy", "privacy", "summary"):
        pet.set_state(state)
        pet.repaint()
    pet.close()

    import main as app_main

    icon = app_main.load_app_icon()
    assert not icon.isNull()


def test_portable_screenshot_dir_fallback(tmp_path: Path, monkeypatch) -> None:
    _ensure_qapp()
    from pet_app.ui_dialogs import WelcomeSetupDialog

    # Simulate a laptop with NO D:\ drive -> falls back to LOCALAPPDATA\AI_Pet_Screenshots
    orig_exists = Path.exists

    def fake_exists(self: Path) -> bool:
        if str(self).upper() in ("D:\\", "D:"):
            return False
        return orig_exists(self)

    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "LocalAppData"))
    with patch.object(Path, "exists", fake_exists):
        resolved = default_screenshot_dir()
        assert resolved == str(tmp_path / "LocalAppData" / "AI_Pet_Screenshots")

        # Config pointing to missing Z:\ drive also falls back safely
        cfg_file = tmp_path / "cfg.json"
        save_config(AppConfig(screenshot_dir=r"Z:\MissingDrive\Shots"), cfg_file)
        loaded = load_config(cfg_file)
        assert loaded.screenshot_dir == resolved

    dlg = WelcomeSetupDialog(AppConfig())
    assert dlg.windowTitle() == "Welcome to AI Desktop Pet"


def test_ask_pet_and_buddy_mode(tmp_path: Path) -> None:
    _ensure_qapp()
    from pet_app.buddy_dialog import BuddyAccountabilityDialog
    from pet_app.buddy_sync import (
        BuddyStats,
        build_my_buddy_stats,
        decode_buddy_card,
        encode_buddy_card,
        sync_with_shared_folder,
    )
    from pet_app.chat_dialog import AskPetDialog

    db = ActivityStorage(tmp_path / "buddy.db")
    db.log_activity(
        window_title="Secret Window Title",
        process_name="Code.exe",
        category="Coding",
        summary="Private coding detail",
        productive=True,
        focus_score=9,
        duration_sec=1800,
        now=datetime(2026, 12, 1, 11, 0, 0),
    )

    card = build_my_buddy_stats(db, "Dhruv", date_str="2026-12-01")
    token = encode_buddy_card(card)
    assert "Secret Window Title" not in token
    assert "Private coding detail" not in token
    decoded = decode_buddy_card(token)
    assert decoded.user_name == "Dhruv"
    assert decoded.productive_minutes == 30
    assert decoded.productive_percent == 100

    shared = tmp_path / "shared"
    partner_card = BuddyStats(
        user_name="Partner",
        date_str="2026-12-01",
        total_minutes=45,
        productive_minutes=40,
        productive_percent=89,
        avg_focus_score=8.5,
        goals_count=3,
        updated_at="2026-12-01T11:30:00",
    )
    sync_with_shared_folder(shared, partner_card)
    partners = sync_with_shared_folder(shared, card)
    assert len(partners) == 1
    assert partners[0].user_name == "Partner"

    cfg = AppConfig(gemini_api_key="fake-key", buddy_name="Dhruv", buddy_sync_folder=str(shared))
    chat = AskPetDialog(lambda: cfg, db, client_factory=_FakeGeminiClient)
    assert chat.windowTitle() == "💬 Ask AI Pet"
    buddy_dlg = BuddyAccountabilityDialog(lambda: cfg, db)
    assert "Partner" in buddy_dlg._partner_lbl.text()


def test_gemini_fallback_on_timeout() -> None:
    from types import SimpleNamespace
    from pet_app.gemini_client import GeminiClient

    client = GeminiClient("fake-key-for-unit-test")
    calls: list[str] = []

    def fake_generate_content(*, model, contents, config):
        calls.append(model)
        if len(calls) == 1:
            raise TimeoutError("The read operation timed out")
        return SimpleNamespace(text="Fallback reply OK")

    client._client = SimpleNamespace(models=SimpleNamespace(generate_content=fake_generate_content))
    ans = client.ask_pet(
        question="Aaj maine kya kiya?",
        activities=[],
        stats={"total_sec": 0, "productive_sec": 0, "avg_focus_score": 0},
        model="gemini-3.6-flash",
    )
    assert ans == "Fallback reply OK"
    assert len(calls) == 2


def test_web_ui_state_and_files(tmp_path: Path) -> None:
    from pet_app.web_server import WEB_UI_DIR, WebUIState

    assert (WEB_UI_DIR / "index.html").exists()
    assert (WEB_UI_DIR / "assets" / "fox_happy.png").exists()

    db = ActivityStorage(tmp_path / "web.db")
    db.log_activity(
        window_title="main.py",
        process_name="Code.exe",
        category="Coding",
        summary="Building web dashboard",
        productive=True,
        focus_score=9,
        duration_sec=600,
        now=datetime(2026, 12, 1, 12, 0, 0),
    )
    state = WebUIState(db, config_path=tmp_path / "web_cfg.json")
    payload = state.build_status_payload("2026-12-01")
    assert payload["productivity_pct"] == 100
    assert payload["focus_time_str"] == "10m"
    assert len(payload["timeline"]) == 1

    updated = state.update_settings({"capture_interval_sec": 10, "auto_delete_after_summary": False})
    assert updated["capture_interval_sec"] == 10
    assert updated["auto_delete_after_summary"] is False

    deleted = state.delete_activity_history()
    assert deleted == 1
    assert db.get_day_activities("2026-12-01") == []


def test_deep_work_and_sleep_guard() -> None:
    _ensure_qapp()
    from pet_app.wellness import WellnessMonitor

    cfg = AppConfig(sleep_guard_enabled=True, sleep_guard_hour=23, sleep_guard_minute=30)
    mon = WellnessMonitor(lambda: cfg)
    dw_alerts: list[str] = []
    dw_done: list[tuple[int, int]] = []
    sleep_alerts: list[str] = []
    mon.deep_work_distraction_alert.connect(dw_alerts.append)
    mon.deep_work_completed.connect(lambda m, p: dw_done.append((m, p)))
    mon.sleep_guard_triggered.connect(sleep_alerts.append)

    mon.start_deep_work(minutes=1)
    assert mon.is_deep_work_active is True

    # 30s distracted triggers immediate Deep Work focus-lock alert
    mon.on_activity_tick(
        category="Entertainment",
        productive=False,
        duration_sec=30,
        now=datetime(2026, 12, 1, 14, 0, 0),
    )
    assert dw_alerts == ["Entertainment"]

    # Next 30s productive completes the 1-minute Deep Work session (50% productive)
    mon.on_activity_tick(
        category="Coding",
        productive=True,
        duration_sec=30,
        now=datetime(2026, 12, 1, 14, 0, 30),
    )
    assert dw_done == [(1, 50)]
    assert mon.is_deep_work_active is False

    # Late-night Sleep Guard checks
    assert mon.is_late_night(datetime(2026, 12, 1, 22, 0, 0), 23, 30) is False
    assert mon.is_late_night(datetime(2026, 12, 1, 23, 35, 0), 23, 30) is True
    assert mon.is_late_night(datetime(2026, 12, 2, 1, 15, 0), 23, 30) is True

    mon.on_activity_tick(
        category="Browsing",
        productive=True,
        duration_sec=5,
        now=datetime(2026, 12, 1, 23, 35, 0),
    )
    assert sleep_alerts == ["23:35"]


def test_sunday_weekly_wrapped(tmp_path: Path) -> None:
    _ensure_qapp()

    db = ActivityStorage(tmp_path / "weekly.db")
    sums = tmp_path / "summaries"
    vault_dir = tmp_path / "vault"
    vault = ScreenshotVault(vault_dir, allowed_root=vault_dir)
    cfg = AppConfig(gemini_api_key="fake-key", summary_hour=22, summary_minute=0)

    # Sunday 2026-12-06 has tracked activity
    sunday_dt = datetime(2026, 12, 6, 22, 5, 0)
    db.log_activity(
        window_title="main.py",
        process_name="Code.exe",
        category="Coding",
        summary="Building features",
        productive=True,
        focus_score=9,
        duration_sec=3600,
        now=datetime(2026, 12, 6, 16, 0, 0),
    )

    sched = DailySummaryScheduler(
        lambda: cfg, db, client_factory=_FakeGeminiClient, summaries_dir=sums, vault=vault
    )
    # Saturday should NOT trigger weekly wrapped
    assert sched.should_trigger_weekly_summary(datetime(2026, 12, 5, 22, 5, 0)) is False
    # Sunday at 22:05 SHOULD trigger weekly wrapped
    assert sched.should_trigger_weekly_summary(sunday_dt) is True

    md = sched.generate_weekly_sync(sunday_dt)
    wkey = sched.week_key_for(sunday_dt)
    assert f"Weekly Wrapped {wkey}" in md
    assert (sums / f"weekly_{wkey}.md").exists()
    assert sched.should_trigger_weekly_summary(sunday_dt) is False


def test_foxdesk_sync_and_config_defaults(monkeypatch) -> None:
    from pet_app import foxdesk_sync

    cfg = AppConfig()
    assert cfg.unlocked_pets == ["fox", "cat", "bot"]
    assert cfg.vip_active is False

    empty_res = foxdesk_sync.sync_unlocked_pets("")
    assert empty_res.ok is False
    assert empty_res.unlocked_pet_ids == ["fox", "cat", "bot"]

    monkeypatch.setattr(
        foxdesk_sync,
        "_http_json",
        lambda url, **kwargs: (
            200,
            {
                "user": {"email": "dhruv@example.com", "activePetId": "panda"},
                "hasActiveVip": True,
                "unlockedPetIds": ["fox", "cat", "bot", "panda", "golden-kitsune"],
            },
        ),
    )
    res = foxdesk_sync.sync_unlocked_pets("fake-jwt-token")
    assert res.ok is True
    assert res.email == "dhruv@example.com"
    assert res.active_pet_id == "panda"
    assert res.vip_active is True
    assert "golden-kitsune" in (res.unlocked_pet_ids or [])

    _ensure_qapp()
    from pet_app.pet_widget import DesktopPetWidget

    widget = DesktopPetWidget(character="fox")
    widget.set_character("panda")
    assert widget._character == "panda"
    assert "panda" in widget._sprites


def test_local_cloud_bridge_roundtrip() -> None:
    import json as _json
    import urllib.request as _req
    from pet_app.local_bridge import LocalCloudBridge

    received: list[dict] = []
    controls: list[dict] = []
    bridge = LocalCloudBridge(
        on_auth_payload=lambda p: received.append(p),
        on_control_payload=lambda p: controls.append(p),
        get_status=lambda: {"character": "panda", "paused": False},
        port=18767,
    )
    bridge.start()
    try:
        req = _req.Request(
            "http://127.0.0.1:18767/api/cloud-auth",
            data=_json.dumps({"accessToken": "tok_123", "activePetId": "panda"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "Origin": "https://foxdesk-ai.vercel.app"},
            method="POST",
        )
        with _req.urlopen(req, timeout=3) as resp:
            assert resp.status == 200
        assert received == [{"accessToken": "tok_123", "activePetId": "panda"}]

        with _req.urlopen("http://127.0.0.1:18767/api/status", timeout=3) as st_resp:
            st = _json.loads(st_resp.read().decode("utf-8"))
            assert st["running"] is True
            assert st["character"] == "panda"

        ctrl_req = _req.Request(
            "http://127.0.0.1:18767/api/cloud-control",
            data=_json.dumps({"action": "quit"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "Origin": "https://foxdesk-ai.vercel.app"},
            method="POST",
        )
        with _req.urlopen(ctrl_req, timeout=3) as ctrl_resp:
            assert ctrl_resp.status == 200
        assert controls == [{"action": "quit"}]
    finally:
        bridge.stop()


def test_daily_summary_quota_fallback(tmp_path: Path) -> None:
    from pet_app.gemini_client import GeminiClient

    db = ActivityStorage(tmp_path / "quota.db")
    db.log_activity(
        window_title="main.py",
        process_name="Code.exe",
        category="Coding",
        summary="Fixing quota fallback",
        productive=True,
        focus_score=9,
        duration_sec=120,
        now=datetime(2026, 12, 1, 18, 0, 0),
    )

    client = GeminiClient("fake-key")

    def _raise_429(**kwargs):
        raise RuntimeError("429 RESOURCE_EXHAUSTED. Quota exceeded.")

    client._generate_with_fallback = _raise_429  # type: ignore[method-assign]
    acts = db.get_day_activities("2026-12-01")
    stats = db.get_day_stats("2026-12-01")
    md = client.generate_daily_summary("2026-12-01", acts, stats, goals=["Ship fix"])
    assert "Offline Local Report" in md
    assert "Fixing quota fallback" in md
    assert "Ship fix" in md
