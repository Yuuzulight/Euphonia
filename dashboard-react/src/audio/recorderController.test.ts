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
