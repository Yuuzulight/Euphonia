import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "./src/theme/ThemeProvider";
import { ContourChart } from "./src/components/ContourChart";
import { RecordButton } from "./src/components/RecordButton";

export function mount() {
  const root = createRoot(document.body.appendChild(document.createElement("section")));
  const detail = { duration_s: 2, register_floor_hz: 120, frames: { t: [0, 1, 2], hz: [null, null, null] }, phrases: [] };
  root.render(<ThemeProvider>
    <div id="fixture">
      <RecordButton onRecorded={() => {}} />
      <ContourChart plain detail={detail} overlay={[100, 110, null, 200, 210]} />
      <ContourChart plain detail={detail} overlay={[null]} />
    </div>
  </ThemeProvider>);
  return () => root.unmount();
}
