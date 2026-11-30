# MeiKanakku — 5-Slide Pitch Outline (Scaler × Wispr Flow: "India Runs on Voice")

## Slide 1 · Problem: Voice-in, English-text-out leaves Indian learners behind
- Millions of Indian students think through algebra in Tamil, Tanglish, or Hindi, and visually impaired learners rely on spoken explanations—not silent text on a screen.
- Existing math tools either force typed English equations or generate unverified LLM answers, while voice tools that only return English text leave the feedback loop half-open.
- When a student makes a mistake (`2x = 6` → `x = 6`), silent English error text doesn't tell them *why* in the language they actually speak.

## Slide 2 · Solution: Closing the Spoken Math Loop
- **Listen → Understand → Confirm → Verify → Speak & Learn**:
  1. **Sarvam Saaras v4 (`codemix`)** transcribes Tamil, Tanglish, Hindi, or English without stripping code-mixed math terms.
  2. **Deterministic Parser + ConfirmCard** shows what was heard vs understood (`Y/N` confirmation before any check).
  3. **SymPy Verifier** checks mathematical equivalence deterministically (zero LLM hallucination) and classifies the exact mistake (`one_side_only`, `sign_error`, `claim_mismatch`).
  4. **Sarvam-Translate + Bulbul v3 TTS** translates the prose around protected equations (`{{EQ1}}`) and speaks the hint aloud in the student's language.

## Slide 3 · Live Demo (`2x + 4 = 10`)
- Student selects `2x + 4 = 10` and speaks `"subtract four from both sides"` → confirmed & verified (`2x = 6`) with spoken Tamil confirmation.
- Student makes a classic error: `"x equals six"` → chain holds at `2x = 6`, screen and Bulbul Tamil voice explain *"you applied the operation to only one side"*.
- Student corrects to `"x equals three"` → verified, solved, and praised in Tamil; Teacher Reasoning Canvas logs the immutable raw transcript and misconception category.

## Slide 4 · Why Sarvam AI
- **Code-mix native (`saaras:v4`):** Indian classrooms switch mid-sentence (*"irandu pakkamum four subtract pannu"*); `mode=codemix` keeps both scripts intact instead of forcing English translation.
- **22-language coverage (`sarvam-translate:v1`):** Translates deterministic hints across Indian languages while our `{{EQn}}` placeholder guard guarantees `2x = 6` is never mangled.
- **Natural voices (`bulbul:v3`) + Classroom resilience:** Clear 24 kHz Indic voices where device `speechSynthesis` is missing, backed by SQLite pre-warming (`scripts/prewarm_sarvam.py`) so repeat hints play instantly even on spotty school Wi-Fi.

## Slide 5 · Honest Limits & What's Next
- **Verified today:** 37 backend tests (parser, SymPy verifier, API, mocked Sarvam STT/translate/TTS + cache/fallback), frontend unit tests + build, and Playwright e2e with mocked `/api/feedback-audio`.
- **Not yet evaluated:** Native-speaker teacher evaluation of Tamil math translation phrasing and Bulbul voice clarity, plus live WER benchmarking across 40+ classroom audio recordings (`docs/TESTING_PLAN.md`).
- **Next:** Field test with Tamil-medium and visually impaired students, tune spoken math pronunciation dictionaries on Bulbul, and expand SymPy coverage beyond linear equations.
