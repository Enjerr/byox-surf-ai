import { REGIONS, SPOTS } from "./spots.js";
import { dirName } from "./scoring.js";
import { load, update, toggleFavorite } from "./store.js";
import { haversineKm, formatDistance, nextWindow, rankSpotsWithMedals, selectNearbySpots, requestUserLocation } from "./geo.js";
import { $, $$, esc, fmt, scoreBadge, windArrow, getOverview, dailySummary, dayLabel, colorLegendHtml, energyBadge } from "./ui-util.js";

function distFor(spot, loc) {
  return loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon)
    ? haversineKm(loc.lat, loc.lon, spot.lat, spot.lon)
    : null;
}

function badgesRow(medal, distanceKm) {
  if (!medal && distanceKm == null) return "";
  return `<div class="row" style="gap:6px">
    ${medal ? `<span class="medal ${medal.cls}">${medal.icon} ${medal.label}</span>` : ""}
    ${distanceKm != null ? `<span class="pill dist-pill">📍 ${formatDistance(distanceKm)}</span>` : ""}
  </div>`;
}

function card(entry, fav, { medal = null, distanceKm = null, window72 = null } = {}) {
  const h = entry.hours[entry.nowIdx];
  const days = dailySummary(entry.hours).slice(0, 7);
  const w = window72 ?? nextWindow(entry);
  return `<a class="card spot-card${medal ? " " + medal.cardCls : ""}" href="#/spot/${entry.spot.id}">
    ${badgesRow(medal, distanceKm)}
    <div class="row">
      ${scoreBadge(h)}
      <div class="grow"><h3>${esc(entry.spot.name)}</h3><div class="muted small">${esc(entry.spot.region)} · ${esc(entry.spot.type)}</div></div>
      <button class="btn small fav" data-fav="${entry.spot.id}" aria-label="Favorito">${fav ? "★" : "☆"}</button>
    </div>
    <div class="row small">
      <span><b>${fmt(h?.surfH)} m</b> olas</span>
      <span class="muted">${dirName(h?.swellDir)}</span>
      <span>${windArrow(h?.windDirection, 13)} ${fmt(h?.windSpeed, 0)} km/h <span class="muted">${esc(h?.wind || "")}</span></span>
    </div>
    ${energyBadge(h)}
    <div class="bar" title="Mejor puntuación diaria (7 días)">${days.map((d) => `<i style="background:${d.best.label.color}" title="${dayLabel(d.date)}: ${fmt(d.best.score)}"></i>`).join("")}</div>
    <div class="small muted">${w ? `Próxima ventana: <b style="color:#e6f1fb">${dayLabel(w.start)} ${w.start.slice(11, 16)}–${w.end.slice(11, 16)}</b> (${w.avg}/10)` : "Sin ventanas buenas en 72 h"}</div>
  </a>`;
}

function topSpainCard(ranked, fav, loc) {
  const { entry, window: w, medal } = ranked;
  const h = entry.hours[entry.nowIdx];
  const dist = ranked.distanceKm ?? distFor(entry.spot, loc);
  const badgeEntry = w ? { score: w.avg, label: entry.hours.find((x) => x.time === w.start)?.label } : h;
  const sub = w ? `${dayLabel(w.start)} de ${w.start.slice(11, 16)} a ${w.end.slice(11, 16)} · pico ${w.peak}` : `Ahora: ${fmt(h?.surfH)} m · ${esc(h?.wind || "sin viento")}`;
  return `<a class="card spot-card ai-box${medal ? " " + medal.cardCls : ""}" href="#/spot/${entry.spot.id}">
    ${badgesRow(medal, dist)}
    <div class="row">
      ${scoreBadge(badgeEntry)}
      <div class="grow"><h3>${esc(entry.spot.name)}</h3><div class="muted small">${esc(entry.spot.region)} · ${sub}</div></div>
      <button class="btn small fav" data-fav="${entry.spot.id}" aria-label="Favorito">${fav ? "★" : "☆"}</button>
    </div>
    ${energyBadge(h)}
  </a>`;
}

export async function renderHome(view) {
  const st = load();
  view.innerHTML = `<div id="home-root">
    <h1>¿Dónde hay olas hoy?</h1>
    <div class="sec-head"><h2>⭐ Tus spots favoritos</h2><span class="small muted">Ordenados con medallas Oro, Plata y Bronce</span></div>
    <div id="fav-list" class="grid cols"><div class="loading">Cargando tus favoritos…</div></div>

    <div class="sec-head">
      <h2>📍 Spots más cercanos a ti</h2>
      <div class="row"><span id="geo-status" class="small muted"></span><button class="btn small" id="geo-btn">📍 Activar mi ubicación</button></div>
    </div>
    <div id="near-list" class="grid cols"><div class="loading">Buscando spots cercanos…</div></div>

    <div class="sec-head"><h2>🏆 Top 3 mejores spots de España</h2><span class="small muted">Mejores condiciones · próximas 48 h</span></div>
    <div id="top-picks" class="grid cols"><div class="loading">Analizando ${SPOTS.length} spots con modelos de oleaje y viento…</div></div>

    <a class="card spot-card ai-box" href="#/almeria" style="margin-top:16px">
      <div class="row"><span class="pill" style="border-color:#22d3ee;color:#22d3ee">☀️ Especial Almería</span><b class="grow">Almerimar, El Zapillo, El Río, Costacabana, Torregarcía, Los Genoveses, El Playazo y Mojácar</b><span class="small">Poniente vs Levante →</span></div>
    </a>
    ${colorLegendHtml({ open: true })}

    <div class="row" style="margin:20px 0 10px"><h2 class="grow" style="margin:0">Todos los spots</h2><input id="q" type="text" placeholder="Buscar spot…" style="max-width:220px" /></div>
    <div class="chips" id="regions">${["Todas", "Favoritos", ...REGIONS].map((r) => `<button class="chip${st.region === r ? " on" : ""}" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <div id="spot-list" class="grid cols" style="margin-top:12px"></div>
  </div>`;

  let data;
  try {
    data = await getOverview();
  } catch (e) {
    $("#fav-list", view).innerHTML = "";
    $("#near-list", view).innerHTML = "";
    $("#top-picks", view).innerHTML = `<div class="card warn">No se pudo descargar la previsión: ${esc(e.message)}. Revisa tu conexión y recarga.</div>`;
    return;
  }

  const drawFavorites = () => {
    const s = load();
    const favEntries = data.filter((e) => s.favorites.includes(e.spot.id)).map((e) => ({ entry: e, distanceKm: distFor(e.spot, s.userLocation) }));
    const ranked = rankSpotsWithMedals(favEntries, { hoursWindow: 48 });
    $("#fav-list", view).innerHTML = ranked.length
      ? ranked.map((r) => card(r.entry, true, { medal: r.medal, distanceKm: r.distanceKm })).join("")
      : `<div class="card muted">Aún no tienes spots favoritos. Pulsa <b>☆</b> en cualquier spot para tenerlo siempre aquí arriba.</div>`;
  };

  const drawNearby = () => {
    const s = load();
    const btn = $("#geo-btn", view);
    const status = $("#geo-status", view);
    if (!s.userLocation) {
      btn.textContent = "📍 Activar mi ubicación";
      status.textContent = "Ubicación no activada";
      $("#near-list", view).innerHTML = `<div class="card muted">Activa tu geolocalización para ver los spots más cercanos con distancia exacta y medallas a los mejores.</div>`;
      return;
    }
    btn.textContent = "🔄 Actualizar ubicación";
    const nearby = selectNearbySpots(data, s.userLocation, { maxCount: 6, radiusKm: 180, hoursWindow: 48 });
    status.textContent = nearby.length ? `${nearby.length} spots cercanos` : "";
    $("#near-list", view).innerHTML = nearby.map((r) => card(r.entry, s.favorites.includes(r.entry.spot.id), { medal: r.medal, distanceKm: r.distanceKm })).join("");
  };

  const drawTopSpain = () => {
    const s = load();
    const picks = rankSpotsWithMedals(data, { hoursWindow: 48, limit: 3 });
    $("#top-picks", view).innerHTML = picks.map((r) => topSpainCard(r, s.favorites.includes(r.entry.spot.id), s.userLocation)).join("");
  };

  const drawAll = () => {
    const s = load();
    const q = ($("#q", view).value || "").toLowerCase();
    let list = data.filter((e) => (s.region === "Todas" ? true : s.region === "Favoritos" ? s.favorites.includes(e.spot.id) : e.spot.region === s.region));
    if (q) list = list.filter((e) => e.spot.name.toLowerCase().includes(q));
    const ranked = rankSpotsWithMedals(list.map((e) => ({ entry: e, distanceKm: distFor(e.spot, s.userLocation) })), { hoursWindow: 48 });
    $("#spot-list", view).innerHTML = ranked.length
      ? ranked.map((r) => card(r.entry, s.favorites.includes(r.entry.spot.id), { medal: r.medal, distanceKm: r.distanceKm })).join("")
      : `<div class="empty">No hay spots en esta selección.</div>`;
  };

  const drawSections = () => {
    drawFavorites();
    drawNearby();
    drawTopSpain();
    drawAll();
  };

  drawSections();

  const locate = async ({ silent = false } = {}) => {
    const btn = $("#geo-btn", view);
    const status = $("#geo-status", view);
    btn.disabled = true;
    if (!silent) status.textContent = "Obteniendo GPS…";
    try {
      const loc = await requestUserLocation();
      update({ userLocation: loc });
      drawSections();
    } catch (err) {
      if (!silent) status.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };

  if (!st.userLocation) locate({ silent: true });
  else if (Date.now() - (st.userLocation.at || 0) > 15 * 60000) locate({ silent: true });

  $("#geo-btn", view).addEventListener("click", () => locate({ silent: false }));
  $("#regions", view).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-r]");
    if (!b) return;
    update({ region: b.dataset.r });
    $$(".chip", view).forEach((c) => c.classList.toggle("on", c === b));
    drawAll();
  });
  $("#q", view).addEventListener("input", drawAll);
  $("#home-root", view).addEventListener("click", (ev) => {
    const f = ev.target.closest("[data-fav]");
    if (!f) return;
    ev.preventDefault();
    toggleFavorite(f.dataset.fav);
    drawSections();
  });
}