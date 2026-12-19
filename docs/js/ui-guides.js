import { dirName } from "./scoring.js";
import { esc, fmt, fmtEnergy, scoreBadge, energyBadge, windArrow, dayLabel } from "./ui-util.js";

export const METRIC_TABS = [
  { id: "all", label: "📊 Todo" },
  { id: "energy", label: "⚡ Energía" },
  { id: "waves", label: "🌊 Olas y fondo" },
  { id: "period", label: "⏱ Periodo" },
  { id: "wind", label: "💨 Viento" },
  { id: "tide", label: "🌙 Marea" }
];

const GUIDE_ITEMS = [
  { ico: "🕯️", title: "Velas y mechas", desc: "Altura = ola en rompiente; color = nota 0–10. La línea blanca vertical (mecha) es el rango entre modelos: más corta = mayor acuerdo." },
  { ico: "🌑", title: "Zonas oscuras y «ahora»", desc: "Las franjas oscuras marcan horas de noche sin luz. La línea cian punteada señala la hora actual." },
  { ico: "🌊", title: "Ola en rompiente", desc: "Altura real estimada al romper en esa playa (Komar-Gaughan), corregida según su orientación al swell." },
  { ico: "🌐", title: "Mar de fondo (Swell)", desc: "Olas ordenadas que viajan desde borrascas lejanas. Traen altura, periodo y dirección principal." },
  { ico: "〰️", title: "Mar de viento", desc: "Oleaje local levantado por el viento cercano: suele ser más corto, desordenado y con menos pared." },
  { ico: "⚡", title: "Energía (kJ)", desc: "Fuerza real del tren de olas (0,49 × H² × T²). Escala metálica: cian claro = suave → violeta oscuro = extrema." },
  { ico: "⏱", title: "Periodo (s)", desc: "Segundos entre cresta y cresta. < 7 s picado, 8–10 s medio, ≥ 11 s largo, limpio y con más pegada." },
  { ico: "💨", title: "Viento (flechas)", desc: "Apunta hacia donde sopla. Verde = Terral (limpia), Ámbar = Lateral, Rojo = De mar (revuelve la ola)." },
  { ico: "🌙", title: "Marea (curva azul)", desc: "Sube a pleamar y baja a bajamar. Muy decisiva en Atlántico/Cantábrico; muy leve en el Mediterráneo." },
  { ico: "🎯", title: "Confianza (%)", desc: "Grado de coincidencia entre Météo-France, ECMWF, NOAA e ICON para esa hora concreta." }
];

function windColor(kind) {
  return kind === "terral" ? "#4ade80" : kind === "lateral" ? "#fbbf24" : "#f87171";
}

function tideTrend(hours, i) {
  const prev = hours[i - 1]?.tide;
  const cur = hours[i]?.tide;
  const next = hours[i + 1]?.tide;
  if (cur == null) return "—";
  if (next != null && next > cur + 0.01) return "↗ Subiendo";
  if (next != null && next < cur - 0.01) return "↘ Bajando";
  if (prev != null && cur > prev + 0.01) return "↗ Subiendo";
  if (prev != null && cur < prev - 0.01) return "↘ Bajando";
  return "→ Giro";
}

function slotIndices(hours, idx) {
  const day = hours[idx].time.slice(0, 10);
  const out = [];
  for (let i = 0; i < hours.length; i++) {
    if (!hours[i].time.startsWith(day)) continue;
    const hr = Number(hours[i].time.slice(11, 13));
    if (hr % 3 === 0 || i === idx) out.push(i);
  }
  return out;
}

function energyPill(h) {
  if (h?.energyKJ == null) return "—";
  const el = h.energyLevel;
  return `<span class="pwr-pill" style="background:${el?.grad || "#334155"};color:${el?.textColor || "#fff"}">⚡ ${fmtEnergy(h.energyKJ)}</span>`;
}

function periodPill(h) {
  if (h?.period == null) return "—";
  const pl = h.periodLevel;
  return `<span class="pwr-pill" style="background:${pl?.grad || "#334155"};color:${pl?.textColor || "#fff"}">⏱ ${fmt(h.period, 0)} s</span>`;
}

function rowFor(hours, i, idx, tab) {
  const h = hours[i];
  const sel = i === idx ? ` class="sel"` : "";
  const time = `<b>${h.time.slice(11, 16)}</b>`;
  const note = `<span class="pill" style="background:${h.label?.color || "#334155"};border:0;color:#fff">${fmt(h.score)}</span>`;
  if (tab === "energy") {
    return `<tr data-hidx="${i}"${sel}><td>${time}</td><td>${energyPill(h)}</td><td class="muted">${esc(h.energyLevel?.text || "—")}</td><td>${periodPill(h)}</td><td>${fmt(h.surfH)} m</td><td>${note}</td></tr>`;
  }
  if (tab === "waves") {
    const rng = h.surfMin != null ? `${fmt(h.surfMin)}–${fmt(h.surfMax)} m` : "—";
    return `<tr data-hidx="${i}"${sel}><td>${time}</td><td><b>${fmt(h.surfH)} m</b></td><td class="muted">${rng}</td><td>${fmt(h.swellH)} m · ${dirName(h.swellDir)}</td><td>${fmt(h.windH)} m</td><td>${note}</td></tr>`;
  }
  if (tab === "period") {
    return `<tr data-hidx="${i}"${sel}><td>${time}</td><td>${periodPill(h)}</td><td class="muted">${esc(h.periodLevel?.text || "—")}</td><td>${energyPill(h)}</td><td>${fmt(h.swellT, 0)} s · ${dirName(h.swellDir)}</td><td>${note}</td></tr>`;
  }
  if (tab === "wind") {
    return `<tr data-hidx="${i}"${sel}><td>${time}</td><td>${windArrow(h.windDirection, 13)} <b>${fmt(h.windSpeed, 0)} km/h</b></td><td class="muted">${fmt(h.gust, 0)} km/h</td><td>${dirName(h.windDirection)}</td><td style="color:${windColor(h.wind)};font-weight:700">${esc(h.wind || "—")}</td><td>${note}</td></tr>`;
  }
  if (tab === "tide") {
    return `<tr data-hidx="${i}"${sel}><td>${time}</td><td><b>${fmt(h.tide, 2)} m</b></td><td class="muted">${tideTrend(hours, i)}</td><td>${fmt(h.surfH)} m</td><td>${note}</td></tr>`;
  }
  return `<tr data-hidx="${i}"${sel}><td>${time}</td><td>${note}</td><td><b>${fmt(h.surfH)} m</b></td><td>${energyPill(h)}</td><td>${periodPill(h)}</td><td class="muted">${fmt(h.swellH)} m ${dirName(h.swellDir)}</td><td>${windArrow(h.windDirection, 12)} ${fmt(h.windSpeed, 0)} <span style="color:${windColor(h.wind)}">${esc(h.wind || "")}</span></td><td class="muted">${fmt(h.tide, 2)} m</td></tr>`;
}

function headerFor(tab) {
  if (tab === "energy") return "<th>Hora</th><th>Energía</th><th>Potencia</th><th>Periodo</th><th>Ola</th><th>Nota</th>";
  if (tab === "waves") return "<th>Hora</th><th>Rompiente</th><th>Rango modelos</th><th>Mar de fondo</th><th>Mar de viento</th><th>Nota</th>";
  if (tab === "period") return "<th>Hora</th><th>Periodo</th><th>Categoría</th><th>Energía</th><th>Fondo</th><th>Nota</th>";
  if (tab === "wind") return "<th>Hora</th><th>Viento</th><th>Rachas</th><th>Dirección</th><th>Tipo</th><th>Nota</th>";
  if (tab === "tide") return "<th>Hora</th><th>Nivel</th><th>Tendencia</th><th>Ola</th><th>Nota</th>";
  return "<th>Hora</th><th>Nota</th><th>Ola</th><th>Energía</th><th>Periodo</th><th>Fondo</th><th>Viento</th><th>Marea</th>";
}

function kpiStrip(hours, idx, tab) {
  const h = hours[idx];
  const eBg = h.energyLevel?.grad || "var(--bg2)";
  const eFg = h.energyLevel?.textColor || "var(--text)";
  if (tab === "energy") {
    return `<div class="kv" style="margin:10px 0">
      <div class="kv-energy" style="background:${eBg};color:${eFg}"><b>⚡ ${fmtEnergy(h.energyKJ)}</b><span>${esc(h.energyLevel?.text || "—")} · ${esc(h.energyLevel?.desc || "")}</span></div>
      <div><b>⏱ ${fmt(h.period, 0)} s</b><span>Periodo ${esc(h.periodLevel?.text || "—")}</span></div>
      <div><b>${fmt(h.surfH)} m</b><span>Ola en rompiente</span></div>
    </div>`;
  }
  if (tab === "waves") {
    return `<div class="kv" style="margin:10px 0">
      <div><b>${fmt(h.surfH)} m</b><span>Rompiente${h.surfMin != null ? ` (${fmt(h.surfMin)}–${fmt(h.surfMax)})` : ""}</span></div>
      <div><b>${fmt(h.swellH)} m · ${fmt(h.swellT, 0)} s</b><span>Fondo ${dirName(h.swellDir)}</span></div>
      <div><b>${fmt(h.windH)} m</b><span>Mar de viento</span></div>
    </div>`;
  }
  if (tab === "period") {
    return `<div class="kv" style="margin:10px 0">
      <div class="kv-energy" style="background:${h.periodLevel?.grad || "var(--bg2)"};color:${h.periodLevel?.textColor || "var(--text)"}"><b>⏱ ${fmt(h.period, 0)} s</b><span>Periodo ${esc(h.periodLevel?.text || "—")}</span></div>
      <div><b>${fmt(h.swellT, 0)} s</b><span>Swell ${dirName(h.swellDir)}</span></div>
      <div><b>${fmt(h.windT, 0)} s</b><span>Mar de viento</span></div>
    </div>`;
  }
  if (tab === "wind") {
    return `<div class="kv" style="margin:10px 0">
      <div><b>${windArrow(h.windDirection, 15)} ${fmt(h.windSpeed, 0)} km/h</b><span>Viento ${dirName(h.windDirection)}</span></div>
      <div><b>${fmt(h.gust, 0)} km/h</b><span>Rachas</span></div>
      <div><b style="color:${windColor(h.wind)}">${esc(h.wind || "—")}</b><span>Calidad para el spot</span></div>
    </div>`;
  }
  if (tab === "tide") {
    return `<div class="kv" style="margin:10px 0">
      <div><b>${fmt(h.tide, 2)} m</b><span>Nivel de marea</span></div>
      <div><b>${tideTrend(hours, idx)}</b><span>Tendencia horaria</span></div>
      <div><b>${fmt(h.surfH)} m</b><span>Ola en rompiente</span></div>
    </div>`;
  }
  return `<div class="kv" style="margin:10px 0">
    <div><b>${fmt(h.surfH)} m</b><span>Rompiente${h.surfMin != null ? ` (${fmt(h.surfMin)}–${fmt(h.surfMax)})` : ""}</span></div>
    <div class="kv-energy" style="background:${eBg};color:${eFg}"><b>⚡ ${fmtEnergy(h.energyKJ)}</b><span>${esc(h.energyLevel?.text || "—")}</span></div>
    <div><b>⏱ ${fmt(h.period, 0)} s</b><span>Periodo ${esc(h.periodLevel?.text || "—")}</span></div>
    <div><b>${fmt(h.swellH)} m</b><span>Fondo ${dirName(h.swellDir)}</span></div>
    <div><b>${fmt(h.windH)} m</b><span>Mar de viento</span></div>
    <div><b>${windArrow(h.windDirection, 14)} ${fmt(h.windSpeed, 0)} km/h</b><span style="color:${windColor(h.wind)}">${esc(h.wind || "—")}</span></div>
    <div><b>${fmt(h.tide, 2)} m</b><span>Marea (${tideTrend(hours, idx)})</span></div>
    <div><b>${h.conf ?? "—"}%</b><span>Confianza (${h.models ?? 0} mod.)</span></div>
  </div>`;
}

export function renderSpotBottomMenu(hours, idx, tab = "all") {
  if (!Array.isArray(hours) || !hours.length) return "";
  const safeIdx = Math.max(0, Math.min(hours.length - 1, Number(idx) || 0));
  const h = hours[safeIdx];
  const slots = slotIndices(hours, safeIdx);
  return `<div class="row" style="gap:10px;align-items:center">
      ${scoreBadge(h)}
      <div class="grow">
        <b>${esc(dayLabel(h.time))} · ${h.time.slice(11, 16)}</b>
        <div class="small muted">${esc(h.label?.text || "Sin datos")} · Confianza ${h.conf ?? "—"}% · ${h.daylight ? "Con luz" : "Noche"}</div>
      </div>
      ${energyBadge(h)}
    </div>
    ${kpiStrip(hours, safeIdx, tab)}
    <div class="tbl-wrap"><table class="cmp">
      <thead><tr>${headerFor(tab)}</tr></thead>
      <tbody>${slots.map((i) => rowFor(hours, i, safeIdx, tab)).join("")}</tbody>
    </table></div>
    <div class="small muted" style="margin-top:6px">Toca cualquier vela o fila horaria para ver su detalle.</div>`;
}

export function chartGuideHtml({ open = true } = {}) {
  return `<details class="card legend-card"${open ? " open" : ""}>
    <summary>📖 Cómo leer las velas y cada parámetro del parte</summary>
    <div class="legend-grid">
      ${GUIDE_ITEMS.map((g) => `<div class="legend-item">
        <span class="guide-ico" aria-hidden="true">${g.ico}</span>
        <div><b>${esc(g.title)}</b><div class="small muted">${esc(g.desc)}</div></div>
      </div>`).join("")}
    </div>
  </details>`;
}