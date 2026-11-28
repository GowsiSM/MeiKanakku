# MeiKanakku: verify the student's reasoning

Most math tools are designed to solve a problem for the student. MeiKanakku focuses on a different classroom gap: can a teacher see what the student said, what the app understood, and whether each spoken step preserved the equation?

Students can speak or type steps in Tamil, Tanglish, English, or Hindi. Before verification, the app reads back its interpretation and asks the student to confirm it. A SymPy-backed checker compares the student's claimed result with the prior equation, preserves the first incorrect step, and gives a deterministic hint rather than silently replacing the student's reasoning.

The teacher receives a replayable reasoning timeline and a report that separates the raw transcript, correction, interpreted equation, and verification result. A hash chain, optional HMAC signature, and QR-linked integrity check help reveal later report edits. Practice problems can be generated from recorded error categories with checked answers.

The product is designed for voice-first access, visible uncertainty, and consent-aware evaluation. It includes a prompted recording flow, but actual Tamil/Tanglish speech accuracy has not yet been measured. The current 106-per-language parser smoke score uses generated typed fixtures, not real speech. Audio collection is opt-in, stored on the app server for up to 30 days, and requires appropriate participant or parent/guardian consent.

**Current stage:** working prototype with automated backend, frontend and browser-flow tests. Teacher access is still a shared PIN; there are no class accounts, real-audio benchmark results, or independent device/screen-reader validation. Classroom deployment requires those steps and a legally reviewed child-data policy.
