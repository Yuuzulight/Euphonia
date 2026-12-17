import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecorderController, openMic, RAW_AUDIO } from "./recorderController";
import { dropoutMessage, type Dropout } from "./partialTake";

class FakeTrack extends EventTarget {
  stopped = false;
  stop() { this.stopped = true; }
  end() { this.dispatchEvent(new Event("ended")); }
}
class FakeRecorder extends EventTarget {
  state = "inactive";
  mimeType = "audio/webm";
  start() { this.state = "recording"; }
  stop() { this.halt(); }
  // Final dataavailable arrives asynchronously, then "stop" (Chromium order).
  halt(finalChunk = "end") {
    if (this.state === "inactive") return;
    this.state = "inactive";
    setTimeout(() => {
      const e = new Event("dataavailable") as Event & { data: Blob };
      e.data = new Blob([finalChunk]);
      this.dispatchEvent(e);
      this.dispatchEvent(new Event("stop"));
    }, 0);
  }
}

let clock = 0;
let tracks: FakeTrack[];
let recs: FakeRecorder[];
let drops: Dropout[];
let ctl: RecorderController;

beforeEach(() => {
  clock = 0; tracks = []; recs = []; drops = [];
  ctl = new RecorderController((d) => drops.push(d), {
    openMic: async () => {
      const t = new FakeTrack();
      tracks.push(t);
      return { getAudioTracks: () => [t], getTracks: () => [t] } as unknown as MediaStream;
    },
    createRecorder: () => {
      const r = new FakeRecorder();
      recs.push(r);
      return r as unknown as MediaRecorder;
    },
    now: () => clock,
  });
});

describe("RecorderController", () => {
  it.each(["release", "stop"] as const)("cancels pending permission on %s", async (action) => {
    const pending = ctl.start();
    ctl[action]();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(tracks[0].stopped).toBe(true);
    expect(recs).toHaveLength(0);
  });

  it("discards an older grant arriving after the new recorder starts", async () => {
    const grants: ((stream: MediaStream) => void)[] = [];
    const openMic = () => new Promise<MediaStream>(resolve => grants.push(resolve));
    const createRecorder = vi.fn(() => new FakeRecorder() as unknown as MediaRecorder);
    const controller = new RecorderController(vi.fn(), { openMic, createRecorder, now: () => 0 });
    const stream = (track: FakeTrack) =>
      ({ getAudioTracks: () => [track], getTracks: () => [track] }) as unknown as MediaStream;
    const old = new FakeTrack();
    const current = new FakeTrack();
    const first = controller.start();
    const second = controller.start();
    grants[1](stream(current));
    await second;
    grants[0](stream(old));
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(old.stopped).toBe(true);
    expect(current.stopped).toBe(false);
    expect(createRecorder).toHaveBeenCalledTimes(1);
    controller.release();
    expect(current.stopped).toBe(true);
  });

  it.each(["constructor", "start"])("releases all tracks on %s failure", async (step) => {
    const pair = [new FakeTrack(), new FakeTrack()];
    const fail = () => { throw new Error(step); };
    const controller = new RecorderController(d => drops.push(d), {
      openMic: async () => ({ getTracks: () => pair, getAudioTracks: () => pair } as unknown as MediaStream),
      createRecorder: () => {
        if (step === "constructor") fail();
        const recorder = new FakeRecorder();
        recorder.start = fail;
        return recorder as unknown as MediaRecorder;
      },
      now: () => 0,
    });
    await expect(controller.start()).rejects.toThrow(step);
    pair[0].end();
    expect(pair.every(t => t.stopped)).toBe(true);
    expect(drops).toEqual([]);
  });

  it("user stop delivers the final chunk as one blob, no dropout", async () => {
    await ctl.start();
    clock = 5000;
    const blob = await ctl.stop();
    expect(await blob!.text()).toBe("end");
    expect(drops).toEqual([]);
    expect(tracks[0].stopped).toBe(true);
  });

  it("track ended while recording: partial blob arrives after the final chunk, dropout set", async () => {
    await ctl.start();
    clock = 4900;
    tracks[0].end();
    expect(drops).toEqual([{ seconds: 4 }]);
    const blob = await ctl.stop(); // called right away, before dataavailable has fired
    expect(await blob!.text()).toBe("end");
  });

  it("recorder auto-stops first: dropout still set, blob delivered", async () => {
    await ctl.start();
    clock = 3000;
    recs[0].halt("auto");
    await new Promise((r) => setTimeout(r, 5));
    expect(drops).toEqual([{ seconds: 3 }]);
    tracks[0].end(); // late ended must not report twice
    expect(drops).toHaveLength(1);
    expect(await (await ctl.stop())!.text()).toBe("auto");
  });

  it("two stop() calls give one result", async () => {
    await ctl.start();
    const a = ctl.stop();
    const b = ctl.stop();
    expect(a).toBe(b);
    expect(await a).toBeInstanceOf(Blob);
  });

  it("under one second is not kept and the message says too short", async () => {
    await ctl.start();
    clock = 400;
    tracks[0].end();
    expect(await ctl.stop()).toBeNull();
    expect(dropoutMessage(drops[0])).toContain("too short");
  });

  it("a stale ended from an old recording does not end a new one", async () => {
    await ctl.start();
    await ctl.stop();
    await ctl.start();
    tracks[0].end();
    expect(drops).toEqual([]);
    expect(recs[1].state).toBe("recording");
  });
});

describe("stop timeout", () => {
  afterEach(() => vi.useRealTimers());

  it("timeout with no chunks resolves null, not an empty blob", async () => {
    vi.useFakeTimers();
    await ctl.start();
    recs[0].stop = () => { recs[0].state = "inactive"; };
    clock = 5000;
    const p = ctl.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toBeNull();
    expect(drops).toEqual([]); // user-initiated: no dropout
    expect(tracks[0].stopped).toBe(true);
  });

  it("timeout with chunks present still resolves the blob", async () => {
    vi.useFakeTimers();
    await ctl.start();
    recs[0].stop = () => { recs[0].state = "inactive"; };
    const e = new Event("dataavailable") as Event & { data: Blob };
    e.data = new Blob(["x"]);
    recs[0].dispatchEvent(e);
    clock = 5000;
    const p = ctl.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toBeInstanceOf(Blob);
  });

  it("reports a dropout if the stop was not user-initiated", async () => {
    vi.useFakeTimers();
    await ctl.start();
    recs[0].stop = () => { recs[0].state = "inactive"; };
    clock = 3000;
    tracks[0].end(); // dropped; recorder.stop() is a no-op fake, "stop" never arrives
    const p = ctl.stop();
    await vi.advanceTimersByTimeAsync(2000);
    await p;
    expect(drops).toEqual([{ seconds: 3 }]);
  });
});

describe("openMic constraints", () => {
  const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  function stubMedia(getUserMedia: ReturnType<typeof vi.fn>, saved: string | null) {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal("localStorage", { getItem: () => saved });
  }

  it("records unprocessed audio with the default device", async () => {
    const gum = vi.fn().mockResolvedValue({});
    stubMedia(gum, null);
    await openMic();
    expect(gum).toHaveBeenCalledWith({ audio: raw });
    expect(RAW_AUDIO).toEqual(raw);
  });

  it("keeps the processing off for the saved device and for the fallback", async () => {
    const gum = vi
      .fn()
      .mockRejectedValueOnce({ name: "OverconstrainedError" })
      .mockResolvedValue({});
    stubMedia(gum, "dev1");
    await openMic();
    expect(gum).toHaveBeenNthCalledWith(1, { audio: { ...raw, deviceId: { exact: "dev1" } } });
    expect(gum).toHaveBeenNthCalledWith(2, { audio: raw });
  });
});
