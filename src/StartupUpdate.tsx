import { useEffect, useState, type ReactNode } from "react";
import { isDesktop } from "./desktop";

export const automaticUpdatesKey = "kapital-auto-update";
export let startupUpdateMessage = "";
let attempt: Promise<void> | undefined;

async function checkOnLaunch() {
  try {
    const native = window.go?.main?.Desktop;
    if (!native) return;
    startupUpdateMessage = await native.CheckForUpdate();
  } catch (e) {
    startupUpdateMessage =
      "Не удалось проверить обновление при запуске. " + String(e);
  }
}
export default function StartupUpdate({ children }: { children: ReactNode }) {
  const [checking, setChecking] = useState(
    () => isDesktop && localStorage.getItem(automaticUpdatesKey) !== "off",
  );
  useEffect(() => {
    if (!checking) return;
    let live = true;
    attempt ??= checkOnLaunch();
    attempt.finally(() => {
      if (live) setChecking(false);
    });
    return () => {
      live = false;
    };
  }, [checking]);
  return checking ? (
    <main className="startup-update" role="status">
      <h1>Капитал</h1>
      <p>
        Проверяем обновление. При наличии нового выпуска приложение обновится и
        откроется снова.
      </p>
    </main>
  ) : (
    children
  );
}
