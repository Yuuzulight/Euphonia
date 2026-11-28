import { t } from "../i18n";
export const DEVICE_KEY = "vc:inputDevice"; // LiveScreen reads the same key

export type InputDevice = { deviceId: string; label: string };

export async function listInputDevices(): Promise<InputDevice[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all
    .filter((d) => d.kind === "audioinput")
    .map((d, i) => ({
      deviceId: d.deviceId,
      label:
        d.deviceId === "default"
          ? t("Default device (system)")
          : d.deviceId === "communications"
            ? t("Communications device (system)")
            : d.label || t("Microphone {n}", { n: i + 1 }), // labels are empty until mic permission is granted
    }));
}

// The saved id only if that device is still plugged in; undefined = system default.
export function resolveDeviceId(saved: string | null, devices: { deviceId: string }[]): string | undefined {
  return saved && devices.some((d) => d.deviceId === saved) ? saved : undefined;
}

export function getSavedDeviceId(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY) || null;
  } catch {
    return null;
  }
}

export function saveDeviceId(id: string | null): void {
  try {
    if (id) localStorage.setItem(DEVICE_KEY, id);
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* storage blocked: the picker just won't persist */
  }
}
