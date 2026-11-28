import type { GeneratedInsight, Recording } from "./types";

// Mirrors electron/src/updater.ts's UpdateStatus — kept in sync manually
// (same pattern as zones.ts's intentional duplication) since the renderer
// can't import from electron/src directly.
export type UpdateStatus =
  | { state: "checking" }
  | { state: "available"; version: string }
  | { state: "not-available" }
  | { state: "downloading"; percent: number }
  | { state: "downloaded"; version: string };

export interface MelodyNote {
  start_s: number;
  dur_s: number;
  midi: number;
}
export interface Melody {
  name: string;
  notes: MelodyNote[];
}
// Mirrors vc_analysis/cli.py's `sing` output.
export interface SingResult {
  notes: (MelodyNote & { median_cents_error: number | null; hit: boolean })[];
  range: { low_hz: number; high_hz: number; low_midi: number; high_midi: number } | null;
  mode: "exact" | "relative";
  transposition_cents: number | null;
  transposition_semitones: number | null;
  summary: { hits: number; voiced: number; total: number; mean_abs_cents: number | null };
}

// Mirrors vc_analysis/cli.py's `match` output; contour_st is the user's contour in semitones
// relative to their own median (null = unvoiced).
export interface MatchResult {
  offset_semitones: number;
  shape_error_semitones: number;
  contour_st: (number | null)[];
}

// Mirrors vc_analysis/reference.py's ReferenceTarget.to_dict().
export interface ReferenceTarget {
  id: string;
  label: string;
  f0_median: number;
  f0_p10: number;
  f0_p90: number;
  f1: number | null;
  f2: number | null;
  f3: number | null;
  contour_st: number[];
  source_path: string;
}

export interface SessionInput {
  kind: "sing" | "match";
  label: string;
  mode?: "exact" | "relative";
  hits?: number | null;
  voiced?: number | null;
  total?: number | null;
  mean_abs_cents?: number | null;
  transposition_cents?: number | null;
  low_hz?: number | null;
  high_hz?: number | null;
  offset_semitones?: number | null;
  shape_error_semitones?: number | null;
}
export type Session = SessionInput & { id: string; date: string };

export interface EuphoniaBridge {
  createRecording(payload: {
    audioBase64: string;
    mimeType: string;
    label: string;
    note?: string;
  }): Promise<void>;
  deleteRecording(id: number): Promise<void>;
  deleteAllRecordings(): Promise<void>;
  exportRecordings(): Promise<{ canceled: boolean; path?: string }>;
  settings: {
    getStatus(): Promise<{ hasKey: boolean; source?: "saved" | "env" | null }>;
    setKey(key: string): Promise<void>;
    clearKey(): Promise<void>;
  };
  insights: {
    get(recordingId: number): Promise<GeneratedInsight | null>;
    generate(recording: Recording): Promise<GeneratedInsight>;
    regenerateWithGemini(recording: Recording): Promise<GeneratedInsight>;
  };
  updates: {
    onStatus(callback: (status: UpdateStatus) => void): () => void;
    install(): Promise<void>;
  };
  /** Desktop only (absent in browser mode): Voice Coach sidecar commands.
      `run` resolves with the JSON the sidecar prints; rejects with its error. */
  vc?: {
    run(args: string[], takeToken?: string): Promise<unknown>; // sing/range/match need setTake's token
    pickAudio(): Promise<string | null>; // file name only; main keeps the path
    listTargets(): Promise<ReferenceTarget[]>;
    setTake(audioBase64: string, mimeType: string): Promise<string>; // main keeps the temp file; returns an opaque token
    listMelodies(): Promise<Melody[]>;
    deleteTarget(id: string): Promise<boolean>; // removes the target JSON and its imported clip
    saveSession(input: SessionInput): Promise<Session | { error: string }>;
    listSessions(): Promise<Session[]>; // newest first
    deleteSession(id: string): Promise<boolean>;
    clearSessions(): Promise<number>; // count deleted
  };
  /** Desktop only — repaints the native title bar. Absent in browser mode,
      which is why it's optional and called with `?.`. Implemented in
      electron/src/preload.ts (see Task 10). */
  setTheme?: (id: string) => void;
}

declare global {
  interface Window {
    euphonia: EuphoniaBridge;
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.slice(result.indexOf(",") + 1)); // strip data: URL prefix
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
