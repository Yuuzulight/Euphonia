import { useEffect, useState } from "react";
import { getSavedDeviceId, listInputDevices, resolveDeviceId, saveDeviceId, type InputDevice } from "../audio/inputDevices";
import { t } from "../i18n";

export function InputDevicePicker() {
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [saved, setSaved] = useState<string | null>(getSavedDeviceId);

  useEffect(() => {
    const refresh = () => listInputDevices().then(setDevices, () => setDevices([]));
    refresh();
    navigator.mediaDevices?.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refresh);
  }, []);

  const missing = saved !== null && resolveDeviceId(saved, devices) === undefined;
  return (
    <div className="input-device">
      <label>
        <h3>{t("🎙️ Microphone")}</h3>
        <select
          value={saved ?? ""}
          onChange={(e) => {
            const id = e.target.value || null;
            saveDeviceId(id);
            setSaved(id);
          }}
        >
          <option value="">{t("System default")}</option>
          {missing && <option value={saved!}>{t("Saved device (not connected)")}</option>}
          {devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      {missing && <p className="cap">{t("Saved device not found — using system default")}</p>}
    </div>
  );
}
