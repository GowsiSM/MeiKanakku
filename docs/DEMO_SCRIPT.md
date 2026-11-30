# MeiKanakku — 2-Minute Demo Script (Sarvam Voice Loop)

**Goal:** Show the complete closed voice loop: student speaks a step (Tamil / Tanglish / English), confirms what SymPy understood, hears immediate verification or gentle Tamil spoken guidance via Sarvam Translate + Bulbul TTS, and solves the equation.

---

## Pre-flight checklist (before recording)

1. Set environment variables in `.env`:
   ```bash
   SARVAM_API_KEY=<your-key>
   ASR_ENGINE=sarvam
   ```
2. Pre-warm the SQLite audio cache so playback is instant even on flaky Wi-Fi:
   ```bash
   python scripts/prewarm_sarvam.py
   ```
3. Start backend (`uvicorn app.main:app --port 8000`) and frontend (`npm run dev`).
4. Open `http://localhost:5173/#/settings`:
   - **Language:** `Tanglish (தமிழ் + English)` (or `தமிழ் (Tamil)`)
   - **Spoken feedback:** `On` (default)
   - **Feedback language:** `Follow speech language` (maps `ta-en` → `ta-IN`)
   - **Speech recognition:** `Server models (Sarvam / IndicConformer / Whisper)` (or Browser / Type instead if mic is muted)

---

## Live Demo Steps (0:00 – 2:00)

### 0:00 – 0:20 · Pick the problem
- **Action:** On Home, click **Start speaking**, then select **Two-step equation** (`2x + 4 = 10`).
- **Expected UI:** Stage displays `2x + 4 = 10` and `Tell me your first step`.

### 0:20 – 0:50 · Valid operation step
- **Student speaks:** `"subtract four from both sides"` (or in Tanglish/Tamil: `"irandu pakkamum naalu kazhi"`).
- **Expected ConfirmCard:**
  - What I heard: `"subtract four from both sides"`
  - What I understood: `2x = 6`
- **Action:** Say `"yes"` or press `Y` / **Yes, correct**.
- **Expected result & spoken output:**
  - Badge: **Verified**, chain updates to `2x = 6`.
  - Translated Tamil text appears beneath with speaker icon, and Bulbul TTS plays aloud:
    `2x equals 6` verified in Tamil (e.g., `2x சமம் 6. சரிபார்க்கப்பட்டது.`), keeping `2x` and `6` intact.

### 0:50 – 1:25 · Wrong step → Spoken Tamil explanation
- **Student speaks:** `"x equals six"` (forgetting to divide both sides by 2).
- **Expected ConfirmCard:**
  - What I heard: `"x equals six"`
  - What I understood: `x = 6`
- **Action:** Press `Y` / **Yes, correct**.
- **Expected result & spoken output:**
  - Badge: **Not equivalent — try again** (`one_side_only`).
  - Reasoning chain **stays at `2x = 6`** (never corrupted by the wrong step).
  - Beneath the English hint (`"This step is not equivalent. It looks like the operation was applied to only one side..."`), the Tamil translation renders with a speaker icon and auto-plays in Tamil via Bulbul TTS.
  - Note: If the browser blocks autoplay, click the visible **Play explanation** button.

### 1:25 – 1:45 · Correct step → Solved + spoken praise
- **Student speaks:** `"x equals three"`.
- **Action:** Confirm `x = 3` (`Y`).
- **Expected result & spoken output:**
  - Badge: **Verified** · phase **Solved**.
  - Translated Tamil praise displays and plays aloud (`x = 3` verified, problem solved).

### 1:45 – 2:00 · Teacher Reasoning Canvas
- **Action:** Click **Finish and submit** → open **Teacher** view (`#/teacher`, PIN `2468`) → click the submission.
- **Expected UI:** Shows `raw_asr_transcript` (`"x equals six"`) immutably alongside `first_invalid_step` (`one_side_only`) and the hint given.
