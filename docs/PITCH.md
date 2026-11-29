# MeiKanakku: verify the student's reasoning

Many students—including blind and low-vision learners and students who find math symbols difficult to type—can explain a solution aloud more naturally than typing symbolic notation. MeiKanakku focuses on a different classroom gap: can a teacher see what the student said, what the app understood, and whether each spoken step preserved the equation? The prototype has not yet been tested with blind or low-vision students.

Students can speak or type steps in Tamil, Tanglish, English, or Hindi. Before verification, the app reads back its interpretation and asks the student to confirm it. A SymPy-backed checker compares the student's claimed result with the prior equation, preserves the first incorrect step, and gives a deterministic hint rather than silently replacing the student's reasoning.

The teacher receives a replayable reasoning timeline and a report that separates the raw transcript, correction, interpreted equation, and verification result. A hash chain, optional HMAC signature, and QR-linked integrity check help reveal later report edits. Practice problems can be generated from recorded error categories with checked answers.

The product is designed for voice-first access, visible uncertainty, and consent-aware evaluation. Browser ASR alternatives can be ranked using parseability and whether the resulting equation is a valid next step; the chosen reading is disclosed before confirmation. It includes a prompted recording flow that is disabled by default, but actual Tamil/Tanglish speech accuracy has not yet been measured. The current 106-per-language parser smoke score uses generated typed fixtures, not real speech. If enabled, audio is stored on the app server for up to 30 days and requires appropriate participant or parent/guardian consent. The on-screen notice is not a legal review.

**Current stage:** working prototype with automated backend, frontend and browser-flow tests. Teacher access is still a shared PIN; there are no class accounts, real-audio benchmark results, or independent device/screen-reader validation. Classroom deployment requires those steps and a legally reviewed child-data policy.

## Deck-ready story

1. **Problem:** students can reason correctly but struggle to type symbolic notation; a conventional solver returns an answer without showing how the student got there.
2. **Primary user:** students who find math symbols difficult to type, including blind and low-vision learners. The product is intended for multilingual Indian classrooms; it has not yet been tested with blind or low-vision students.
3. **Why voice:** “Say your reasoning in your own language; MeiKanakku reads it back and checks each step.” Lead with the spoken equation flow, not the hash chain or QR check.
4. **Demo:** choose `2x + 4 = 10`, say the step, review what was heard and understood, see the first invalid step, recover to `x = 3`, then open the teacher view. Show a math-aware ASR alternative only if the browser supplies one.
5. **Dependencies and limits:** browser speech recognition requires internet and a supported browser (Chromium or Safari; not Firefox). Server ASR requires a configured model and network access. Typed input is the fallback. The prototype can start without secrets, but teacher APIs require a configured shared PIN.
6. **Launch plan:** begin with a supervised, adult-tested pilot after real-audio evaluation, screen-reader/device testing, teacher authentication, and a legally reviewed child-data policy. Do not collect student audio by default; the recording flag is opt-in.
7. **Evidence:** 106/106 generated typed parser fixtures per language (English, Hindi, Tamil, Tanglish), 49 backend tests, 4 frontend unit tests, and 5 browser tests. These are engineering checks, not speech-quality results. Real-audio WER, parse accuracy, and repair ablation remain unmeasured.
8. **Trust layer:** one supporting slide on report integrity and privacy controls; do not make cryptographic features the opening or the core product claim.
