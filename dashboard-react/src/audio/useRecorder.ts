import { useEffect, useRef, useState } from "react";
import { type Dropout } from "./partialTake";
import { RecorderController } from "./recorderController";

// Microphone capture shared by RecordButton, Singing and PhraseMatch. start()
// rejects if the mic can't be opened; stop() resolves with the recorded blob.
// If the mic ends mid-take (headset sleeps, link drops) `dropout` is set; the
// owner then calls stop() as usual, which returns the partial take (or null if
// it was under a second). stop() is idempotent per take.
export function useRecorder() {
  const [dropout, setDropout] = useState<Dropout | null>(null);
  const ctl = useRef<RecorderController | null>(null);
  if (!ctl.current) ctl.current = new RecorderController(setDropout);
  useEffect(() => () => ctl.current?.release(), []);

  async function start(): Promise<void> {
    setDropout(null);
    await ctl.current!.start();
  }
  const stop = () => ctl.current!.stop();

  return { start, stop, dropout };
}
