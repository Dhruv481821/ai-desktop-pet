"""Gemini API client for screenshot understanding and 10 PM daily summaries."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field

from .storage import ActivityRecord

FALLBACK_MODELS = (
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
)


def _is_quota_error(exc: Exception) -> bool:
    status = getattr(exc, "code", None)
    msg = str(exc).lower()
    return status == 429 or "resource_exhausted" in msg or "quota" in msg

CATEGORIES = (
    "Coding",
    "Study",
    "Productivity",
    "Browsing",
    "Communication",
    "Design",
    "Entertainment",
    "Idle",
    "Other",
)


class _ActivitySchema(BaseModel):
    category: str = Field(
        description=(
            "One of: Coding, Study, Productivity, Browsing, "
            "Communication, Design, Entertainment, Idle, Other"
        )
    )
    summary: str = Field(
        description="Concise 1-sentence description (max 18 words) of what the user is doing on screen."
    )
    productive: bool = Field(
        description="True if the activity is work, learning, coding, planning, or constructive; False for passive entertainment/distraction."
    )
    focus_score: int = Field(
        description="Estimated focus level from 1 (distracted/idle) to 10 (deep focused work)."
    )


@dataclass
class ActivityInsight:
    """Structured insight extracted from a single screen capture."""

    category: str
    summary: str
    productive: bool
    focus_score: int


def _format_duration(seconds: int) -> str:
    mins, secs = divmod(max(0, seconds), 60)
    hours, mins = divmod(mins, 60)
    if hours > 0:
        return f"{hours}h {mins}m"
    if mins > 0:
        return f"{mins}m {secs}s"
    return f"{secs}s"


def _parse_json_fallback(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if match:
        cleaned = match.group(0)
    return json.loads(cleaned)


class GeminiClient:
    """Wrapper around google-genai for screenshot analysis and daily coaching summaries."""

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key.strip()
        if not self._api_key:
            raise ValueError("Gemini API key is missing. Set GEMINI_API_KEY or configure it in Settings.")
        self._client = genai.Client(
            api_key=self._api_key,
            http_options=types.HttpOptions(timeout=30000),
        )

    def _generate_with_fallback(
        self,
        *,
        preferred_model: str,
        contents: Any,
        config: types.GenerateContentConfig,
    ):
        candidates = [preferred_model] + [m for m in FALLBACK_MODELS if m != preferred_model]
        last_exc: Exception | None = None
        for idx, candidate in enumerate(candidates):
            try:
                return self._client.models.generate_content(
                    model=candidate,
                    contents=contents,
                    config=config,
                )
            except Exception as exc:
                last_exc = exc
                status = getattr(exc, "code", None)
                err_name = type(exc).__name__.lower()
                err_msg = str(exc).lower()
                is_transient = (
                    status in (404, 429, 500, 503, 504)
                    or isinstance(exc, (TimeoutError, OSError))
                    or "timeout" in err_name
                    or "timed out" in err_msg
                )
                if is_transient and idx < len(candidates) - 1:
                    continue
                raise
        if last_exc is not None:
            raise last_exc
        raise RuntimeError("No Gemini model available.")

    def analyze_screenshot(
        self,
        image_bytes: bytes,
        window_title: str,
        process_name: str,
        model: str = "gemini-3.6-flash",
    ) -> ActivityInsight:
        """Analyze a screenshot (JPEG bytes) and return structured activity insight."""
        prompt = (
            "You are an observant, helpful AI desktop pet tracking what the user is doing on their screen.\n"
            f"Active process: {process_name or 'Unknown'}\n"
            f"Active window title: {window_title or 'Unknown'}\n\n"
            "Look at the screenshot and classify the user's current activity accurately.\n"
            f"Allowed categories: {', '.join(CATEGORIES)}.\n"
            "Keep `summary` specific (mention the topic, file, video, or website visible) and under 18 words.\n"
            "Never output sensitive secrets like passwords or OTPs if accidentally visible."
        )

        response = self._generate_with_fallback(
            preferred_model=model,
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"),
                prompt,
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_ActivitySchema,
                temperature=0.2,
            ),
        )

        data = _parse_json_fallback(response.text or "{}")
        category = str(data.get("category", "Other")).strip()
        if category not in CATEGORIES:
            category = "Other"

        summary = str(data.get("summary", "")).strip() or f"Using {process_name or 'computer'}"
        productive = bool(data.get("productive", True))
        try:
            focus_score = max(1, min(10, int(data.get("focus_score", 5))))
        except (TypeError, ValueError):
            focus_score = 5

        return ActivityInsight(
            category=category,
            summary=summary,
            productive=productive,
            focus_score=focus_score,
        )

    def generate_daily_summary(
        self,
        date_str: str,
        activities: list[ActivityRecord],
        stats: dict[str, Any],
        language: str = "hinglish",
        model: str = "gemini-3.6-flash",
        goals: list[str] | None = None,
    ) -> str:
        """Generate an end-of-day report on what the user did and how to improve."""
        if not activities:
            return (
                f"# Daily Pet Summary ({date_str})\n\n"
                "Aaj koi activity track nahi hui. Kal pet ko ON rakhiye taaki main aapke din ko track aur summarize kar saku!"
            )

        # Compress timeline into clean lines so even a full 14-hour day fits comfortably in prompt.
        timeline_lines: list[str] = []
        for act in activities:
            time_part = act.timestamp.split("T")[-1][:5]
            dur = _format_duration(act.duration_sec)
            timeline_lines.append(
                f"- [{time_part} | {dur}] ({act.category}, focus {act.focus_score}/10, {act.process_name}): {act.summary}"
            )

        # If extraordinarily long, sample/keep up to 350 merged entries
        if len(timeline_lines) > 350:
            step = max(1, len(timeline_lines) // 350)
            timeline_lines = timeline_lines[::step]

        category_summary = "\n".join(
            f"- **{cat}**: {_format_duration(sec)}"
            for cat, sec in stats.get("by_category_sec", {}).items()
        )
        process_summary = "\n".join(
            f"- **{proc}**: {_format_duration(sec)}"
            for proc, sec in list(stats.get("by_process_sec", {}).items())[:8]
        )

        lang_instruction = (
            "Write in friendly, natural Hinglish (mix of easy Hindi + English, just like a smart caring AI buddy)."
            if language.lower() == "hinglish"
            else "Write in clear, friendly English."
        )

        goal_list = [g.strip() for g in (goals or []) if g.strip()]
        goals_block = ""
        goals_section_instruction = ""
        if goal_list:
            goals_block = "User's Morning Goals for Today:\n" + "\n".join(
                f"- Goal {idx + 1}: {g}" for idx, g in enumerate(goal_list)
            ) + "\n\n"
            goals_section_instruction = (
                "5. **Aaj Ke Goals Scorecard** — compare each morning goal against the activity log, "
                "give an estimated completion percentage for each goal, and an overall Goal Score.\n"
            )

        prompt = (
            f"You are the user's loyal AI Desktop Pet giving them their end-of-day review for {date_str}.\n"
            f"{lang_instruction}\n\n"
            "Here are today's tracked stats:\n"
            f"- Total tracked time: {_format_duration(stats.get('total_sec', 0))}\n"
            f"- Productive time: {_format_duration(stats.get('productive_sec', 0))}\n"
            f"- Average focus score: {stats.get('avg_focus_score', 0)}/10\n\n"
            f"{goals_block}"
            f"Time by Category:\n{category_summary}\n\n"
            f"Top Apps:\n{process_summary}\n\n"
            f"Chronological Activity Log:\n" + "\n".join(timeline_lines) + "\n\n"
            "Generate a well-structured Markdown report with these exact sections:\n"
            "1. **Aaj Aapne Kya-Kya Kiya (Today's Story & Timeline)** — summarize main work blocks, apps, and topics clearly.\n"
            "2. **Aaj Ke Highlights & Wins** — appreciate their focused work and milestones.\n"
            "3. **Kahan Better Kar Sakte The (Areas to Improve)** — point out distractions, excessive context-switching, or wasted time gently and constructively.\n"
            "4. **Kal Ke Liye 3 Practical Action Items** — specific, actionable habits for tomorrow.\n"
            f"{goals_section_instruction}"
            "Be honest, data-backed from the logs above, and encouraging."
        )

        try:
            response = self._generate_with_fallback(
                preferred_model=model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.5),
            )
            return (response.text or "").strip()
        except Exception as exc:
            if not _is_quota_error(exc):
                raise
            return _build_offline_daily_summary(
                date_str=date_str,
                activities=activities,
                stats=stats,
                goals=goal_list,
                language=language,
            )

    def generate_weekly_summary(
        self,
        week_key: str,
        weekly_days: list[dict[str, Any]],
        goals_by_day: dict[str, list[str]] | None = None,
        language: str = "hinglish",
        model: str = "gemini-3.6-flash",
    ) -> str:
        """Generate a Sunday night Weekly Wrapped report across the last 7 days."""
        total_sec = sum(d.get("total_sec", 0) for d in weekly_days)
        if total_sec <= 0:
            return (
                f"# Weekly Wrapped ({week_key})\n\n"
                "Is hafte koi activity track nahi hui. Agle hafte pet ko ON rakhiye!"
            )

        day_lines: list[str] = []
        cat_totals: dict[str, int] = {}
        for d in weekly_days:
            ds = d["date_str"]
            tot = d.get("total_sec", 0)
            prod = d.get("productive_sec", 0)
            focus = d.get("avg_focus_score", 0)
            day_goals = (goals_by_day or {}).get(ds, [])
            goals_note = f" | Goals: {', '.join(day_goals)}" if day_goals else ""
            day_lines.append(
                f"- **{ds}**: Total {_format_duration(tot)}, Productive {_format_duration(prod)}, Focus {focus}/10{goals_note}"
            )
            for cat, sec in d.get("by_category_sec", {}).items():
                cat_totals[cat] = cat_totals.get(cat, 0) + sec

        cat_lines = "\n".join(
            f"- **{cat}**: {_format_duration(sec)}"
            for cat, sec in sorted(cat_totals.items(), key=lambda kv: kv[1], reverse=True)
        )
        lang_instruction = (
            "Write in friendly, energetic Hinglish (mix of easy Hindi + English)."
            if language.lower() == "hinglish"
            else "Write in clear, motivating English."
        )

        prompt = (
            f"You are the user's AI Desktop Pet presenting their Sunday **Weekly Wrapped** for {week_key}.\n"
            f"{lang_instruction}\n\n"
            f"Weekly Total Tracked: {_format_duration(total_sec)}\n"
            f"Weekly Productive Time: {_format_duration(sum(d.get('productive_sec', 0) for d in weekly_days))}\n\n"
            "Day-by-Day Breakdown:\n" + "\n".join(day_lines) + "\n\n"
            f"Weekly Category Totals:\n{cat_lines}\n\n"
            "Create a Markdown Weekly Wrapped report with:\n"
            "1. **Hafte Ka Highlight (Best Day & Total Focus Hours)**\n"
            "2. **Top Categories & Strengths**\n"
            "3. **Sabse Bada Distraction Pattern**\n"
            "4. **Agle Hafte Ke 3 Winning Habits**"
        )
        try:
            response = self._generate_with_fallback(
                preferred_model=model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.5),
            )
            return (response.text or "").strip()
        except Exception as exc:
            if not _is_quota_error(exc):
                raise
            return (
                f"# Weekly Wrapped {week_key} (Offline Summary)\n\n"
                "> Note: Gemini daily free-tier quota was reached, so this report was generated locally.\n\n"
                f"- **Weekly Total Tracked:** {_format_duration(total_sec)}\n"
                f"- **Weekly Productive Time:** {_format_duration(sum(d.get('productive_sec', 0) for d in weekly_days))}\n\n"
                "### Day-by-Day\n" + ("\n".join(day_lines) or "- No activity logged.")
            )

    def ask_pet(
        self,
        question: str,
        activities: list[ActivityRecord],
        stats: dict[str, Any],
        goals: list[str] | None = None,
        image_bytes: bytes | None = None,
        language: str = "hinglish",
        model: str = "gemini-3.6-flash",
    ) -> str:
        """Answer a user question using today's activity memory and optional live screen."""
        timeline_lines = [
            f"- [{a.timestamp.split('T')[-1][:5]} | {_format_duration(a.duration_sec)}] "
            f"({a.category}, {a.process_name}): {a.summary}"
            for a in activities[-60:]
        ]
        goals_txt = ", ".join(goals or []) or "None set"
        lang_hint = (
            "Reply in friendly, concise Hinglish (mix of easy Hindi + English)."
            if language.lower() == "hinglish"
            else "Reply in clear, friendly, concise English."
        )
        prompt = (
            "You are the user's helpful AI Desktop Pet.\n"
            f"{lang_hint}\n\n"
            "Today's Tracked Context:\n"
            f"- Total tracked: {_format_duration(stats.get('total_sec', 0))}\n"
            f"- Productive time: {_format_duration(stats.get('productive_sec', 0))}\n"
            f"- Avg focus: {stats.get('avg_focus_score', 0)}/10\n"
            f"- Morning goals: {goals_txt}\n\n"
            "Recent Timeline:\n" + ("\n".join(timeline_lines) or "- No activity logged yet today.") + "\n\n"
            f"User's Question: {question.strip()}\n"
            "Answer directly and accurately based on the timeline and/or attached live screen."
        )
        contents: list[Any] = [prompt]
        if image_bytes:
            contents = [types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"), prompt]

        try:
            response = self._generate_with_fallback(
                preferred_model=model,
                contents=contents,
                config=types.GenerateContentConfig(temperature=0.4),
            )
            return (response.text or "").strip()
        except Exception as exc:
            if not _is_quota_error(exc):
                raise
            return (
                f"Aaj ka Gemini free-tier daily quota full ho gaya hai, par local logs ke hisaab se: "
                f"Total tracked {_format_duration(stats.get('total_sec', 0))}, "
                f"Productive {_format_duration(stats.get('productive_sec', 0))}, "
                f"Avg focus {stats.get('avg_focus_score', 0)}/10."
            )


def _build_offline_daily_summary(
    *,
    date_str: str,
    activities: list[ActivityRecord],
    stats: dict[str, Any],
    goals: list[str],
    language: str,
) -> str:
    """Build a complete local Markdown daily summary when Gemini quota is exhausted."""
    total_sec = int(stats.get("total_sec", 0) or 0)
    prod_sec = int(stats.get("productive_sec", 0) or 0)
    avg_focus = stats.get("avg_focus_score", 0)
    by_cat = stats.get("by_category_sec", {}) or {}
    by_proc = stats.get("by_process_sec", {}) or {}

    cat_lines = [
        f"- **{cat}:** {_format_duration(int(sec))}"
        for cat, sec in list(by_cat.items())[:6]
    ] or ["- No categories tracked yet"]

    proc_lines = [
        f"- **{proc}:** {_format_duration(int(sec))}"
        for proc, sec in list(by_proc.items())[:6]
    ] or ["- No apps tracked yet"]

    recent_lines = [
        f"- `{a.timestamp.split('T')[-1][:5]}` **[{a.category}]** ({a.process_name}) — {a.summary}"
        for a in activities[-12:]
    ] or ["- No activity blocks logged today."]

    distractions = [a for a in activities if not a.productive]
    distraction_sec = sum(a.duration_sec for a in distractions)

    is_hinglish = language.lower() == "hinglish"
    note = (
        "> ⚠️ **Offline Local Report:** Aaj ka Gemini free-tier daily quota (20 req/day) full ho gaya tha, "
        "isliye aapke local `activity.db` logs se ye report bina error ke generate ki gayi hai."
        if is_hinglish
        else "> ⚠️ **Offline Local Report:** Today's Gemini free-tier daily quota was reached, "
        "so this report was generated directly from your local `activity.db` logs."
    )

    lines = [
        f"# Daily Review — {date_str}",
        "",
        note,
        "",
        "## 1. Aaj Aapne Kya-Kya Kiya (Today's Story & Timeline)",
        f"- **Total Tracked Time:** {_format_duration(total_sec)}",
        f"- **Productive Time:** {_format_duration(prod_sec)}",
        f"- **Average Focus Score:** {avg_focus}/10",
        "",
        "### Top Categories",
        *cat_lines,
        "",
        "### Top Apps",
        *proc_lines,
        "",
        "### Recent Activity Highlights",
        *recent_lines,
        "",
        "## 2. Aaj Ke Highlights & Wins",
        f"- Aapne aaj **{_format_duration(prod_sec)}** productive kaam par focus kiya.",
        "",
        "## 3. Kahan Better Kar Sakte The (Areas to Improve)",
        (
            f"- Distraction / non-productive time: **{_format_duration(distraction_sec)}**."
            if distraction_sec > 0
            else "- Aaj koi major distraction log nahi hua — awesome discipline!"
        ),
        "",
        "## 4. Kal Ke Liye 3 Practical Action Items",
        "1. Sabse pehla important task morning mein Deep Work Lock ke saath start karein.",
        "2. Har 50 min ke baad chota eye-rest break lein.",
        "3. Free-tier quota bachane ke liye Settings mein capture interval 10–15 sec ya deduplication on rakhein.",
    ]

    if goals:
        lines.extend(["", "## 5. Aaj Ke Morning Goals"])
        lines.extend(f"- [ ] {g}" for g in goals)

    return "\n".join(lines)
