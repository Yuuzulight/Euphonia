import { getSavedDeviceId } from "./inputDevices";
import { partialTake, type Dropout } from "./partialTake";

// Browser processing would distort pitch, loudness and brightness; live view uses the same.
export const RAW_AUDIO = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

// Saved device first; if it is unplugged, fall back to the system default.
export async function openMic(): Promise<MediaStream> {
  const id = getSavedDeviceId();
  if (id) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...RAW_AUDIO, deviceId: { exact: id } } });
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name !== "OverconstrainedError" && name !== "NotFoundError") throw e;
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: RAW_AUDIO });
}

export type Deps = {
  openMic: () => Promise<MediaStream>;
  createRecorder: (s: MediaStream) => MediaRecorder;
  now: () => number;
};

const realDeps: Deps = {
  openMic,
  createRecorder: (s) => new MediaRecorder(s),
  now: () => performance.now(),
};

const STOP_TIMEOUT_MS = 2000;

type Session = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  t0: number;
  userStop: boolean; // the owner asked to stop (or tore us down)
  dropped: boolean; // the recording ended without being asked to
  keep: boolean;
  stopped: Promise<void>; // resolves on the recorder's own "stop" event, after the final dataavailable
  result?: Promise<Blob | null>;
};

// Mic lifecycle without React. A recording that ends on its own (track "ended"
// or the recorder auto-stopping) reports a dropout once and still yields the
// partial take from stop().
export class RecorderController {
  private generation = 0;
  private session: Session | null = null;
  constructor(
    private onDropout: (d: Dropout) => void,
    private deps: Deps = realDeps,
  ) {}

  async start(): Promise<void> {
    this.release(); // an old session can no longer report anything
    const generation = this.generation;
    const stream = await this.deps.openMic();
    try {
      if (generation !== this.generation) throw new DOMException("Recording cancelled", "AbortError");
      this.begin(stream);
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      throw error;
    }
  }

  private begin(stream: MediaStream) {
    const recorder = this.deps.createRecorder(stream);
    const s: Session = {
      recorder, stream, chunks: [], t0: this.deps.now(),
      userStop: false, dropped: false, keep: true, stopped: null as unknown as Promise<void>,
    };
    s.stopped = new Promise<void>((resolve) =>
      recorder.addEventListener("stop", () => {
        this.markDropout(s);
        resolve();
      }),
    );
    recorder.addEventListener("dataavailable", (e) => s.chunks.push((e as BlobEvent).data));
    stream.getAudioTracks()[0]?.addEventListener("ended", () => {
      this.markDropout(s);
      if (recorder.state !== "inactive") recorder.stop();
    });
    recorder.start();
    this.session = s;
  }

  private markDropout(s: Session) {
    if (this.session !== s || s.userStop || s.dropped) return;
    s.dropped = true;
    const take = partialTake(this.deps.now() - s.t0);
    s.keep = take.keep;
    this.onDropout({ seconds: take.seconds });
  }

  // Idempotent: repeat calls while in flight get the same promise.
  stop(): Promise<Blob | null> {
    this.generation++;
    const s = this.session;
    if (!s) return Promise.resolve(null);
    if (s.result) return s.result;
    if (!s.dropped && s.recorder.state !== "inactive") s.userStop = true;
    s.result = (async () => {
      if (s.recorder.state !== "inactive") s.recorder.stop();
      // Safety net: a recorder that never fires "stop" must not leave the UI stuck.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<void>((r) => (timer = setTimeout(() => { this.markDropout(s); r(); }, STOP_TIMEOUT_MS)));
      await Promise.race([s.stopped, timedOut]);
      clearTimeout(timer);
      s.stream.getTracks().forEach((t) => t.stop());
      if (this.session === s) this.session = null;
      return s.keep && s.chunks.length > 0 ? new Blob(s.chunks, { type: s.recorder.mimeType }) : null;
    })();
    return s.result;
  }

  release() {
    this.generation++;
    const s = this.session;
    if (!s) return;
    s.userStop = true;
    s.stream.getTracks().forEach((t) => t.stop());
    this.session = null;
  }
}
