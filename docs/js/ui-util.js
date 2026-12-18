import { SPOTS, spotById } from "./spots.js";
import { loadOverview, loadSpotRaw, buildHours, nowIndex } from "./forecast.js";
import { LABELS, ENERGY_LEVELS, PERIOD_LEVELS } from "./scoring.js";
import { load, getCalib } from "./store.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function fmt(v, d = 1) {
  return v == null || !Number.isFinite(v) ? "—" : Number(v).toFixed(d);
}

export function scoreBadge(h, big = false) {
  const bg = h?.label?.grad || h?.label?.color || "linear-gradient(135deg,#475569,#1e293b)";
  return `<span class="score${big ? " big" : ""}" style="background:${bg}" title="${esc(h?.label?.text || "Sin datos")}">${h?.score == null ? "—" : fmt(h.score)}</span>`;
}

export function fmtEnergy(kj) {
  if (kj == null || !Number.isFinite(kj)) return "—";
  return kj < 10 ? `${Number(kj).toFixed(1)} kJ` : `${Math.round(kj)} kJ`;
}

export function energyBadge(h) {
  if (h?.energyKJ == null) return "";
  const el = h.energyLevel;
  const pl = h.periodLevel;
  const eBg = el?.grad || el?.color || "#334155";
  const eFg = el?.textColor || "#fff";
  const pBg = pl?.grad || pl?.color || "#334155";
  const pFg = pl?.textColor || "#fff";
  return `<span class="pwr-wrap"><span class="pwr-pill" style="background:${eBg};color:${eFg}" title="Energía en rompiente: ${fmtEnergy(h.energyKJ)} (${esc(el?.text || "")})">⚡ ${fmtEnergy(h.energyKJ)}</span>${h.period != null ? `<span class="pwr-pill" style="background:${pBg};color:${pFg}" title="Periodo: ${fmt(h.period, 0)} s (${esc(pl?.text || "")})">⏱ ${fmt(h.period, 0)} s</span>` : ""}</span>`;
}

export function colorLegendHtml({ open = true } = {}) {
  return `<details class="card legend-card"${open ? " open" : ""}>
    <summary>🎨 Significado de colores, puntuaciones (0–10), energía (kJ) y medallas</summary>
    <div class="legend-grid">
      ${LABELS.map((l) => `<div class="legend-item">
        <span class="legend-swatch" style="background:${l.grad}">${esc(l.range)}</span>
        <div><b>${esc(l.text)}</b><div class="small muted">${esc(l.desc)}</div></div>
      </div>`).join("")}
    </div>
    <div class="legend-sub">⚡ Energía de la ola (kJ) y periodo (s) — claro = menos potencia → oscuro = más potencia</div>
    <div class="legend-grid">
      ${ENERGY_LEVELS.map((e) => `<div class="legend-item">
        <span class="legend-swatch" style="background:${e.grad};color:${e.textColor};text-shadow:${e.textColor === "#082f49" ? "none" : "0 1px 2px rgba(0,0,0,.45)"}">${esc(e.range)}</span>
        <div><b>${esc(e.text)}</b><div class="small muted">${esc(e.desc)}</div></div>
      </div>`).join("")}
    </div>
    <div class="small muted" style="margin-top:8px">Periodo: ${PERIOD_LEVELS.map((p) => `<span class="pwr-pill" style="background:${p.grad};color:${p.textColor}">${esc(p.range)} ${esc(p.text)}</span>`).join(" ")} · Fórmula: <code>0,49 × H² × T²</code> (altura en rompiente y periodo del swell).</div>
    <div class="small muted" style="margin-top:8px">Flechas de viento: <b style="color:#4ade80">Terral</b> (limpia la ola) · <b style="color:#fbbf24">Lateral</b> · <b style="color:#f87171">De mar</b> (revuelve). Medallas: <span class="medal medal-gold">🥇 Oro</span> <span class="medal medal-silver">🥈 Plata</span> <span class="medal medal-bronze">🥉 Bronce</span> destacan el Top 3 de cada sección.</div>
  </details>`;
}

export function windArrow(deg, size = 16) {
  if (deg == null) return "";
  return `<span class="arrow" style="transform:rotate(${(deg + 180) % 360}deg);font-size:${size}px" aria-hidden="true">⬆</span>`;
}

export function dayLabel(iso) {
  return new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
}

export function timeAgo(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "ahora mismo";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}

const memo = { overview: null, overviewAt: 0, spots: new Map() };

export async function getOverview(force = false) {
  if (!force && memo.overview && Date.now() - memo.overviewAt < 15 * 60000) return memo.overview;
  const raw = await loadOverview(SPOTS);
  memo.overview = raw.map((r) => {
    const spot = spotById(r.id);
    const hours = buildHours(spot, r.marine, null, r.weather, getCalib(spot.id));
    const off = r.marine?.utc_offset_seconds ?? 3600;
    return { spot, hours, nowIdx: nowIndex(hours, off), offset: off };
  });
  memo.overviewAt = Date.now();
  return memo.overview;
}

export async function getSpot(id, force = false) {
  const spot = spotById(id);
  if (!spot) throw new Error("Spot no encontrado");
  const cached = memo.spots.get(id);
  if (!force && cached && Date.now() - cached.loadedAt < 15 * 60000 && cached.calib === getCalib(id)) return cached;
  const raw = await loadSpotRaw(spot, { force });
  const calib = getCalib(id);
  const hours = buildHours(spot, raw.marine, raw.ens, raw.weather, calib);
  const off = raw.marine?.utc_offset_seconds ?? 3600;
  const entry = { spot, hours, raw, nowIdx: nowIndex(hours, off), offset: off, at: raw.at, stale: raw.stale, error: raw.error, calib, loadedAt: Date.now() };
  memo.spots.set(id, entry);
  return entry;
}

export function invalidate(id) {
  if (id) memo.spots.delete(id);
  memo.overview = null;
}

export function dailySummary(hours) {
  const days = new Map();
  for (const h of hours) {
    if (h.score == null) continue;
    const d = h.time.slice(0, 10);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(h);
  }
  return Array.from(days.entries()).map(([date, hs]) => {
    const day = hs.filter((h) => h.daylight);
    const pool = day.length ? day : hs;
    const best = pool.reduce((a, b) => (b.score > a.score ? b : a), pool[0]);
    const avg = pool.reduce((s, h) => s + h.score, 0) / pool.length;
    return { date, best, avg, hours: hs, minH: Math.min(...pool.map((h) => h.surfH)), maxH: Math.max(...pool.map((h) => h.surfH)) };
  });
}

export function settings() {
  const s = load();
  return { apiKey: s.apiKey, model: s.model };
}

export function setActiveNav(name) {
  $$("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === name));
}