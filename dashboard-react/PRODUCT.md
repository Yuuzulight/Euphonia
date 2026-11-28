# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
One person practising voice training and singing, at a desk with a headset microphone. Primary surface is a Windows desktop app (Electron) with a browser mode; phone browsers are secondary. They review live feedback, follow guided lessons and look back over saved takes. Not used while driving (road noise breaks resonance measurement).

## Product Purpose
Replace judging a voice by ear and felt resonance with objective, measured feedback and tracking over time (Praat-based analysis), inside a friendly guided path. Success: the learner knows what to practise next, sees a measurable result, and keeps coming back without pressure.

## Positioning
Measured feedback (a live resonance-vs-pitch map and drills with measurable goals) wrapped in a gentle guided-lessons spine. Lessons with a measurable goal get live drills; the rest are self-study. Third-party guide and clip material is linked out or kept as local, uncommitted copies, never published.

## Operating Context
Calibration (mic distance, then "dark" and "bright" resonance edges) precedes live work. Lessons are four levels, each with a hear-it / try-it / use-it structure, a practice timer with rest prompts, and safety notes. Takes are recorded against phrases from a teleprompter; Progress charts show change over time.

## Capabilities and Constraints
- English and Spanish; all strings go through i18n (English text is the key).
- Eight token-based themes (3 light, 5 dark).
- Works offline-first; no account.
- Out of scope for design work: audio/analysis backend.

## Brand Commitments
The name "Euphonia" stays (decided 2026-11-20), with the existing soft, rounded, friendly character.

## Evidence on Hand
Real lesson content (`src/lessons/lessons.ts`), Selene Archive calibration clips (kept bundled locally, gitignored, to be used in the tutorial and live showcase), screenshots via `scripts/screenshot_tabs.mjs`. No testimonials, user numbers or benchmarks exist; do not invent any.

## Product Principles
1. Calm, no pressure: no streaks, scores or shaming; rest prompts and safety notes stay visible.
2. Show what is measured, and say plainly when something can't be measured.
3. One next step at a time: the app always makes clear what to practise next.
4. Never spoil the learner's own judgement: feedback informs, it does not grade.

## Accessibility & Inclusion
Keyboard operation, visible focus and reduced-motion support are already implemented and must not regress; text must stay legible in all eight themes and in longer Spanish strings.
