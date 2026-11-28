import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { automaticUpdatesKey, startupUpdateMessage } from "./StartupUpdate";
import release from "../desktop/version.json";

export default function UpdateSettings() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(startupUpdateMessage);
  const [automatic, setAutomatic] = useState(
    () => localStorage.getItem(automaticUpdatesKey) !== "off",
  );
  async function update() {
    const native = window.go?.main?.Desktop;
    if (!native) {
      setMessage("Служба обновлений недоступна. Откройте приложение повторно.");
      return;
    }
    setBusy(true);
    setMessage(
      "Проверяем выпуск. Если доступна новая версия, приложение установит её и перезапустится.",
    );
    try {
      setMessage(await native.CheckForUpdate());
    } catch (error) {
      setMessage("Ошибка обновления: " + String(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="update-settings">
      <h2>Версия приложения</h2>
      <p>Капитал {release.version} для Windows x64</p>
      <label className="mandatory">
        <input
          type="checkbox"
          checked={automatic}
          onChange={(e) => {
            setAutomatic(e.target.checked);
            localStorage.setItem(
              automaticUpdatesKey,
              e.target.checked ? "on" : "off",
            );
          }}
        />
        Устанавливать обновления с GitHub при запуске
      </label>
      <button disabled={busy} onClick={update}>
        <RefreshCw size={16} />{" "}
        {busy ? "Проверяем обновление…" : "Проверить обновление"}
      </button>
      <small role="status" aria-live="polite">
        {message ||
          "Если есть новый выпуск, приложение скачается и перезапустится автоматически."}
      </small>
    </section>
  );
}
