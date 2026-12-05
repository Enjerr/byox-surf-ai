import { loadGrid, localHourString } from "./forecast.js";
import { load, update } from "./store.js";
import { $, esc, fmt, getOverview } from "./ui-util.js";

const WAVE_STOPS = [[0, "#1e3a8a"], [0.5, "#2563eb"], [1, "#06b6d4"], [1.5, "#10b981"], [2, "#84cc16"], [3, "#eab308"], [4, "#f97316"], [5, "#ef4444"], [7, "#a21caf"]];
const WIND_STOPS = [[0, "#1e3a8a"], [10, "#2563eb"], [20, "#06b6d4"], [30, "#10b981"], [40, "#eab308"], [55, "#f97316"], [70, "#ef4444"], [90, "#a21caf"]];

const BASE_LAYERS = {
  streets: ["https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", "© OpenStreetMap · © CARTO"],
  sat: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "Tiles © Esri"],
  dark: ["https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", "© OpenStreetMap · © CARTO"]
};

export function gridPoints() {
  const pts = [];
  for (let lat = 35; lat <= 44.5; lat += 1) for (let lon = -10.5; lon <= 4.5; lon += 1) pts.push([lat, lon]);
  for (let lat = 27; lat <= 30; lat += 1) for (let lon = -18.5; lon <= -12.5; lon += 1) pts.push([lat, lon]);
  return pts;
}

export function colorFor(v, stops) {
  if (v == null) return null;
  let c = stops[0][1];
  for (const [t, col] of stops) if (v >= t) c = col;
  return c;
}

function shift(t, fromOff, toOff) {
  return new Date(Date.parse(t + ":00Z") - fromOff * 1000 + toOff * 1000).toISOString().slice(0, 16);
}

export async function renderMap(view) {
  const st = load();
  const baseKey = BASE_LAYERS[st.mapStyle] ? st.mapStyle : "streets";
  view.innerHTML = `<h1>Mapa de oleaje y viento</h1>
    <div class="map-ctrl">
      <div class="chips">
        <button class="chip on" data-layer="wave">🌊 Olas</button>
        <button class="chip" data-layer="wind">💨 Viento</button>
      </div>
      <div class="chips">
        <button class="chip${baseKey === "streets" ? " on" : ""}" data-base="streets">🗺️ Calles</button>
        <button class="chip${baseKey === "sat" ? " on" : ""}" data-base="sat">🛰️ Satélite</button>
        <button class="chip${baseKey === "dark" ? " on" : ""}" data-base="dark">🌑 Oscuro</button>
      </div>
      <button class="btn small" id="play" disabled>▶</button>
      <input type="range" id="t" min="0" max="0" value="0" aria-label="Hora" disabled />
      <b id="t-label" class="small" style="min-width:160px">Cargando capa marina…</b>
    </div>
    <div class="row" style="margin-bottom:8px"><div class="legend" id="legend"></div><span class="small muted">Sin API Key · Toca un spot para ver previsión y cámaras.</span></div>
    <div id="map"></div>`;
  if (!globalThis.L) {
    $("#map", view).innerHTML = `<div class="empty">No se pudo cargar el mapa (sin conexión).</div>`;
    return;
  }
  const map = L.map($("#map", view), { zoomControl: true, worldCopyJump: false }).setView([39.5, -5.5], 6);
  let tileLayer = L.tileLayer(BASE_LAYERS[baseKey][0], { maxZoom: 18, attribution: BASE_LAYERS[baseKey][1] }).addTo(map);
  const gridLayer = L.layerGroup().addTo(map);
  const spotLayer = L.layerGroup().addTo(map);
  let layer = "wave";
  let grid = null;
  let overview = [];
  let timer = null;
  const slider = $("#t", view);
  const legend = () => {
    const stops = layer === "wave" ? WAVE_STOPS : WIND_STOPS;
    $("#legend", view).innerHTML = stops.map(([t, c]) => `<span><i style="background:${c}"></i><br>${t}</span>`).join("") + `<span>&nbsp;${layer === "wave" ? "m" : "km/h"}</span>`;
  };
  const paintSpots = (t, gridOff) => {
    spotLayer.clearLayers();
    for (const e of overview) {
      const h = t ? (e.hours.find((x) => x.time === shift(t, gridOff, e.offset)) || e.hours[e.nowIdx]) : e.hours[e.nowIdx];
      const icon = L.divIcon({ className: "", html: `<div class="mk" style="background:${h?.label?.color || "#334155"}">${h?.score == null ? "–" : Math.round(h.score)}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([e.spot.lat, e.spot.lon], { icon, zIndexOffset: 1000 })
        .bindPopup(`<b>${esc(e.spot.name)}</b><br>${fmt(h?.surfH)} m · ${fmt(h?.score)}/10 ${esc(h?.label?.text || "")}<br>Viento ${fmt(h?.windSpeed, 0)} km/h (${esc(h?.wind || "")})<br><a href="#/spot/${e.spot.id}">Ver previsión →</a>`)
        .addTo(spotLayer);
    }
  };
  const paint = () => {
    if (!grid) return paintSpots(null, 0);
    const i = Number(slider.value);
    const t = grid.time[i];
    $("#t-label", view).textContent = t ? new Date(t + ":00").toLocaleString("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " (peninsular)" : "";
    gridLayer.clearLayers();
    for (const p of grid.points) {
      const v = layer === "wave" ? p.h[i] : p.ws[i];
      const d = layer === "wave" ? p.d[i] : p.wd[i];
      if (v == null) continue;
      const col = colorFor(v, layer === "wave" ? WAVE_STOPS : WIND_STOPS);
      L.rectangle([[p.lat - 0.5, p.lon - 0.5], [p.lat + 0.5, p.lon + 0.5]], { stroke: false, fillColor: col, fillOpacity: 0.44, interactive: false }).addTo(gridLayer);
      if (d != null) {
        const icon = L.divIcon({ className: "", html: `<div class="ga" style="transform:rotate(${(d + 180) % 360}deg)">⬆</div>`, iconSize: [14, 14], iconAnchor: [7, 7] });
        L.marker([p.lat, p.lon], { icon, interactive: true, keyboard: false }).bindTooltip(layer === "wave" ? `${fmt(v)} m · ${fmt(p.t[i], 0)} s` : `${fmt(v, 0)} km/h`).addTo(gridLayer);
      }
    }
    paintSpots(t, grid.offset);
  };
  legend();
  view.querySelectorAll("[data-layer]").forEach((b) => {
    b.onclick = () => {
      layer = b.dataset.layer;
      view.querySelectorAll("[data-layer]").forEach((x) => x.classList.toggle("on", x === b));
      legend();
      paint();
    };
  });
  view.querySelectorAll("[data-base]").forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.base;
      update({ mapStyle: k });
      view.querySelectorAll("[data-base]").forEach((x) => x.classList.toggle("on", x === b));
      map.removeLayer(tileLayer);
      tileLayer = L.tileLayer(BASE_LAYERS[k][0], { maxZoom: 18, attribution: BASE_LAYERS[k][1] }).addTo(map);
    };
  });
  slider.oninput = paint;
  $("#play", view).onclick = () => {
    if (!grid) return;
    if (timer) {
      clearInterval(timer);
      timer = null;
      $("#play", view).textContent = "▶";
      return;
    }
    $("#play", view).textContent = "⏸";
    timer = setInterval(() => {
      if (!document.body.contains(slider)) return clearInterval(timer);
      slider.value = (Number(slider.value) + 1) % (Number(slider.max) + 1);
      paint();
    }, 450);
  };
  setTimeout(() => map.invalidateSize(), 60);
  getOverview().then((ov) => {
    overview = ov || [];
    paintSpots(grid?.time?.[Number(slider.value)] || null, grid?.offset || 0);
  }).catch(() => {});
  loadGrid(gridPoints()).then((g) => {
    grid = g;
    slider.max = String(grid.time.length - 1);
    const now = localHourString(grid.offset);
    slider.value = String(Math.max(0, grid.time.findIndex((x) => x >= now)));
    slider.disabled = false;
    $("#play", view).disabled = false;
    paint();
  }).catch((e) => {
    $("#t-label", view).textContent = "Spots activos (capa marina no disponible: " + e.message + ")";
  });
}
