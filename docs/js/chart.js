import { dirName } from "./scoring.js";

const PX = 9;
const H = 300;

export function drawChart(canvas, hours, { nowIdx = 0, selected = null } = {}) {
  const last = hours.reduce((acc, h, i) => (h.surfH != null ? i : acc), 0);
  const list = hours.slice(0, last + 1);
  const dpr = globalThis.devicePixelRatio || 1;
  const W = Math.max(list.length * PX + 50, 320);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const left = 40;
  const top = 26;
  const barBottom = 190;
  const windY = 212;
  const tideTop = 236;
  const tideBottom = 288;
  const maxH = Math.max(1.5, ...list.map((h) => h.surfMax ?? h.surfH ?? 0)) * 1.1;
  const y = (v) => barBottom - (v / maxH) * (barBottom - top);
  ctx.font = "11px system-ui, sans-serif";
  list.forEach((h, i) => {
    if (!h.daylight) {
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(left + i * PX, 0, PX, H);
    }
  });
  ctx.strokeStyle = "rgba(143,176,204,0.15)";
  ctx.fillStyle = "#8fb0cc";
  ctx.textAlign = "right";
  for (let v = 0; v <= maxH; v += maxH > 4 ? 1 : 0.5) {
    ctx.beginPath();
    ctx.moveTo(left, y(v));
    ctx.lineTo(W, y(v));
    ctx.stroke();
    ctx.fillText(v.toFixed(1) + "m", left - 4, y(v) + 4);
  }
  ctx.textAlign = "left";
  list.forEach((h, i) => {
    const x = left + i * PX;
    if (h.time.endsWith("T00:00")) {
      ctx.strokeStyle = "rgba(230,241,251,0.35)";
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
      const d = new Date(h.time + ":00");
      ctx.fillStyle = "#e6f1fb";
      ctx.fillText(d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }), x + 4, 14);
    }
    if (h.surfH == null) return;
    ctx.fillStyle = h.label?.color || "#38bdf8";
    ctx.globalAlpha = selected === i ? 1 : 0.85;
    ctx.fillRect(x + 1, y(h.surfH), PX - 2, barBottom - y(h.surfH));
    ctx.globalAlpha = 1;
    if (h.surfMin != null && h.surfMax != null) {
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.moveTo(x + PX / 2, y(h.surfMax));
      ctx.lineTo(x + PX / 2, y(h.surfMin));
      ctx.stroke();
    }
    if (i % 3 === 0 && h.windDirection != null) {
      const c = h.wind === "terral" ? "#22c55e" : h.wind === "lateral" ? "#f59e0b" : "#ef4444";
      arrow(ctx, x + PX / 2, windY, h.windDirection, c);
      if (i % 6 === 0) {
        ctx.fillStyle = "#8fb0cc";
        ctx.fillText(Math.round(h.windSpeed), x - 2, windY + 18);
      }
    }
  });
  const tides = list.map((h) => h.tide).filter((v) => v != null);
  if (tides.length > 2) {
    const lo = Math.min(...tides);
    const hi = Math.max(...tides);
    const ty = (v) => tideBottom - ((v - lo) / (hi - lo || 1)) * (tideBottom - tideTop);
    ctx.beginPath();
    let started = false;
    list.forEach((h, i) => {
      if (h.tide == null) return;
      const x = left + i * PX + PX / 2;
      if (!started) {
        ctx.moveTo(x, ty(h.tide));
        started = true;
      } else ctx.lineTo(x, ty(h.tide));
    });
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  ctx.fillStyle = "#8fb0cc";
  ctx.fillText("Viento", 2, windY + 4);
  ctx.fillText("Marea", 2, tideTop + 20);
  if (nowIdx >= 0 && nowIdx < list.length) {
    const x = left + nowIdx * PX + PX / 2;
    ctx.strokeStyle = "#22d3ee";
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, H);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#22d3ee";
    ctx.fillText("ahora", x + 3, 26);
  }
  return { left, px: PX, count: list.length };
}

function arrow(ctx, x, y, fromDeg, color) {
  const a = ((fromDeg + 180) * Math.PI) / 180;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(4, 4);
  ctx.lineTo(0, 1);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function hourAt(canvas, geom, ev) {
  const r = canvas.getBoundingClientRect();
  const x = ev.clientX - r.left;
  const i = Math.floor((x - geom.left) / geom.px);
  return i >= 0 && i < geom.count ? i : null;
}

export function hourTooltip(h) {
  if (!h) return "";
  const f = (v, d = 1) => (v == null ? "—" : Number(v).toFixed(d));
  const d = new Date(h.time + ":00");
  const when = d.toLocaleString("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const kj = h.energyKJ == null ? "—" : h.energyKJ < 10 ? `${Number(h.energyKJ).toFixed(1)} kJ` : `${Math.round(h.energyKJ)} kJ`;
  const pwr = h.energyKJ != null ? ` · <span class="pwr-pill" style="background:${h.energyLevel?.grad || "#334155"};color:${h.energyLevel?.textColor || "#fff"}">⚡ ${kj} · ${f(h.period, 0)} s</span>` : "";
  return `<b>${when}</b> · <span class="pill" style="background:${h.label?.color}">${f(h.score)} ${h.label?.text || ""}</span>${pwr} · Olas ${f(h.surfH)} m${h.surfMin != null ? ` (${f(h.surfMin)}–${f(h.surfMax)})` : ""} · Fondo ${f(h.swellH)} m ${f(h.swellT, 0)} s ${dirName(h.swellDir)} · Viento ${f(h.windSpeed, 0)} km/h ${dirName(h.windDirection)} (${h.wind}) · Confianza ${h.conf ?? "—"}%`;
}