# Design decision

## Scoring (1-5)

| Criterion | Listening Studio | Reasoning Canvas | Voice Journey |
|---|---|---|---|
| Voice-first usability | 5 - mic is the hero, one persistent control | 3 - mic is a dock, reasoning leads | 5 - speech/confirm loop is the structure |
| Accessibility (visually impaired) | 4 - few controls, linear; waveform needs spoken equivalent | 4 - timeline is a proper ordered list, but 3 columns are heavy for screen readers | 5 - one linear sequence of utterance -> interpretation -> confirm, maps directly to a spoken dialogue |
| Mathematical clarity | 4 | 5 - every step is a typeset node with verification | 4 |
| Mobile responsiveness | 5 - single column, sticky mic | 4 - timeline needs collapsing | 5 |
| Teacher review | 3 | 5 - timeline + inspector is a natural audit view | 3 - chat-like, hard to scan |
| Visual uniqueness | 5 | 4 | 4 - risks looking like a chatbot |

## Decision

**Student side = Listening Studio shell + Voice Journey confirmation loop.**
**Teacher side = Reasoning Canvas.**

Reasons:

1. Students need the least possible interface. One workspace with state changes (idle, listening, processing, confirm, verifying, error, solved) beats separate pages.
2. The confirmation loop (heard -> understood -> confirm/correct) is the product's integrity guarantee, so it gets its own distinct "moment" card, but it is a structured card, not a chat bubble. No avatars, no message bubbles.
3. Teachers need to audit, not converse. A numbered reasoning timeline with a spoken/understood/verified inspector gives them that.
4. All three share one design system (Sage & Ink), so it is one product, not three.

## Rules that follow from the product

- The raw ASR transcript is immutable and always rendered in a separate block from the confirmed text and the interpreted expression.
- The UI never auto-corrects a student's mathematics. Invalid steps are shown as invalid, then explained.
- No navigation or state change happens without an explicit user action (button or voice command), and every state is announced via an ARIA live region and optional speech synthesis.
- Colour is never the only signal: every status has an icon and a word.
