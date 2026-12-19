import { bestWindows, dirName } from "./scoring.js";
import { mean, circularMean } from "./forecast.js";
import { almeriaBriefing } from "./ai.js";
import { load, update, toggleFavorite, logAi } from "./store.js";
import { $, esc, fmt, scoreBadge, windArrow, getOverview, dailySummary, dayLabel, settings, timeAgo, energyBadge } from "./ui-util.js";

export function detectAlmeriaRegime(entries) {
  const hs = entries.map((e) => e.hours[e.nowIdx]).filter((h) => h && h.windSpeed != null && h.windDirection != null);
  const avgSpeed = mean(hs.map((h) => h.windSpeed));
  const avgDir = circularMean(hs.map((h) => h.windDirection));
  if (avgSpeed == null || avgDir == null || avgSpeed < 10) {
    return {
      regime: "Calma / Variable",
      color: "#22c55e",
      avgSpeed,
      avgDir,
      desc: "Viento flojo o en calma en el litoral almeriense: condiciones limpias; prioriza el spot con mayor periodo y puntuación."
    };
  }
  if (avgDir >= 45 && avgDir <= 155) {
    return {
      regime: "Levante (E / SE)",
      color: "#38bdf8",
      avgSpeed,
      avgDir,
      desc: "Entra Levante: activa Los Genoveses, El Playazo y Mojácar; si el mar rodea Cabo de Gata, la bahía (Zapillo, El Río, Costacabana) queda más ordenada."
    };
  }
  if (avgDir >= 215 && avgDir <= 325) {
    return {
      regime: "Poniente (O / SO)",
      color: "#eab308",
      avgSpeed,
      avgDir,
      desc: "Sopla Poniente: genera olas en Almerimar, El Zapillo, El Río, Costacabana y Torregarcía; Los Genoveses, El Playazo y Mojácar quedan con terral (refugio si hay fondo)."
    };
  }
  const north = avgDir < 45 || avgDir > 325;
  return {
    regime: north ? "Componente Norte (Terral)" : "Componente Sur",
    color: "#22d3ee",
    avgSpeed,
    avgDir,
    desc: north
      ? "Viento de tierra en la bahía de Almería: ordena las olas en Almerimar, Zapillo, El Río, Costacabana y Torregarcía."
      : "Mar y viento de componente Sur: revisa la altura en El Río, Costacabana y Los Genoveses."
  };
}

function nextWin(entry, limit = 72) {
  const w = bestWindows(entry.hours.slice(entry.nowIdx, entry.nowIdx + limit), 4, 2);
  return w.sort((a, b) => b.avg - a.avg)[0] || null;
}

function spotCard(e, fav) {
  const h = e.hours[e.nowIdx];
  const days = dailySummary(e.hours).slice(0, 7);
  const w = nextWin(e);
  return `<a class="card spot-card" href="#/spot/${e.spot.id}">
    <div class="row">
      ${scoreBadge(h)}
      <div class="grow"><h3>${esc(e.spot.name)}</h3><div class="muted small">${esc(e.spot.zone || e.spot.region)} · ${esc(e.spot.type)}</div></div>
      <button class="btn small fav" data-fav="${e.spot.id}" aria-label="Favorito">${fav ? "★" : "☆"}</button>
    </div>
    <div class="row small">
      <span><b>${fmt(h?.surfH)} m</b> olas</span>
      <span class="muted">${dirName(h?.swellDir)}</span>
      <span>${windArrow(h?.windDirection, 13)} ${fmt(h?.windSpeed, 0)} km/h <span class="muted">${esc(h?.wind || "")}</span></span>
    </div>
    ${energyBadge(h)}
    <div class="small muted">Mar ideal: <b style="color:#e6f1fb">${esc(e.spot.bestSwell || "—")}</b> · Viento: <b style="color:#e6f1fb">${esc(e.spot.bestWind || "—")}</b></div>
    <div class="bar" title="Mejor puntuación diaria (7 días)">${days.map((d) => `<i style="background:${d.best.label.color}" title="${dayLabel(d.date)}: ${fmt(d.best.score)}"></i>`).join("")}</div>
    <div class="small muted">${w ? `Ventana 72 h: <b style="color:#e6f1fb">${dayLabel(w.start)} ${w.start.slice(11, 16)}–${w.end.slice(11, 16)}</b> (${w.avg}/10)` : "Sin ventanas ≥4/10 en 72 h"}</div>
    ${e.spot.notes ? `<div class="small muted" style="font-size:12px">💡 ${esc(e.spot.notes)}</div>` : ""}
  </a>`;
}

function briefHtml(b) {
  if (!b) return `<div class="small muted">Pulsa el botón para que Gemini cruce los 8 spots con partes recientes, webcams y avisos de AEMET en Almería.</div>`;
  const src = (b.sources || []).slice(0, 8).map((s) => `<a href="${esc(s.uri)}" target="_blank" rel="noopener">🔗 ${esc(s.title)}</a>`).join("");
  return `<div class="ai-out"><b>Actualizado ${timeAgo(b.at)}:</b>\n${esc(b.summary)}</div>
    ${src ? `<div class="sources"><span class="muted">Fuentes:</span>${src}</div>` : ""}
    ${b.searchEntry ? `<iframe title="Búsquedas de Google" sandbox="allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:70px;border:0;margin-top:6px" srcdoc="${esc(b.searchEntry)}"></iframe>` : ""}`;
}

export async function renderAlmeria(view) {
  view.innerHTML = `<h1>☀️ Surf en Almería <span class="muted small">8 spots · Poniente vs Levante</span></h1>
    <div id="alm-body"><div class="loading">Cargando previsión de los 8 spots de Almería…</div></div>`;
  let all;
  try {
    all = await getOverview();
  } catch (e) {
    $("#alm-body", view).innerHTML = `<div class="card warn">No se pudo descargar la previsión de Almería: ${esc(e.message)}</div>`;
    return;
  }
  const entries = all.filter((e) => e.spot.region === "Almería");
  const st = load();
  const reg = detectAlmeriaRegime(entries);
  const bestNow = entries.slice().sort((a, b) => (b.hours[b.nowIdx]?.score ?? -1) - (a.hours[a.nowIdx]?.score ?? -1))[0];
  const bestNowH = bestNow?.hours[bestNow.nowIdx];
  const bestWin = entries.map((e) => ({ e, w: nextWin(e, 72) })).filter((x) => x.w).sort((a, b) => b.w.avg - a.w.avg)[0];
  const cachedAi = st.aiLog.almeria?.briefing && Date.now() - st.aiLog.almeria.briefing.at < 6 * 3600000 ? st.aiLog.almeria.briefing : null;
  const hasKey = Boolean(st.apiKey);

  $("#alm-body", view).innerHTML = `
    <div class="grid two">
      <section class="card">
        <div class="row"><span class="pill" style="border-color:${reg.color};color:${reg.color}">🌬️ Régimen: ${esc(reg.regime)}</span>
          ${reg.avgSpeed != null ? `<span class="small muted">${fmt(reg.avgSpeed, 0)} km/h ${dirName(reg.avgDir)}</span>` : ""}</div>
        <p class="small" style="margin:8px 0 12px">${esc(reg.desc)}</p>
        <div class="kv">
          <div><b>${esc(bestNow?.spot.name || "—")}</b><span>Mejor ahora (${fmt(bestNowH?.score)}/10 · ${fmt(bestNowH?.surfH)} m)</span></div>
          <div><b>${esc(bestWin ? bestWin.e.spot.name : "Sin pico ≥4")}</b><span>${bestWin ? `Mejor 72 h: ${dayLabel(bestWin.w.start)} ${bestWin.w.start.slice(11, 16)} (${bestWin.w.avg}/10)` : "Pocas olas próximas 72 h"}</span></div>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn small" id="watch-all">🔔 Vigilar los 8 spots de Almería</button>
          <span id="watch-msg" class="small muted"></span>
        </div>
      </section>
      <section class="card ai-box">
        <h2>🤖 Parte IA de Almería en tiempo real</h2>
        <div class="row" style="margin-bottom:8px">
          <button class="btn primary small" id="alm-ai-btn" ${hasKey ? "" : "disabled"}>Consultar parte IA de Almería</button>
          ${hasKey ? "" : `<span class="small muted">Configura tu clave en <a href="#/ajustes">Ajustes</a>.</span>`}
        </div>
        <div id="alm-ai-out">${briefHtml(cachedAi)}</div>
      </section>
    </div>

    <section class="card" style="margin-top:12px">
      <h2>Mapa de spots de Almería</h2>
      <div id="alm-map"></div>
    </section>

    <section class="card" style="margin-top:12px">
      <div class="row" style="margin-bottom:10px">
        <h2 class="grow" style="margin:0">Comparativa rápida ahora</h2>
        <div class="chips" id="alm-filter">
          <button class="chip on" data-z="all">Todos (8)</button>
          <button class="chip" data-z="Poniente / Bahía">Poniente / Bahía (5)</button>
          <button class="chip" data-z="Levante / Cabo de Gata">Levante / Cabo de Gata (3)</button>
        </div>
      </div>
      <div class="tbl-wrap"><table class="cmp">
        <thead><tr><th>Spot</th><th>Vertiente</th><th>Nota</th><th>Olas</th><th>Energía / T</th><th>Fondo</th><th>Viento</th><th>Próx. ventana 72 h</th></tr></thead>
        <tbody id="alm-rows"></tbody>
      </table></div>
    </section>

    <h2 style="margin:18px 0 10px">🌊 Vertiente Poniente y Bahía de Almería</h2>
    <div id="alm-poniente" class="grid cols"></div>

    <h2 style="margin:18px 0 10px">🌅 Vertiente Levante y Cabo de Gata – Mojácar</h2>
    <div id="alm-levante" class="grid cols"></div>
  `;

  const paintLists = (zone = "all") => {
    const f = zone === "all" ? entries : entries.filter((e) => e.spot.zone === zone);
    const sorted = f.slice().sort((a, b) => (b.hours[b.nowIdx]?.score ?? -1) - (a.hours[a.nowIdx]?.score ?? -1));
    $("#alm-rows", view).innerHTML = sorted.map((e) => {
      const h = e.hours[e.nowIdx];
      const w = nextWin(e);
      return `<tr data-id="${e.spot.id}">
        <td><a href="#/spot/${e.spot.id}"><b>${esc(e.spot.name)}</b></a></td>
        <td class="muted">${esc(e.spot.zone)}</td>
        <td><span class="pill" style="background:${h?.label?.color || "#334155"};border:0;color:#fff">${fmt(h?.score)}</span></td>
        <td><b>${fmt(h?.surfH)} m</b></td>
        <td>${energyBadge(h)}</td>
        <td class="muted">${fmt(h?.swellH)} m · ${fmt(h?.swellT, 0)} s ${dirName(h?.swellDir)}</td>
        <td>${windArrow(h?.windDirection, 13)} ${fmt(h?.windSpeed, 0)} km/h <span class="muted">${esc(h?.wind || "")}</span></td>
        <td class="muted">${w ? `${dayLabel(w.start)} ${w.start.slice(11, 16)} (${w.avg})` : "—"}</td>
      </tr>`;
    }).join("");
    const favs = load().favorites;
    $("#alm-poniente", view).innerHTML = entries.filter((e) => e.spot.zone === "Poniente / Bahía").map((e) => spotCard(e, favs.includes(e.spot.id))).join("");
    $("#alm-levante", view).innerHTML = entries.filter((e) => e.spot.zone === "Levante / Cabo de Gata").map((e) => spotCard(e, favs.includes(e.spot.id))).join("");
  };
  paintLists();

  if (globalThis.L) {
    const map = L.map($("#alm-map", view), { zoomControl: true }).setView([36.90, -2.30], 9);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, attribution: "Tiles © Esri" }).addTo(map);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16 }).addTo(map);
    for (const e of entries) {
      const h = e.hours[e.nowIdx];
      const icon = L.divIcon({ className: "", html: `<div class="mk" style="background:${h?.label?.color || "#334155"}">${h?.score == null ? "–" : Math.round(h.score)}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([e.spot.lat, e.spot.lon], { icon }).bindPopup(`<b>${esc(e.spot.name)}</b> (${esc(e.spot.zone)})<br>${fmt(h?.surfH)} m · ${fmt(h?.score)}/10<br>Viento ${fmt(h?.windSpeed, 0)} km/h (${esc(h?.wind || "")})<br><a href="#/spot/${e.spot.id}">Ver spot →</a>`).addTo(map);
    }
    setTimeout(() => map.invalidateSize(), 60);
  } else {
    $("#alm-map", view).innerHTML = `<div class="empty">Mapa disponible con conexión.</div>`;
  }

  $("#alm-filter", view).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-z]");
    if (!b) return;
    $("#alm-filter", view).querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
    paintLists(b.dataset.z);
  });
  $("#alm-rows", view).addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr[data-id]");
    if (tr && !ev.target.closest("a")) location.hash = `#/spot/${tr.dataset.id}`;
  });
  $("#alm-body", view).addEventListener("click", (ev) => {
    const f = ev.target.closest("[data-fav]");
    if (!f) return;
    ev.preventDefault();
    f.textContent = toggleFavorite(f.dataset.fav) ? "★" : "☆";
  });
  $("#watch-all", view).onclick = () => {
    const favs = new Set(load().favorites);
    entries.forEach((e) => favs.add(e.spot.id));
    update({ favorites: Array.from(favs) });
    $("#watch-msg", view).innerHTML = `Los 8 spots añadidos a favoritos ✅ · <a href="#/alertas">Configurar alertas</a>`;
    paintLists();
  };
  $("#alm-ai-btn", view).onclick = async () => {
    const btn = $("#alm-ai-btn", view);
    btn.disabled = true;
    btn.textContent = "Consultando parte…";
    try {
      const res = await almeriaBriefing(settings(), entries);
      logAi("almeria", "briefing", res);
      $("#alm-ai-out", view).innerHTML = briefHtml({ ...res, at: Date.now() });
    } catch (e) {
      $("#alm-ai-out", view).innerHTML = `<div class="warn">${esc(e.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Consultar parte IA de Almería";
    }
  };
}