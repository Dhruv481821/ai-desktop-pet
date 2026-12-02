"""FoxDesk AI cloud account login & unlocked-pets sync client (stdlib only)."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from .config import ASSETS_DIR, DATA_DIR

DEFAULT_API_BASE = "https://foxdesk-ai.vercel.app"
SUPABASE_URL = "https://fdeejcxbxeiehxieevli.supabase.co"
SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zZSVv5hRTSz-8Vo5AGstkw_uQHjd1yX"
FREE_STARTER_PETS = ["fox", "cat", "bot"]


@dataclass
class SyncResult:
    """Result of syncing unlocked pets from FoxDesk AI."""

    ok: bool
    email: str = ""
    active_pet_id: str = ""
    unlocked_pet_ids: list[str] | None = None
    vip_active: bool = False
    error: str = ""


def _http_json(
    url: str,
    method: str = "GET",
    payload: dict | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = 12,
) -> tuple[int, dict]:
    req_headers = {"Accept": "application/json"}
    if headers:
        req_headers.update(headers)
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        req_headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            body = {"error": raw}
        return exc.code, body
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        return 0, {"error": str(exc)}


def send_email_otp(email: str) -> tuple[bool, str]:
    """Request a 6-digit login code / magic link from Supabase Auth."""
    clean_email = email.strip()
    if not clean_email or "@" not in clean_email:
        return False, "Please enter a valid email address."

    status, body = _http_json(
        f"{SUPABASE_URL}/auth/v1/otp",
        method="POST",
        payload={"email": clean_email, "create_user": True},
        headers={
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Authorization": f"Bearer {SUPABASE_PUBLISHABLE_KEY}",
        },
    )
    if 200 <= status < 300:
        return True, "Code sent! Check your email inbox for the 6-digit OTP."
    msg = body.get("msg") or body.get("error_description") or body.get("error") or f"HTTP {status}"
    return False, str(msg)


def verify_email_otp(email: str, otp_code: str) -> tuple[bool, str, str]:
    """Verify 6-digit email OTP and return (ok, access_token, error_msg)."""
    clean_email = email.strip()
    clean_code = otp_code.strip()
    if not clean_email or not clean_code:
        return False, "", "Email and 6-digit code are required."

    status, body = _http_json(
        f"{SUPABASE_URL}/auth/v1/verify",
        method="POST",
        payload={"email": clean_email, "token": clean_code, "type": "email"},
        headers={
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Authorization": f"Bearer {SUPABASE_PUBLISHABLE_KEY}",
        },
    )
    token = body.get("access_token") if isinstance(body, dict) else None
    if 200 <= status < 300 and token:
        return True, str(token), ""
    msg = body.get("msg") or body.get("error_description") or body.get("error") or f"HTTP {status}"
    return False, "", str(msg)


def sign_in_with_password(email: str, password: str) -> tuple[bool, str, str]:
    """Sign in with email & password via Supabase Auth and return (ok, access_token, error_msg)."""
    clean_email = email.strip()
    if not clean_email or not password:
        return False, "", "Email and password are required."

    status, body = _http_json(
        f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
        method="POST",
        payload={"email": clean_email, "password": password},
        headers={
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Authorization": f"Bearer {SUPABASE_PUBLISHABLE_KEY}",
        },
    )
    token = body.get("access_token") if isinstance(body, dict) else None
    if 200 <= status < 300 and token:
        return True, str(token), ""
    msg = body.get("msg") or body.get("error_description") or body.get("error") or f"HTTP {status}"
    return False, "", str(msg)


def sync_unlocked_pets(access_token: str, api_base: str = DEFAULT_API_BASE) -> SyncResult:
    """Fetch unlocked pet IDs and VIP status from FoxDesk AI /api/my-pets."""
    if not access_token.strip():
        return SyncResult(
            ok=False,
            unlocked_pet_ids=list(FREE_STARTER_PETS),
            error="Not signed in.",
        )

    base = api_base.rstrip("/")
    status, body = _http_json(
        f"{base}/api/my-pets",
        method="GET",
        headers={"Authorization": f"Bearer {access_token.strip()}"},
    )
    if status == 200 and isinstance(body, dict):
        raw_ids = body.get("unlockedPetIds") or FREE_STARTER_PETS
        merged = list(dict.fromkeys([*FREE_STARTER_PETS, *[str(x) for x in raw_ids]]))
        user_info = body.get("user") if isinstance(body.get("user"), dict) else {}
        return SyncResult(
            ok=True,
            email=str(user_info.get("email") or ""),
            active_pet_id=str(user_info.get("activePetId") or ""),
            unlocked_pet_ids=merged,
            vip_active=bool(body.get("hasActiveVip")),
        )

    err = body.get("error") if isinstance(body, dict) else f"HTTP {status}"
    return SyncResult(
        ok=False,
        unlocked_pet_ids=list(FREE_STARTER_PETS),
        error=str(err or f"Sync failed (HTTP {status})"),
    )


def ensure_pet_sprite(pet_id: str, api_base: str = DEFAULT_API_BASE) -> Path | None:
    """Locate a pet's PNG locally or download it from FoxPet AI web assets."""
    clean_id = pet_id.strip()
    if not clean_id:
        return None

    cache_dir = DATA_DIR / "pets_cache"
    candidates = [
        ASSETS_DIR / f"{clean_id}.png",
        ASSETS_DIR / "pets" / f"{clean_id}.png",
        cache_dir / f"{clean_id}.png",
    ]
    for path in candidates:
        if path.exists():
            return path

    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / f"{clean_id}.png"
    url = f"{api_base.rstrip('/')}/assets/pets/{clean_id}.png"
    try:
        req = urllib.request.Request(url, headers={"Accept": "image/png"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status == 200:
                data = resp.read()
                if data:
                    target.write_bytes(data)
                    return target
    except Exception:
        pass
    return None
