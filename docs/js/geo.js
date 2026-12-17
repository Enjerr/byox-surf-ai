import { bestWindows } from "./scoring.js";

export const MEDALS = {
  gold: { key: "gold", icon: "🥇", label: "Oro", cls: "medal-gold", cardCls: "is-gold" },
  silver: { key: "silver", icon: "🥈", label: "Plata", cls: "medal-silver", cardCls: "is-silver" },
  bronze: { key: "bronze", icon: "🥉", label: "Bronce", cls: "medal-bronze", cardCls: "is-bronze" }
};

export const MEDAL_ORDER = ["gold", "silver", "bronze"];

const RAD = Math.PI / 180;

export function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  const d = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  return Math.round(d * 10) / 10;
}

export function formatDistance(km) {
  if (km == null || !Number.isFinite(km)) return "";
  if (km < 1) return "< 1 km";
  if (km < 20) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function nextWindow(entry, hours = 72) {
  const w = bestWindows(entry.hours.slice(entry.nowIdx, entry.nowIdx + hours), 4, 2);
  return w.sort((a, b) => b.avg - a.avg)[0] || null;
}

export function rankSpotsWithMedals(entries, { hoursWindow = 48, limit = null } = {}) {
  const ranked = entries.map((item) => {
    const entry = item.entry || item;
    const distanceKm = item.distanceKm ?? null;
    const w = nextWindow(entry, hoursWindow);
    const currentScore = entry.hours[entry.nowIdx]?.score ?? -1;
    const rankScore = w ? 1000 + w.avg * Math.min(w.hours, 6) + w.peak * 0.1 : currentScore;
    return { entry, distanceKm, window: w, rankScore, currentScore };
  });
  ranked.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    return b.currentScore - a.currentScore;
  });
  const sliced = limit != null ? ranked.slice(0, limit) : ranked;
  return sliced.map((r, i) => ({ ...r, medal: i < 3 ? MEDALS[MEDAL_ORDER[i]] : null }));
}

export function selectNearbySpots(entries, coords, { maxCount = 6, radiusKm = 180, hoursWindow = 48 } = {}) {
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) return [];
  const withDist = entries
    .map((entry) => ({ entry, distanceKm: haversineKm(coords.lat, coords.lon, entry.spot.lat, entry.spot.lon) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const inRadius = withDist.filter((x) => x.distanceKm <= radiusKm);
  const pool = inRadius.length >= Math.min(3, entries.length) ? inRadius.slice(0, maxCount) : withDist.slice(0, maxCount);
  return rankSpotsWithMedals(pool, { hoursWindow });
}

export function requestUserLocation({ timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const geo = globalThis.navigator?.geolocation;
    if (!geo) return reject(new Error("Tu navegador no soporta geolocalización."));
    geo.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy, at: Date.now() }),
      (err) => {
        const msg = err?.code === 1
          ? "Permiso de ubicación denegado en el navegador."
          : err?.code === 3
            ? "Tiempo agotado al obtener tu ubicación."
            : "No se pudo obtener tu ubicación.";
        reject(new Error(msg));
      },
      { enableHighAccuracy: false, timeout, maximumAge: 15 * 60000 }
    );
  });
}