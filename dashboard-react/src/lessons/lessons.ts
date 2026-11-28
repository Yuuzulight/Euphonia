// Lesson content is paraphrased from L's Voice Training Guide (https://rentry.co/Lsguide),
// with pointers to the Selene Archive (https://selenearchive.github.io/).
// The guide suggests about a month per level and moving on before mastering a section;
// nothing here is locked or required.

import { t } from "../i18n";

export type DrillKind = "whisperSlide" | "pitchSteps" | "darkBright" | "intonation";

export interface Lesson {
  id: number;
  level: 1 | 2 | 3 | 4;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  summary: string;
  links: { label: string; url: string }[];
  routine: string;
  drill?: DrillKind;
  safety?: string;
}

// F3-F4 in Hz
export const PITCH_BAND_HZ: [number, number] = [174.6, 349.2];

const GUIDE = { label: t("L's Voice Training Guide"), url: "https://rentry.co/Lsguide" };
const SELENE = { label: t("Selene Archive"), url: "https://selenearchive.github.io/" };
const SELENE_GUIDE = { label: t("Selene Archive guide"), url: "https://selenearchive.github.io/guide" };

const SAFETY =
  t("Stay relaxed. Stop if anything hurts, your voice turns hoarse, or it gets tired, and sip some water. Keep your pitch at F4 or below.");

export const LESSONS: Lesson[] = [
  {
    id: 1, level: 1, title: t("Inspiration"), difficulty: "easy",
    summary:
      t("Collect a handful of voices you would like to sound like. Having concrete references gives your ears a target and makes later practice feel purposeful."),
    links: [GUIDE, SELENE],
    routine: t("Pick a few reference voices and listen to them for a few minutes a day, noting what you like about each."),
  },
  {
    id: 2, level: 1, title: t("Vocal tract length"), difficulty: "hard",
    summary:
      t("Resonance partly depends on how long your vocal tract is, and a relaxed, comfortable lift of the larynx shortens it, never a forced one. In the whisper siren you glide smoothly from a whispered \"uhh\" to a whispered \"ehh\", so you feel the shift with no pitch involved. Picturing a big dog sliding to a small dog can help, as long as your throat stays loose."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Whisper a smooth slide from \"uhh\" to \"ehh\" and back, big dog to small dog, with a relaxed throat and an easy motion."),
    drill: "whisperSlide",
    safety: SAFETY,
  },
  {
    id: 3, level: 1, title: t("Pitch"), difficulty: "medium",
    summary:
      t("Learn to find and hold a steady pitch in a comfortable range. Staying inside roughly F3 to F4 keeps things manageable while you build control."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Hold single notes inside the F3-F4 band and try to keep each one steady."),
    drill: "pitchSteps",
    safety: SAFETY,
  },
  {
    id: 4, level: 2, title: t("Resonance"), difficulty: "hard",
    summary:
      t("Resonance is the brightness or darkness of your sound. It comes from combining three things: a raised larynx, a pitch within F3 to F4, and a tongue position that brightens the sound. Tension is likely to creep in while you combine them, so keep checking that you stay relaxed. The drill below follows four steps: hold one comfortable note, say a dark ooo on it, keep the same note and move to a bright eee, then alternate between the two."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Hold one comfortable note in the band. Say a dark ooo, then keep the same note and move to a bright eee, lifting the larynx a little and bringing the tongue forward. Alternate between the two, then relax back."),
    drill: "darkBright",
    safety: SAFETY,
  },
  {
    id: 5, level: 2, title: t("Open quotient"), difficulty: "easy",
    summary:
      t("Open quotient describes how pressed or breathy the sound at your vocal folds is. The target is a softer, breathier voice with less pressing. The guide checks it with an outside spectrogram app, so here it is about listening and comparing rather than a live meter."),
    links: [GUIDE, SELENE],
    routine: t("Say a short phrase in a softer, breathier way with less pressing, then a firmer way, and notice the difference."),
  },
  {
    id: 6, level: 2, title: t("Intonation"), difficulty: "medium",
    summary:
      t("Intonation is how your pitch moves across a sentence. Varied, natural movement makes speech feel expressive, so you practice shaping contours and using a wider range."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Read a sentence with deliberate rises and falls, then check the pitch trace for the range you used."),
    drill: "intonation",
    safety: SAFETY,
  },
  {
    id: 7, level: 3, title: t("Articulation"), difficulty: "medium",
    summary:
      t("Clear, lively consonants and vowels shape how your voice comes across. This lesson is about shaping words crisply without tension."),
    links: [GUIDE, SELENE],
    routine: t("Repeat a few phrases slowly and precisely, then compare them with the phrase match tool."),
  },
  {
    id: 8, level: 3, title: t("Vocal twang"), difficulty: "easy",
    summary:
      t("Twang is a piercing brightness, and it is not the same as a nasal sound. It adds carry and sparkle without needing more volume."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Try a bright, piercing tone on a few words and notice the sharper edge it gives."),
  },
  {
    id: 9, level: 3, title: t("Throat closure"), difficulty: "hard",
    summary:
      t("This lesson is about reducing nasality by using your soft palate, and about narrowing the throat gently. Noticing how your throat closes helps you keep the voice free and sustainable."),
    links: [GUIDE, SELENE],
    routine: t("Speak a few lines, check that air is not leaking through your nose, and narrow the throat only gently, easing off if it feels tight."),
  },
  {
    id: 10, level: 4, title: t("Exploration"), difficulty: "easy",
    summary:
      t("Play with everything you have learned and see what sounds like you. Short mantra phrases give you something simple to repeat while you experiment."),
    links: [GUIDE, SELENE],
    routine: t("Repeat a mantra phrase in different ways and keep the versions that feel natural."),
  },
  {
    id: 11, level: 4, title: t("Polishing"), difficulty: "medium",
    summary:
      t("Refine your favorite sound by comparing it with your reference voices. Small, steady adjustments matter more than big changes here."),
    links: [GUIDE, SELENE],
    routine: t("Record a short take, compare it with a reference, and adjust one small thing."),
  },
  {
    id: 12, level: 4, title: t("Performance"), difficulty: "hard",
    summary:
      t("Bring your voice into real conversations. The guide frames this as a checklist of seven stages, including using your voice in front of others in steps, at your own pace."),
    links: [GUIDE, SELENE_GUIDE],
    routine: t("Use your new voice with others in stages, starting low-stakes, then note what went well."),
  },
];

export function nextLesson(done: ReadonlySet<number>): Lesson {
  return LESSONS.find((l) => !done.has(l.id)) ?? LESSONS[LESSONS.length - 1];
}

const KEY = "vc:lessonsDone";

export function loadDone(): Set<number> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return Array.isArray(raw) ? new Set(raw.filter((n): n is number => Number.isInteger(n))) : new Set();
  } catch {
    return new Set();
  }
}

export function saveDone(ids: ReadonlySet<number>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    // storage unavailable: progress just won't persist
  }
}
