# TypeSprint — Bilingual Typing Speed Test (English + اردو)

Test your typing speed in **English and Urdu** — live WPM, accuracy, consistency score, timed and word modes, and your personal-best history. Free, no sign-up, nothing uploaded.

👉 **Live demo:** https://bilingual-typing-test.vercel.app/

## What it does

- **Two languages:** English passages and original Urdu passages (Urdu script, RTL). Most typing tests are English-only — this one treats Urdu typists as first-class.
- **Two modes:** Timed tests (30s / 60s / 2 min) and word-count tests (25 / 50 words). In timed mode the test keeps flowing with fresh passages when you finish one.
- **Live feedback:** WPM, accuracy, timer and progress update as you type, with per-character highlighting — correct in green, mistakes in red, and a caret on the current character.
- **Results that mean something:** final WPM, raw WPM, accuracy, correct/incorrect characters, and a **consistency score** (how steady your speed was, second by second).
- **Personal bests & history:** your best WPM per language/mode and your last 12 tests are saved in localStorage, shown as a bar chart. Copy your result to share it.
- **Keyboard-first:** click the text and start typing — the timer starts on your first keystroke. `Tab` restarts with a new text.

## Tech stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript**
- **Tailwind CSS**
- Fully client-side — no API keys, no backend, no tracking. Results live in your browser only.

## Run it locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## How WPM is calculated

One "word" is 5 characters, including spaces. WPM = (correct characters ÷ 5) ÷ minutes typed. Raw WPM counts every keystroke, correct or not.

## License

MIT — use it, fork it, improve it.
