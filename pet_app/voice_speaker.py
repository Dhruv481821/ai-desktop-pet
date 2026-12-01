"""Spoken daily summary TTS engine using Edge Neural Voices with offline Windows SAPI fallback."""

from __future__ import annotations

import asyncio
import ctypes
import os
import re
import subprocess
import tempfile
import threading
import time
from pathlib import Path


def markdown_to_speech_text(markdown: str, max_chars: int = 1600) -> str:
    """Strip markdown formatting into clean, natural spoken Hinglish/English text."""
    text = re.sub(r"```[\s\S]*?```", " ", markdown)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^#{1,6}\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"[*_~>|]+", " ", text)
    text = re.sub(r"^\s*[-+•]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_chars:
        cut = text[:max_chars].rsplit(".", 1)[0]
        text = cut + "." if len(cut) > 200 else text[:max_chars]
    return text


def _play_mp3_winmm(mp3_path: Path, stop_event: threading.Event) -> None:
    """Play an MP3 file on Windows using built-in winmm.dll MCI API without extra packages."""
    if os.name != "nt":
        return
    winmm = ctypes.windll.winmm
    alias = f"pet_tts_{int(time.monotonic() * 1000)}"
    path_str = str(mp3_path.resolve())
    err = winmm.mciSendStringW(f'open "{path_str}" type mpegvideo alias {alias}', None, 0, 0)
    if err != 0:
        raise RuntimeError(f"MCI open failed with code {err}")
    try:
        winmm.mciSendStringW(f"play {alias}", None, 0, 0)
        buf = ctypes.create_unicode_buffer(64)
        while not stop_event.is_set():
            winmm.mciSendStringW(f"status {alias} mode", buf, 64, 0)
            if buf.value.lower() not in ("playing", "seeking"):
                break
            stop_event.wait(0.25)
    finally:
        winmm.mciSendStringW(f"stop {alias}", None, 0, 0)
        winmm.mciSendStringW(f"close {alias}", None, 0, 0)


def _speak_windows_sapi(text: str) -> None:
    """Offline fallback using built-in Windows System.Speech."""
    if os.name != "nt":
        return
    escaped = text.replace("'", "''")
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$s.Rate = 1; "
        f"$s.Speak('{escaped}')"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps],
        check=False,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


class VoiceSpeaker:
    """Non-blocking TTS speaker for reading the 10 PM daily summary aloud."""

    def __init__(self) -> None:
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()

    def stop(self) -> None:
        self._stop_event.set()
        with self._lock:
            t = self._thread
        if t and t.is_alive():
            t.join(timeout=1.5)

    def speak_async(
        self,
        markdown_or_text: str,
        voice: str = "en-IN-NeerjaExpressiveNeural",
        on_done=None,
    ) -> None:
        """Speak the summary in a background thread, stopping any previous playback first."""
        self.stop()
        clean = markdown_to_speech_text(markdown_or_text)
        if not clean:
            return
        self._stop_event.clear()
        thread = threading.Thread(
            target=self._run,
            args=(clean, voice, on_done),
            name="PetVoiceSpeaker",
            daemon=True,
        )
        with self._lock:
            self._thread = thread
        thread.start()

    def _run(self, text: str, voice: str, on_done) -> None:
        tmp_path: Path | None = None
        try:
            import edge_tts

            fd, raw = tempfile.mkstemp(suffix=".mp3", prefix="pet_summary_")
            os.close(fd)
            tmp_path = Path(raw)

            async def _synth() -> None:
                comm = edge_tts.Communicate(text, voice=voice, rate="+4%")
                await comm.save(str(tmp_path))

            asyncio.run(_synth())
            if not self._stop_event.is_set():
                _play_mp3_winmm(tmp_path, self._stop_event)
        except Exception:
            if not self._stop_event.is_set():
                _speak_windows_sapi(text)
        finally:
            if tmp_path and tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass
            if on_done is not None:
                try:
                    on_done()
                except Exception:
                    pass
