import { bestWindows } from "./scoring.js";

export function findAlerts(entries, threshold, lastNotified = {}, horizonHours = 72) {
  const out = [];
  for (const { spot, hours, startIdx = 0 } of entries) {
    const slice = hours.slice(startIdx, startIdx + horizonHours);
    const wins = bestWindows(slice, threshold, 2);
    if (!wins.length) continue;
    const top = wins.slice().sort((a, b) => (a.start < b.start ? -1 : 1))[0];
    const key = `${spot.id}@${top.start}`;
    out.push({ spot, window: top, key, isNew: !lastNotified[key] });
  }
  return out.sort((a, b) => b.window.peak - a.window.peak);
}

export function alertText(a) {
  const d = new Date(a.window.start + ":00");
  const day = d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric" });
  return `${a.spot.name}: ${a.window.avg}/10 de media (pico ${a.window.peak}) el ${day} de ${a.window.start.slice(11, 16)} a ${a.window.end.slice(11, 16)}`;
}

export async function ensurePermission() {
  if (!("Notification" in globalThis)) return "unsupported";
  if (Notification.permission === "default") return Notification.requestPermission();
  return Notification.permission;
}

export async function notify(title, body, tag) {
  if (!("Notification" in globalThis) || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, tag, icon: "./icons/icon-192.png", badge: "./icons/icon-192.png" });
      return true;
    }
  } catch {
  }
  new Notification(title, { body, tag });
  return true;
}

export async function registerBackgroundSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg && "periodicSync" in reg) {
      const st = await navigator.permissions.query({ name: "periodic-background-sync" });
      if (st.state === "granted") {
        await reg.periodicSync.register("surf-alerts", { minInterval: 3 * 3600 * 1000 });
        return true;
      }
    }
  } catch {
  }
  return false;
}
