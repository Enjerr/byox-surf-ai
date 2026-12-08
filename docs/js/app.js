import { load } from "./store.js";
import { renderHome } from "./ui-home.js";
import { renderAlmeria } from "./ui-almeria.js";
import { renderSpot } from "./ui-spot.js";
import { renderMap } from "./ui-map.js";
import { renderWallet } from "./ui-wallet.js";
import { renderAlerts, renderSettings, checkAlerts } from "./ui-settings.js";
import { initGoogleAuth, shouldGateApp, renderLoginGate, renderAuthSlot } from "./auth.js";
import { claimLoginAndDaily } from "./crypto.js";
import { syncAccountWithCloud } from "./cloud-sync.js";
import { $, setActiveNav } from "./ui-util.js";

const view = $("#view");

async function route() {
  const hash = location.hash.replace(/^#\/?/, "");
  const [page, arg] = hash.split("/");
  window.scrollTo(0, 0);
  renderAuthSlot();
  if (shouldGateApp() && page !== "ajustes") {
    setActiveNav("home");
    renderLoginGate(view, () => route());
    return;
  }
  if (page === "spot" && arg) {
    setActiveNav("home");
    await renderSpot(view, decodeURIComponent(arg));
  } else if (page === "almeria") {
    setActiveNav("almeria");
    await renderAlmeria(view);
  } else if (page === "mapa") {
    setActiveNav("map");
    await renderMap(view);
  } else if (page === "wallet") {
    setActiveNav("wallet");
    await renderWallet(view);
  } else if (page === "alertas") {
    setActiveNav("alerts");
    await renderAlerts(view);
  } else if (page === "ajustes") {
    setActiveNav("settings");
    renderSettings(view);
  } else {
    setActiveNav("home");
    await renderHome(view);
  }
  if (load().user && page !== "wallet") claimLoginAndDaily(load().user).then((r) => r.wallet && syncAccountWithCloud(load().user, r.wallet)).catch(() => null);
  syncConfig();
}

export async function syncConfig() {
  try {
    const s = load();
    const c = await caches.open("surfai-config");
    const prev = await c.match("./__config").then((r) => (r ? r.json() : {})).catch(() => ({}));
    const cfg = { enabled: s.alerts.enabled, threshold: s.alerts.threshold, favorites: s.favorites, calib: s.calib, lastNotified: { ...(prev.lastNotified || {}), ...s.alerts.lastNotified } };
    await c.put("./__config", new Response(JSON.stringify(cfg), { headers: { "Content-Type": "application/json" } }));
  } catch {
  }
}

function netBanner() {
  const b = $("#net-banner");
  b.hidden = navigator.onLine;
  b.textContent = "Sin conexión: mostrando la última previsión guardada.";
}

let deferred = null;
addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  deferred = ev;
  $("#install-btn").hidden = false;
});
$("#install-btn").onclick = async () => {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  $("#install-btn").hidden = true;
};

addEventListener("hashchange", route);
addEventListener("online", netBanner);
addEventListener("offline", netBanner);
netBanner();
initGoogleAuth({ onAuthChange: () => route() });

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!reloaded) {
      reloaded = true;
      location.reload();
    }
  });
  navigator.serviceWorker.register("./sw.js", { type: "module", scope: "./" }).catch(() => null);
}

const splash = $("#splash");
const splashStart = Date.now();
const hideSplash = () => {
  if (!splash) return;
  const wait = Math.max(0, 650 - (Date.now() - splashStart));
  setTimeout(() => splash.classList.add("hide"), wait);
};

route().finally(hideSplash).then(() => checkAlerts().catch(() => null)).then(syncConfig);
setInterval(() => checkAlerts().catch(() => null).then(syncConfig), 30 * 60000);