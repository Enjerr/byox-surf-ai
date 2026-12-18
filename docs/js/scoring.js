export const LABELS = [
  { max: 1, range: "0.0–0.9", text: "Plano", color: "#64748b", grad: "linear-gradient(135deg,#94a3b8 0%,#64748b 50%,#475569 100%)", desc: "Sin olas surfeables (< 0,25 m) o mar plato." },
  { max: 3, range: "1.0–2.9", text: "Pobre", color: "#38bdf8", grad: "linear-gradient(135deg,#7dd3fc 0%,#0284c7 52%,#0369a1 100%)", desc: "Olas muy pequeñas, desordenadas o viento en contra." },
  { max: 5, range: "3.0–4.9", text: "Regular", color: "#22c55e", grad: "linear-gradient(135deg,#4ade80 0%,#16a34a 52%,#15803d 100%)", desc: "Surfeable pero mejorable; válido para quitar el mono." },
  { max: 7, range: "5.0–6.9", text: "Bueno", color: "#eab308", grad: "linear-gradient(135deg,#fde047 0%,#eab308 50%,#a16207 100%)", desc: "Buen baño: tamaño, periodo y viento equilibrados." },
  { max: 8.5, range: "7.0–8.4", text: "Muy bueno", color: "#f97316", grad: "linear-gradient(135deg,#fdba74 0%,#f97316 50%,#c2410c 100%)", desc: "Condiciones destacadas con líneas limpias y fuerza." },
  { max: 11, range: "8.5–10", text: "Épico", color: "#ef4444", grad: "linear-gradient(135deg,#fda4af 0%,#ef4444 50%,#991b1b 100%)", desc: "Sesión memorable: tamaño ideal, periodo largo y terral." }
];

export const ENERGY_LEVELS = [
  { max: 20, range: "0–19 kJ", text: "Muy baja", color: "#bae6fd", textColor: "#082f49", grad: "linear-gradient(135deg,#e0f2fe 0%,#bae6fd 52%,#7dd3fc 100%)", desc: "Mar muy flojo o casi plano; apenas empuje." },
  { max: 60, range: "20–59 kJ", text: "Suave", color: "#7dd3fc", textColor: "#082f49", grad: "linear-gradient(135deg,#bae6fd 0%,#38bdf8 52%,#0ea5e9 100%)", desc: "Olas suaves, ideales para iniciación o longboard." },
  { max: 150, range: "60–149 kJ", text: "Moderada", color: "#0284c7", textColor: "#ffffff", grad: "linear-gradient(135deg,#38bdf8 0%,#0284c7 52%,#0369a1 100%)", desc: "Empuje firme y surfeable; baño clásico de diario." },
  { max: 350, range: "150–349 kJ", text: "Fuerte", color: "#2563eb", textColor: "#ffffff", grad: "linear-gradient(135deg,#60a5fa 0%,#2563eb 50%,#3730a3 100%)", desc: "Buena pegada y pared; exige remada y técnica." },
  { max: 800, range: "350–799 kJ", text: "Muy potente", color: "#3730a3", textColor: "#f8fafc", grad: "linear-gradient(135deg,#4f46e5 0%,#3730a3 50%,#1e1b4b 100%)", desc: "Marejada potente con series pesadas; nivel avanzado." },
  { max: Infinity, range: "≥ 800 kJ", text: "Extrema", color: "#2e1065", textColor: "#f8fafc", grad: "linear-gradient(135deg,#4c1d95 0%,#2e1065 55%,#14082b 100%)", desc: "Energía oceánica muy pesada y peligrosa; expertos." }
];

export const PERIOD_LEVELS = [
  { max: 6, range: "< 6 s", text: "Muy corto", color: "#bae6fd", textColor: "#082f49", grad: "linear-gradient(135deg,#e0f2fe 0%,#bae6fd 52%,#7dd3fc 100%)" },
  { max: 8, range: "6–7 s", text: "Corto", color: "#7dd3fc", textColor: "#082f49", grad: "linear-gradient(135deg,#bae6fd 0%,#38bdf8 52%,#0ea5e9 100%)" },
  { max: 11, range: "8–10 s", text: "Medio", color: "#0284c7", textColor: "#ffffff", grad: "linear-gradient(135deg,#38bdf8 0%,#0284c7 52%,#0369a1 100%)" },
  { max: 14, range: "11–13 s", text: "Largo", color: "#2563eb", textColor: "#ffffff", grad: "linear-gradient(135deg,#60a5fa 0%,#2563eb 50%,#3730a3 100%)" },
  { max: Infinity, range: "≥ 14 s", text: "Muy largo", color: "#2e1065", textColor: "#f8fafc", grad: "linear-gradient(135deg,#4c1d95 0%,#2e1065 55%,#14082b 100%)" }
];

export function energyLevelFor(kj) {
  return ENERGY_LEVELS.find((l) => kj < l.max) || ENERGY_LEVELS[ENERGY_LEVELS.length - 1];
}

export function periodLevelFor(T) {
  return PERIOD_LEVELS.find((l) => T < l.max) || PERIOD_LEVELS[PERIOD_LEVELS.length - 1];
}

export function waveEnergyKJ(surfH, period) {
  if (!ok(surfH) || surfH <= 0) return 0;
  const T = ok(period) && period > 0 ? period : 6;
  return Math.round(0.49 * surfH * surfH * T * T * 10) / 10;
}

export function labelFor(score) {
  return LABELS.find((l) => score < l.max) || LABELS[LABELS.length - 1];
}

export function angDiff(a, b) {
  const d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return d;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function exposure(dir, facing, window = 70) {
  if (dir == null || !Number.isFinite(dir)) return 0;
  const d = angDiff(dir, facing);
  const inner = Math.max(10, window * 0.3);
  const outer = window + 35;
  if (d <= inner) return 1;
  if (d >= outer) return 0.03;
  return Math.max(0.03, Math.cos(((d - inner) / (outer - inner)) * (Math.PI / 2)));
}

export function breakingHeight(hs, period) {
  if (!Number.isFinite(hs) || hs <= 0) return 0;
  const T = Number.isFinite(period) && period > 0 ? period : 6;
  return 0.39 * Math.pow(9.81, 0.2) * Math.pow(T * hs * hs, 0.4);
}

function ok(v) {
  return v != null && Number.isFinite(v);
}

export function surfHeight(h, spot, calib = 1) {
  const parts = [];
  if (ok(h.swellH) && h.swellH > 0) parts.push(breakingHeight(h.swellH, h.swellT) * exposure(h.swellDir, spot.facing, spot.window));
  if (ok(h.windH) && h.windH > 0) parts.push(0.6 * breakingHeight(h.windH, h.windT) * exposure(h.windDir, spot.facing, spot.window + 20));
  if (parts.length === 0 && ok(h.waveH)) parts.push(breakingHeight(h.waveH, h.waveT) * exposure(h.waveDir, spot.facing, spot.window));
  if (parts.length === 0) return null;
  const combined = Math.sqrt(parts.reduce((s, p) => s + p * p, 0));
  return combined * (spot.amp ?? 1) * calib;
}

export function windKind(dir, facing) {
  if (!ok(dir)) return "desconocido";
  const rel = angDiff(dir, (facing + 180) % 360);
  if (rel < 50) return "terral";
  if (rel < 115) return "lateral";
  return "de mar";
}

export function windQuality(speed, dir, facing) {
  if (!ok(speed)) return 0.75;
  const kind = windKind(dir, facing);
  if (speed < 5) return 1;
  if (kind === "terral") {
    if (speed <= 25) return 1;
    return clamp(1 - (speed - 25) / 40, 0.45, 1);
  }
  if (kind === "lateral") return clamp(1 - (speed - 5) / 30, 0.25, 0.95);
  return clamp(0.9 - (speed - 5) / 22, 0.08, 0.9);
}

export function tideFactor(level01, pref) {
  if (!ok(level01) || pref === "any") return 1;
  const target = pref === "low" ? 0.15 : pref === "high" ? 0.85 : 0.5;
  return clamp(1 - Math.abs(level01 - target) * 0.6, 0.6, 1);
}

export function periodQuality(T) {
  if (!ok(T)) return 0.5;
  return clamp((T - 5) / 9, 0.15, 1);
}

export function heightQuality(h, spot) {
  if (!ok(h) || h < 0.2) return 0;
  const small = clamp((h - 0.2) / 0.35, 0, 1);
  if (h < spot.minH) return 0.7 * Math.pow(h / spot.minH, 2) * small;
  if (h <= spot.maxH) return 0.7 + 0.3 * Math.min(1, (h - spot.minH) / ((spot.maxH - spot.minH) * 0.6));
  return clamp(1 - (h - spot.maxH) / (spot.maxH * 1.2), 0.25, 1);
}

export function scoreHour(h, spot, opts = {}) {
  const surfH = surfHeight(h, spot, opts.calib ?? 1);
  if (surfH == null) return { surfH: null, score: null, label: null, wind: windKind(h.windDirection, spot.facing), period: null, energyKJ: null, energyLevel: null, periodLevel: null };
  const T = ok(h.swellT) ? h.swellT : (ok(h.waveT) ? h.waveT : null);
  const hq = heightQuality(surfH, spot);
  const pq = periodQuality(T);
  const wq = windQuality(h.windSpeed, h.windDirection, spot.facing);
  const tq = tideFactor(h.tide01, spot.tide);
  let score = 10 * Math.pow(hq, 0.9) * (0.45 + 0.55 * pq) * wq * tq;
  if (surfH < 0.25) score = Math.min(score, 0.5);
  score = Math.round(clamp(score, 0, 10) * 10) / 10;
  const energyKJ = waveEnergyKJ(surfH, T);
  return { surfH, score, label: labelFor(score), wind: windKind(h.windDirection, spot.facing), period: T, energyKJ, energyLevel: energyLevelFor(energyKJ), periodLevel: ok(T) ? periodLevelFor(T) : null, factors: { hq, pq, wq, tq } };
}

export function normalizeTide(times, levels) {
  const out = new Array(levels.length).fill(null);
  const byDay = new Map();
  times.forEach((t, i) => {
    const d = t.slice(0, 10);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(i);
  });
  for (const idxs of byDay.values()) {
    const vals = idxs.map((i) => levels[i]).filter(ok);
    if (vals.length < 3) continue;
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const span = hi - lo || 1;
    for (const i of idxs) if (ok(levels[i])) out[i] = (levels[i] - lo) / span;
  }
  return out;
}

export function tideExtremes(times, levels) {
  const res = [];
  for (let i = 1; i < levels.length - 1; i++) {
    const a = levels[i - 1];
    const b = levels[i];
    const c = levels[i + 1];
    if (!ok(a) || !ok(b) || !ok(c)) continue;
    let type = null;
    if (b > a && b >= c) type = "Pleamar";
    else if (b < a && b <= c) type = "Bajamar";
    if (!type) continue;
    const denom = a - 2 * b + c;
    const off = denom !== 0 ? clamp((a - c) / (2 * denom), -0.5, 0.5) : 0;
    const base = new Date(times[i] + ":00Z").getTime() + off * 3600000;
    const iso = new Date(base).toISOString().slice(0, 16);
    const prev = res[res.length - 1];
    if (prev && prev.type === type) {
      if ((type === "Pleamar" && b > prev.level) || (type === "Bajamar" && b < prev.level)) res[res.length - 1] = { time: iso, level: b, type };
      continue;
    }
    res.push({ time: iso, level: b, type });
  }
  return res;
}

export function bestWindows(hours, threshold = 5, minLen = 2) {
  const wins = [];
  let cur = null;
  for (const h of hours) {
    const good = h.daylight && h.score != null && h.score >= threshold;
    if (good) {
      if (!cur) cur = { start: h.time, end: h.time, peak: h.score, sum: 0, n: 0 };
      cur.end = h.time;
      cur.peak = Math.max(cur.peak, h.score);
      cur.sum += h.score;
      cur.n++;
    } else if (cur) {
      if (cur.n >= minLen) wins.push(cur);
      cur = null;
    }
  }
  if (cur && cur.n >= minLen) wins.push(cur);
  return wins.map((w) => ({ start: w.start, end: w.end, peak: w.peak, avg: Math.round((w.sum / w.n) * 10) / 10, hours: w.n })).sort((a, b) => b.avg * b.hours - a.avg * a.hours);
}

export function dirName(deg) {
  if (!ok(deg)) return "—";
  const n = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
  return n[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}