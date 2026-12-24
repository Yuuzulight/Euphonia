import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";

// Only destinations linked by onboarding, calibration, lessons and migration.
const externalLinks = new Set([
  "https://aistudio.google.com/apikey",
  "https://selenearchive.github.io/",
  "https://selenearchive.github.io/guide",
  "https://rentry.co/Lsguide",
  "https://mashironlabs.com/euphonia/",
]);

function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function externalDestination(raw: string): string | null {
  const url = parseUrl(raw);
  return url && externalLinks.has(url.href) ? url.href : null;
}

export function isDashboard(raw: string): boolean {
  const url = parseUrl(raw);
  return url?.protocol === "app:" && url.host === "dashboard" &&
    !url.username && !url.password;
}

// The listener is scoped to the window's WebContents. Reject subframes and
// detached frames even when the top-level page is still trusted.
export function trustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  return !!frame && frame === event.sender.mainFrame && isDashboard(frame.url);
}
