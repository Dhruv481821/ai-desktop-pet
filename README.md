# AI Desktop Pet (5-Second Screen Tracker & 10 PM Reviewer)

An always-on-top animated Windows desktop companion powered by **PyQt6** and **Google Gemini (`gemini-3.6-flash`)**.

## Features
- **3D Cartoon Animated Pets (`76×76`)**: Switch between 3D Cartoon Red Fox, 3D Cartoon Tabby Kitten, and AI Owl-Bot (`Right-click -> Switch Pet`) with mood-reactive poses (`focused` glasses, `happy` celebration, `sleeping`, `distracted` nudge, `privacy`).
- **Every 5 Seconds Screen Understanding**: Captures your primary screen every 5 seconds, detects the active window, and asks Gemini what you are doing (`Coding`, `Study`, `Productivity`, `Browsing`, `Communication`, `Design`, `Entertainment`, `Idle`).
- **Dedicated Screenshot Vault & Post-Summary Cleanup**: All 5-second screenshots are recorded inside one isolated folder (`D:\AI_Pet_Screenshots` if `D:` drive exists, otherwise `%LOCALAPPDATA%\AI_Pet_Screenshots`), and after the 10:00 PM final summary is delivered, that day's screenshots are automatically deleted. Delete permission is strictly locked to that single folder only.
- **Morning Goals → 10 PM Goal Scorecard**: Prompts for your 3 daily goals on startup and grades your progress at 10:00 PM.
- **Smart Focus Nudge & Break Timer**: Gently nudges when distracted too long (default 15 min), celebrates 60-min focus streaks, and reminds you for eye-rest & water breaks every 50 min.
- **Deep Work / Pomodoro Focus Lock**: Start `25m / 45m / 60m` Focus Lock sessions with instant distraction alerts and completion score (`Right-click -> Start Deep Work`).
- **Visual Analytics Dashboard**: Hourly focus bar chart, top category bars, and 7-day productivity trend (`Right-click -> Analytics Dashboard`).
- **Sunday Night Weekly Wrapped**: Automatically compiles a 7-day **Weekly Wrapped** report every Sunday at 10:00 PM (`Right-click -> Weekly Wrapped`).
- **Spoken 10 PM Summary**: Reads your Hinglish/English daily summary aloud via Edge Neural Voices (with offline Windows SAPI fallback).
- **Late-Night Sleep Guard**: Gently switches to sleeping pose and nudges you to rest if active after `23:30` (configurable in Settings).
- **Ask Pet Quick Chat**: Ask your pet anything about today's timeline or live screen (`Right-click -> Ask Pet (Chat)`).
- **Buddy / Couple Accountability Mode**: Share high-level daily Focus Score %, Productive %, and Goals count with a partner via `PETBUDDY:` code or a shared OneDrive/Google Drive folder (`Right-click -> Buddy Mode`) — zero screenshots or private logs shared.
- **Automatic Privacy Protection**: Skips screen capture automatically when active window titles contain privacy keywords (`incognito`, `inprivate`, `password`, `1password`, `bitwarden`, `netbanking`, `otp`), plus one-click **Pause / Privacy Mode**.

## Option A: Standalone `.exe` (No Python Required)
Download `AIDesktopPet-Windows.zip` from **GitHub Releases**, extract it, and double-click **`AIDesktopPet.exe`**.

## Option B: 1-Click Setup from Source (Any Windows 10/11 PC)
1. Install **Python 3.10+** (from [python.org](https://www.python.org/downloads/), check *"Add python.exe to PATH"*).
2. Download or clone this repository, then double-click **`install.bat`**:
   - Creates `.venv` and installs all dependencies
   - Creates a **Desktop shortcut** (`AI Desktop Pet`) with the custom icon
   - Enables **Windows Auto-Start** on login
   - Launches the **Welcome Setup Wizard** where you paste your free [Google AI Studio Gemini API Key](https://aistudio.google.com/apikey) and pick your pet!

## Manual Run
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```
