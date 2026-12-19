import { SPOTS, spotById } from "./js/spots.js";
import { buildHours, nowIndex } from "./js/forecast.js";
import { findAlerts, alertText } from "./js/alerts.js";

const VERSION = "surfai-v9";
const SHELL = ["./", "./index.html", "./css/app.css", "./manifest.webmanifest", "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./js/app.js", "./js/auth.js", "./js/cloud-sync.js", "./js/crypto.js", "./js/geo.js", "./js/spots.js", "./js/scoring.js", "./js/forecast.js", "./js/store.js", "./js/ai.js", "./js/alerts.js", "./js/chart.js", "./js/ui-guides.js", "./js/ui-util.js", "./js/ui-home.js", "./js/ui-almeria.js", "./js/ui-spot.js", "./js/ui-ai.js", "./js/ui-map.js", "./js/ui-wallet.js", "./js/ui-settings.js"];
const CDN = ["https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];

self.addEventListener("install", (ev) => {
  ev.waitUntil(
    caches.open(VERSION).then(async (c) => {
      await c.addAll(SHELL);
      await Promise.all(CDN.map((u) => fetch(u, { mode: "cors" }).then((r) => c.put(u, r)).catch(() => null)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION && k !== "surfai-data" && k !== "surfai-config").map((k) => caches.delete(k)));
    const dataCache = await caches.open("surfai-data");
    const reqs = await dataCache.keys();
    await Promise.all(reqs.filter((r) => r.url.includes("cartocdn.com")).map((r) => dataCache.delete(r)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("open-meteo.com")) {
    ev.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) caches.open("surfai-data").then((c) => c.put(req, r.clone()));
          return r;
        })
        .catch(() => caches.open("surfai-data").then((c) => c.match(req)).then((r) => r || Response.error()))
    );
    return;
  }
  if (url.hostname.includes("arcgisonline.com") || url.hostname === "unpkg.com") {
    ev.respondWith(
      caches.open("surfai-data").then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const r = await fetch(req);
        if (r.ok || r.type === "opaque") c.put(req, r.clone());
        return r;
      })
    );
    return;
  }
  if (url.origin === self.location.origin) {
    ev.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) caches.open(VERSION).then((c) => c.put(req, r.clone()));
          return r;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
    );
  }
});

async function backgroundAlerts() {
  const cfgRes = await caches.open("surfai-config").then((c) => c.match("./__config"));
  if (!cfgRes) return;
  const cfg = await cfgRes.json();
  if (!cfg.enabled || !cfg.favorites?.length) return;
  const spots = cfg.favorites.map(spotById).filter(Boolean);
  const lat = spots.map((s) => s.lat).join(",");
  const lon = spots.map((s) => s.lon).join(",");
  const [m, w] = await Promise.all([
    fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,wind_wave_height,wind_wave_direction,wind_wave_period,sea_level_height_msl&timezone=auto&forecast_days=4&cell_selection=sea`).then((r) => r.json()),
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m,wind_direction_10m&daily=sunrise,sunset&wind_speed_unit=kmh&timezone=auto&forecast_days=4`).then((r) => r.json())
  ]);
  const ma = Array.isArray(m) ? m : [m];
  const wa = Array.isArray(w) ? w : [w];
  const entries = spots.map((spot, i) => {
    const hours = buildHours(spot, ma[i], null, wa[i], cfg.calib?.[spot.id]?.factor ?? 1);
    return { spot, hours, startIdx: nowIndex(hours, ma[i]?.utc_offset_seconds ?? 3600) };
  });
  const seen = cfg.lastNotified || {};
  for (const a of findAlerts(entries, cfg.threshold, seen).filter((x) => x.isNew)) {
    await self.registration.showNotification("🌊 ¡Hay olas! " + a.spot.name, { body: alertText(a), tag: a.key, icon: "./icons/icon-192.png", data: { url: `./#/spot/${a.spot.id}` } });
    seen[a.key] = Date.now();
  }
  const c = await caches.open("surfai-config");
  await c.put("./__config", new Response(JSON.stringify({ ...cfg, lastNotified: seen }), { headers: { "Content-Type": "application/json" } }));
}

self.addEventListener("periodicsync", (ev) => {
  if (ev.tag === "surf-alerts") ev.waitUntil(backgroundAlerts().catch(() => null));
});

self.addEventListener("notificationclick", (ev) => {
  ev.notification.close();
  const url = ev.notification.data?.url || "./";
  ev.waitUntil(
    self.clients.matchAll({ type: "window" }).then((list) => {
      for (const c of list) if ("focus" in c) {
        c.navigate(url);
        return c.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});

self.SPOTS_COUNT = SPOTS.length;