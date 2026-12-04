import { scoreHour, normalizeTide, clamp } from "./scoring.js";

export const MARINE_MODELS = ["meteofrance_wave", "ecmwf_wam025", "ncep_gfswave025"];
export const WEATHER_MODELS = ["ecmwf_ifs025", "icon_seamless", "gfs_seamless", "meteofrance_seamless"];
const MARINE = "https://marine-api.open-meteo.com/v1/marine";
const WEATHER = "https://api.open-meteo.com/v1/forecast";
const MARINE_VARS = "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,wind_wave_height,wind_wave_direction,wind_wave_period,sea_level_height_msl,sea_surface_temperature";
const ENS_VARS = "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period";
const WIND_VARS = "wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m";
const TTL = 45 * 60 * 1000;

export function marineUrl(lat, lon, days = 16) {
  return `${MARINE}?latitude=${lat}&longitude=${lon}&hourly=${MARINE_VARS}&timezone=auto&forecast_days=${days}&cell_selection=sea`;
}

export function ensembleUrl(lat, lon) {
  return `${MARINE}?latitude=${lat}&longitude=${lon}&hourly=${ENS_VARS}&timezone=auto&forecast_days=7&cell_selection=sea&models=${MARINE_MODELS.join(",")}`;
}

export function weatherUrl(lat, lon, days = 16) {
  return `${WEATHER}?latitude=${lat}&longitude=${lon}&hourly=${WIND_VARS}&daily=sunrise,sunset&wind_speed_unit=kmh&timezone=auto&forecast_days=${days}&models=${WEATHER_MODELS.join(",")}`;
}

async function fetchJSON(url, timeout = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.reason || `HTTP ${r.status}`);
    return j;
  } finally {
    clearTimeout(t);
  }
}

function cacheGet(key) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function cacheSet(key, data) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    try {
      Object.keys(globalThis.localStorage || {}).filter((k) => k.startsWith("fc:")).forEach((k) => globalThis.localStorage.removeItem(k));
    } catch {
    }
  }
}

export function modelSeries(block, name, models) {
  const out = {};
  if (!block) return out;
  for (const m of models) if (Array.isArray(block[`${name}_${m}`])) out[m] = block[`${name}_${m}`];
  if (Object.keys(out).length === 0 && Array.isArray(block[name])) out.best = block[name];
  return out;
}

export function mean(vals) {
  const v = vals.filter((x) => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function circularMean(degs) {
  const v = degs.filter((x) => x != null && Number.isFinite(x));
  if (!v.length) return null;
  let s = 0;
  let c = 0;
  for (const d of v) {
    s += Math.sin((d * Math.PI) / 180);
    c += Math.cos((d * Math.PI) / 180);
  }
  return ((Math.atan2(s, c) * 180) / Math.PI + 360) % 360;
}

function std(vals) {
  const v = vals.filter((x) => x != null && Number.isFinite(x));
  if (v.length < 2) return 0;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
}

function at(series, i) {
  return Object.values(series).map((arr) => arr[i]);
}

export function buildHours(spot, marine, ens, weather, calib = 1) {
  const mh = marine?.hourly || {};
  const times = mh.time || weather?.hourly?.time || [];
  const wh = weather?.hourly || {};
  const wIdx = new Map((wh.time || []).map((t, i) => [t, i]));
  const eh = ens?.hourly || {};
  const eIdx = new Map((eh.time || []).map((t, i) => [t, i]));
  const ws = modelSeries(wh, "wind_speed_10m", WEATHER_MODELS);
  const wd = modelSeries(wh, "wind_direction_10m", WEATHER_MODELS);
  const wg = modelSeries(wh, "wind_gusts_10m", WEATHER_MODELS);
  const wt = modelSeries(wh, "temperature_2m", WEATHER_MODELS);
  const ens6 = {};
  for (const v of ENS_VARS.split(",")) ens6[v] = modelSeries(eh, v, MARINE_MODELS);
  const daily = weather?.daily || {};
  const rise = Object.values(modelSeries(daily, "sunrise", WEATHER_MODELS))[0] || [];
  const set = Object.values(modelSeries(daily, "sunset", WEATHER_MODELS))[0] || [];
  const sun = new Map((daily.time || []).map((d, i) => [d, [rise[i], set[i]]]));
  const tide = mh.sea_level_height_msl || [];
  const tide01 = normalizeTide(times, tide);
  const hours = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const j = wIdx.get(t);
    const speeds = j != null ? at(ws, j) : [];
    const h = {
      time: t,
      waveH: mh.wave_height?.[i] ?? null,
      waveT: mh.wave_period?.[i] ?? null,
      waveDir: mh.wave_direction?.[i] ?? null,
      swellH: mh.swell_wave_height?.[i] ?? null,
      swellT: mh.swell_wave_period?.[i] ?? null,
      swellDir: mh.swell_wave_direction?.[i] ?? null,
      windH: mh.wind_wave_height?.[i] ?? null,
      windT: mh.wind_wave_period?.[i] ?? null,
      windDir: mh.wind_wave_direction?.[i] ?? null,
      sst: mh.sea_surface_temperature?.[i] ?? null,
      tide: tide[i] ?? null,
      tide01: tide01[i],
      windSpeed: j != null ? mean(speeds) : null,
      windDirection: j != null ? circularMean(at(wd, j)) : null,
      gust: j != null ? mean(at(wg, j)) : null,
      temp: j != null ? mean(at(wt, j)) : null,
      windSpread: std(speeds)
    };
    const s = sun.get(t.slice(0, 10));
    h.daylight = s && s[0] && s[1] ? t >= s[0].slice(0, 13) + ":00" && t <= s[1] : Number(t.slice(11, 13)) >= 7 && Number(t.slice(11, 13)) <= 19;
    Object.assign(h, scoreHour(h, spot, { calib }));
    const k = eIdx.get(t);
    const members = [];
    if (k != null) {
      for (const m of Object.keys(ens6.wave_height)) {
        const g = (v) => ens6[v][m]?.[k] ?? null;
        const mh0 = g("wave_height");
        if (!(mh0 > 0.05) && (h.waveH ?? 0) > 0.2) continue;
        const r = scoreHour({ swellH: g("swell_wave_height"), swellT: g("swell_wave_period") ?? g("wave_period"), swellDir: g("swell_wave_direction") ?? g("wave_direction"), waveH: g("wave_height"), waveT: g("wave_period"), waveDir: g("wave_direction"), windSpeed: h.windSpeed, windDirection: h.windDirection, tide01: h.tide01 }, spot, { calib });
        if (r.surfH != null) members.push(r);
      }
    }
    if (members.length >= 2 && h.surfH != null) {
      const hs = members.map((m) => m.surfH).concat(h.surfH);
      h.surfMin = Math.min(...hs);
      h.surfMax = Math.max(...hs);
      const spreadH = (h.surfMax - h.surfMin) / (mean(hs) + 0.4);
      h.conf = Math.round(clamp(1 - spreadH * 0.8 - h.windSpread / 40, 0.15, 0.98) * 100);
      h.models = members.length + 1;
    } else if (h.surfH != null) {
      const lead = i / 24;
      h.conf = Math.round(clamp(0.85 - lead * 0.045 - h.windSpread / 40, 0.1, 0.9) * 100);
      h.models = 1;
    }
    hours.push(h);
  }
  return hours;
}

export async function loadSpotRaw(spot, { force = false } = {}) {
  const key = `fc:${spot.id}`;
  const cached = cacheGet(key);
  if (!force && cached && Date.now() - cached.at < TTL) return { ...cached.data, at: cached.at, cached: true };
  try {
    const [marine, ens, weather] = await Promise.all([
      fetchJSON(marineUrl(spot.lat, spot.lon)),
      fetchJSON(ensembleUrl(spot.lat, spot.lon)).catch(() => null),
      fetchJSON(weatherUrl(spot.lat, spot.lon))
    ]);
    const data = { marine, ens, weather };
    cacheSet(key, data);
    return { ...data, at: Date.now(), cached: false };
  } catch (e) {
    if (cached) return { ...cached.data, at: cached.at, cached: true, stale: true, error: String(e.message || e) };
    throw e;
  }
}

export async function loadOverview(spots) {
  const key = `fc:overview:${spots.length}`;
  const cached = cacheGet(key);
  if (cached && Date.now() - cached.at < TTL) return cached.data;
  const lat = spots.map((s) => s.lat).join(",");
  const lon = spots.map((s) => s.lon).join(",");
  try {
    const [m, w] = await Promise.all([
      fetchJSON(`${MARINE}?latitude=${lat}&longitude=${lon}&hourly=${MARINE_VARS}&timezone=auto&forecast_days=7&cell_selection=sea`, 30000),
      fetchJSON(`${WEATHER}?latitude=${lat}&longitude=${lon}&hourly=${WIND_VARS}&daily=sunrise,sunset&wind_speed_unit=kmh&timezone=auto&forecast_days=7`, 30000)
    ]);
    const ma = Array.isArray(m) ? m : [m];
    const wa = Array.isArray(w) ? w : [w];
    const data = spots.map((s, i) => ({ id: s.id, marine: ma[i], weather: wa[i] }));
    cacheSet(key, data);
    return data;
  } catch (e) {
    if (cached) return cached.data;
    throw e;
  }
}

export async function loadGrid(points, days = 3) {
  const key = `fc:grid:${points.length}`;
  const cached = cacheGet(key);
  if (cached && Date.now() - cached.at < TTL * 2) return cached.data;
  const lat = points.map((p) => p[0]).join(",");
  const lon = points.map((p) => p[1]).join(",");
  const [m, w] = await Promise.all([
    fetchJSON(`${MARINE}?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_direction,wave_period&timezone=Europe/Madrid&forecast_days=${days}`, 40000),
    fetchJSON(`${WEATHER}?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh&timezone=Europe/Madrid&forecast_days=${days}`, 40000)
  ]);
  const ma = Array.isArray(m) ? m : [m];
  const wa = Array.isArray(w) ? w : [w];
  const data = {
    time: ma[0]?.hourly?.time || [],
    offset: ma[0]?.utc_offset_seconds ?? 3600,
    points: points.map((p, i) => ({ lat: p[0], lon: p[1], h: ma[i]?.hourly?.wave_height || [], d: ma[i]?.hourly?.wave_direction || [], t: ma[i]?.hourly?.wave_period || [], ws: wa[i]?.hourly?.wind_speed_10m || [], wd: wa[i]?.hourly?.wind_direction_10m || [] }))
  };
  cacheSet(key, data);
  return data;
}

export function localHourString(utcOffsetSec = 3600, now = new Date()) {
  return new Date(now.getTime() + utcOffsetSec * 1000).toISOString().slice(0, 13) + ":00";
}

export function nowIndex(hours, utcOffsetSec = 3600, now = new Date()) {
  const local = localHourString(utcOffsetSec, now);
  const i = hours.findIndex((h) => h.time >= local);
  return i < 0 ? 0 : i;
}
