import { REGIONS, SPOTS } from "./spots.js";
import { bestWindows, dirName } from "./scoring.js";
import { load, update, toggleFavorite } from "./store.js";
import { $, $$, esc, fmt, scoreBadge, windArrow, getOverview, dailySummary, dayLabel } from "./ui-util.js";

function nextWindow(entry, hours = 72) {
  const w = bestWindows(entry.hours.slice(entry.nowIdx, entry.nowIdx + hours), 4, 2);
  return w.sort((a, b) => b.avg - a.avg)[0] || null;
}

function card(entry, fav) {
  const h = entry.hours[entry.nowIdx];
  const days = dailySummary(entry.hours).slice(0, 7);
  const w = nextWindow(entry);
  return `<a class="card spot-card" href="#/spot/${entry.spot.id}">
    <div class="row">
      ${scoreBadge(h)}
      <div class="grow"><h3>${esc(entry.spot.name)}</h3><div class="muted small">${esc(entry.spot.region)} · ${esc(entry.spot.type)}</div></div>
      <button class="btn small fav" data-fav="${entry.spot.id}" aria-label="Favorito">${fav ? "★" : "☆"}</button>
    </div>
    <div class="row small">
      <span><b>${fmt(h?.surfH)} m</b> olas</span>
      <span class="muted">${fmt(h?.swellT, 0)} s ${dirName(h?.swellDir)}</span>
      <span>${windArrow(h?.windDirection, 13)} ${fmt(h?.windSpeed, 0)} km/h <span class="muted">${esc(h?.wind || "")}</span></span>
    </div>
    <div class="bar" title="Mejor puntuación diaria (7 días)">${days.map((d) => `<i style="background:${d.best.label.color}" title="${dayLabel(d.date)}: ${fmt(d.best.score)}"></i>`).join("")}</div>
    <div class="small muted">${w ? `Próxima ventana: <b style="color:#e6f1fb">${dayLabel(w.start)} ${w.start.slice(11, 16)}–${w.end.slice(11, 16)}</b> (${w.avg}/10)` : "Sin ventanas buenas en 72 h"}</div>
  </a>`;
}

export async function renderHome(view) {
  const st = load();
  view.innerHTML = `<h1>¿Dónde hay olas hoy?</h1>
    <div id="top-picks" class="grid cols"><div class="loading">Analizando ${SPOTS.length} spots con modelos de oleaje y viento…</div></div>
    <a class="card spot-card ai-box" href="#/almeria" style="margin-top:12px">
      <div class="row"><span class="pill" style="border-color:#22d3ee;color:#22d3ee">☀️ Especial Almería</span><b class="grow">Almerimar, El Zapillo, El Río, Costacabana, Torregarcía, Los Genoveses, El Playazo y Mojácar</b><span class="small">Poniente vs Levante →</span></div>
    </a>
    <div class="row" style="margin:18px 0 10px"><h2 class="grow" style="margin:0">Todos los spots</h2><input id="q" type="text" placeholder="Buscar spot…" style="max-width:220px" /></div>
    <div class="chips" id="regions">${["Todas", "Favoritos", ...REGIONS].map((r) => `<button class="chip${st.region === r ? " on" : ""}" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <div id="spot-list" class="grid cols" style="margin-top:12px"></div>`;
  let data;
  try {
    data = await getOverview();
  } catch (e) {
    $("#top-picks", view).innerHTML = `<div class="card warn">No se pudo descargar la previsión: ${esc(e.message)}. Revisa tu conexión y recarga.</div>`;
    return;
  }
  const picks = data
    .map((e) => ({ e, w: nextWindow(e, 48) }))
    .filter((x) => x.w)
    .sort((a, b) => b.w.avg * Math.min(b.w.hours, 6) - a.w.avg * Math.min(a.w.hours, 6))
    .slice(0, 3);
  $("#top-picks", view).innerHTML = picks.length
    ? picks
        .map(({ e, w }, i) => `<a class="card spot-card ai-box" href="#/spot/${e.spot.id}"><div class="muted small">${["🥇 Mejor apuesta", "🥈 Alternativa", "🥉 Plan C"][i]} · próximas 48 h</div><div class="row">${scoreBadge({ score: w.avg, label: e.hours.find((h) => h.time === w.start)?.label })}<div class="grow"><h3>${esc(e.spot.name)}</h3><div class="small">${dayLabel(w.start)} de ${w.start.slice(11, 16)} a ${w.end.slice(11, 16)} · pico ${w.peak}</div></div></div></a>`)
        .join("")
    : `<div class="card muted">Ningún spot supera 4/10 en horas de luz en las próximas 48 h. Mira el mapa o la previsión a 10 días.</div>`;
  const draw = () => {
    const s = load();
    const q = ($("#q", view).value || "").toLowerCase();
    let list = data.filter((e) => (s.region === "Todas" ? true : s.region === "Favoritos" ? s.favorites.includes(e.spot.id) : e.spot.region === s.region));
    if (q) list = list.filter((e) => e.spot.name.toLowerCase().includes(q));
    list.sort((a, b) => (s.favorites.includes(b.spot.id) - s.favorites.includes(a.spot.id)) || (b.hours[b.nowIdx]?.score ?? -1) - (a.hours[a.nowIdx]?.score ?? -1));
    $("#spot-list", view).innerHTML = list.length ? list.map((e) => card(e, s.favorites.includes(e.spot.id))).join("") : `<div class="empty">No hay spots en esta selección.</div>`;
  };
  draw();
  $("#regions", view).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-r]");
    if (!b) return;
    update({ region: b.dataset.r });
    $$(".chip", view).forEach((c) => c.classList.toggle("on", c === b));
    draw();
  });
  $("#q", view).addEventListener("input", draw);
  $("#spot-list", view).addEventListener("click", (ev) => {
    const f = ev.target.closest("[data-fav]");
    if (!f) return;
    ev.preventDefault();
    f.textContent = toggleFavorite(f.dataset.fav) ? "★" : "☆";
  });
}
