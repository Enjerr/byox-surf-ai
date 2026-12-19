import { bestWindows, tideExtremes, dirName } from "./scoring.js";
import { camSearchLinks } from "./spots.js";
import { load, toggleFavorite, updateCalib, resetCalib, getCalib } from "./store.js";
import { drawChart, hourAt } from "./chart.js";
import { renderAiPanel } from "./ui-ai.js";
import { METRIC_TABS, renderSpotBottomMenu, chartGuideHtml } from "./ui-guides.js";
import { confirmSpotWaves, submitPrediction, getWallet, getUserKey } from "./crypto.js";
import { syncAccountWithCloud } from "./cloud-sync.js";
import { $, esc, fmt, fmtEnergy, scoreBadge, windArrow, getSpot, invalidate, dailySummary, dayLabel, timeAgo, colorLegendHtml } from "./ui-util.js";

export async function renderSpot(view, id) {
  view.innerHTML = `<div class="loading">Descargando 3 modelos de oleaje y 4 de viento…</div>`;
  let e;
  try {
    e = await getSpot(id);
  } catch (err) {
    view.innerHTML = `<div class="card warn">No se pudo cargar el spot: ${esc(err.message)}</div>`;
    return;
  }
  draw(view, e);
}

function draw(view, e) {
  const { spot, hours, nowIdx } = e;
  const h = hours[nowIdx] || hours.find((x) => x.score != null);
  const fav = load().favorites.includes(spot.id);
  const wins = bestWindows(hours.slice(nowIdx), 5, 2).slice(0, 5);
  const days = dailySummary(hours);
  const tides = tideExtremes(hours.map((x) => x.time), hours.map((x) => x.tide)).filter((t) => t.time >= hours[nowIdx].time.slice(0, 13)).slice(0, 8);
  const tideAmp = tides.length > 1 ? Math.max(...tides.map((t) => t.level)) - Math.min(...tides.map((t) => t.level)) : 0;
  const calib = getCalib(spot.id);
  view.innerHTML = `
  <div class="row"><a href="#/" class="btn small">← Spots</a><span class="grow"></span>
    <span class="muted small">${e.stale ? "⚠️ Sin conexión: datos " : "Actualizado "}${timeAgo(e.at)}</span>
    <button class="btn small" id="refresh">↻ Actualizar</button>
    <button class="btn small" id="fav">${fav ? "★ Favorito" : "☆ Favorito"}</button></div>
  <h1>${esc(spot.name)} <span class="muted small">${esc(spot.region)} · ${esc(spot.type)} · Nivel: ${esc(spot.level)} · Orientación ${dirName(spot.facing)}</span></h1>
  <div class="grid two">
    <section class="card">
      <div class="fuse">${scoreBadge(h, true)}<div class="grow"><h2 style="margin:0">${esc(h?.label?.text || "Sin datos")} ahora</h2>
        <div class="muted small">${h ? new Date(h.time + ":00").toLocaleString("es-ES", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : ""} · Confianza ${h?.conf ?? "—"}% (${h?.models ?? 0} modelos)</div></div></div>
      <div class="kv" style="margin-top:12px">
        <div><b>${fmt(h?.surfH)} m</b><span>Olas en rompiente${h?.surfMin != null ? ` (${fmt(h.surfMin)}–${fmt(h.surfMax)})` : ""}</span></div>
        <div class="kv-energy" style="background:${h?.energyLevel?.grad || "var(--bg2)"};color:${h?.energyLevel?.textColor || "var(--text)"}"><b>⚡ ${fmtEnergy(h?.energyKJ)} · ${fmt(h?.period, 0)} s</b><span>Energía ${esc(h?.energyLevel?.text || "—")} · periodo ${esc(h?.periodLevel?.text || "—")}</span></div>
        <div><b>${fmt(h?.swellH)} m · ${fmt(h?.swellT, 0)} s</b><span>Mar de fondo ${dirName(h?.swellDir)} ${fmt(h?.swellDir, 0)}°</span></div>
        <div><b>${windArrow(h?.windDirection)} ${fmt(h?.windSpeed, 0)} km/h</b><span>Viento ${dirName(h?.windDirection)} · ${esc(h?.wind)} · rachas ${fmt(h?.gust, 0)}</span></div>
        <div><b>${fmt(h?.windH)} m</b><span>Mar de viento</span></div>
        <div><b>${fmt(h?.sst)} °C</b><span>Agua</span></div>
        <div><b>${fmt(h?.temp, 0)} °C</b><span>Aire</span></div>
      </div>
      <h3 style="margin-top:14px">Mejores ventanas (horas de luz, ≥5/10)</h3>
      ${wins.length ? `<div class="tide-list">${wins.map((w) => `<div><b>${dayLabel(w.start)}</b><br>${w.start.slice(11, 16)}–${w.end.slice(11, 16)} · ${w.avg}/10 <span class="muted">(pico ${w.peak})</span></div>`).join("")}</div>` : `<div class="muted small">No hay ventanas buenas en el horizonte de previsión.</div>`}
    </section>
    <section class="card ai-box" id="ai-panel"></section>
  </div>
  <section class="card" style="margin-top:12px">
    <div class="row"><h2 class="grow" style="margin:0">Previsión hora a hora (hasta ${days.length} días)</h2><span class="small muted">Barras = altura en rompiente (color = calidad, línea = rango entre modelos) · flechas: <span style="color:#22c55e">terral</span> / <span style="color:#f59e0b">lateral</span> / <span style="color:#ef4444">de mar</span> · zona oscura = noche</span></div>
    <div class="days" id="days" style="margin:10px 0">${days.map((d) => `<div class="day" data-date="${d.date}"><div class="small">${dayLabel(d.date)}</div>${scoreBadge(d.best)}<div class="small">${fmt(d.minH)}–${fmt(d.maxH)} m</div></div>`).join("")}</div>
    <div class="chart-wrap" id="chart-wrap"><canvas id="chart"></canvas></div>
    <div class="chips" id="metric-tabs" style="margin-top:10px">${METRIC_TABS.map((t, i) => `<button class="chip${i === 0 ? " on" : ""}" data-tab="${t.id}">${t.label}</button>`).join("")}</div>
    <div id="hour-panel" style="margin-top:10px"></div>
  </section>
  ${chartGuideHtml({ open: true })}
  ${colorLegendHtml({ open: false })}
  <div class="grid two" style="margin-top:12px">
    <section class="card"><h2>Mareas</h2>
      ${tides.length ? `<div class="tide-list">${tides.map((t) => `<div><b>${t.type}</b> ${dayLabel(t.time)} ${t.time.slice(11, 16)}<br><span class="muted">${fmt(t.level, 2)} m</span></div>`).join("")}</div>` : `<div class="muted">Sin datos de marea.</div>`}
      <p class="small muted">${tideAmp < 0.5 ? "En esta zona la marea apenas influye (carrera muy pequeña). " : `Carrera aproximada ${fmt(tideAmp)} m. `}Preferencia del spot: ${{ any: "cualquier marea", low: "bajamar", mid: "media marea", high: "pleamar" }[spot.tide]}. Datos modelados: confirma en el anuario de Puertos del Estado.</p>
    </section>
    <section class="card"><h2>Calibra la predicción</h2>
      <p class="small muted">Después de surfear, dinos cómo era el tamaño real. La app ajusta este spot (y la IA de cámaras también lo hace automáticamente).</p>
      <div class="row"><button class="btn" data-cal="0.8">Era más pequeño</button><button class="btn" data-cal="1">Acertado</button><button class="btn" data-cal="1.25">Era más grande</button></div>
      <p class="small">Factor actual: <b>×${fmt(calib, 2)}</b> ${calib !== 1 ? `<button class="btn small" id="cal-reset">Restablecer</button>` : ""}</p>
      <h3>Cámaras del spot</h3>
      <div class="row">${camSearchLinks(spot).map((l) => `<a class="btn small" href="${l.url}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>
    </section>
  </div>
  <section class="card ai-box" style="margin-top:12px" id="surfcoin-box">
    <h2>🪙 Confirmar olas o plato y colaborar (+SURF)</h2>
    <p class="small muted">${getUserKey(load().user) ? (getWallet(load().user)?.confirmedSpots?.includes(spot.id) ? "Ya confirmaste este spot. Aporta una medición real para ganar recompensas exponenciales (+3 niveles si aciertas)." : "1ª confirmación con olas: <b>+50 SURF y +5 niveles</b>. Si está pequeño/plato (&lt;0.35 m): <b>+15 SURF y +2 niveles</b>.") : `Inicia sesión con Google en <a href="#/wallet">Wallet</a> para ganar SURF y subir de nivel confirmando olas o días sin baño.`}</p>
    <div class="row">
      <label class="small" for="obs-m" style="margin:0">Altura observada (m):</label>
      <input id="obs-m" type="number" step="0.1" min="0" max="15" value="${fmt(h?.surfH ?? 0.5)}" style="width:110px" />
      <button class="btn primary" id="obs-confirm">🏄 ${getWallet(load().user)?.confirmedSpots?.includes(spot.id) ? "Enviar predicción" : "Confirmar spot"}</button>
      <a class="btn small" href="#/wallet">Ver Wallet</a>
    </div>
    <div id="obs-msg" class="small" style="margin-top:8px"></div>
  </section>`;
  const canvas = $("#chart", view);
  let selectedIdx = nowIdx;
  let activeTab = "all";
  let geom = drawChart(canvas, hours, { nowIdx, selected: selectedIdx });
  const wrap = $("#chart-wrap", view);
  const hourPanel = $("#hour-panel", view);
  wrap.scrollLeft = Math.max(0, geom.left + nowIdx * geom.px - 60);
  const paintHourPanel = (redraw = false) => {
    hourPanel.innerHTML = renderSpotBottomMenu(hours, selectedIdx, activeTab);
    if (redraw) geom = drawChart(canvas, hours, { nowIdx, selected: selectedIdx });
  };
  paintHourPanel();
  const pick = (ev, redraw) => {
    const i = hourAt(canvas, geom, ev);
    if (i != null && i !== selectedIdx) {
      selectedIdx = i;
      paintHourPanel(redraw);
    }
  };
  canvas.addEventListener("mousemove", (ev) => pick(ev, false));
  canvas.addEventListener("click", (ev) => pick(ev, true));
  $("#metric-tabs", view).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-tab]");
    if (!b) return;
    activeTab = b.dataset.tab;
    $("#metric-tabs", view).querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
    paintHourPanel();
  });
  hourPanel.addEventListener("click", (ev) => {
    const tr = ev.target.closest("[data-hidx]");
    if (!tr) return;
    selectedIdx = Number(tr.dataset.hidx);
    wrap.scrollTo({ left: Math.max(0, geom.left + selectedIdx * geom.px - 60), behavior: "smooth" });
    paintHourPanel(true);
  });
  $("#days", view).addEventListener("click", (ev) => {
    const d = ev.target.closest("[data-date]");
    if (!d) return;
    const i = hours.findIndex((x) => x.time.startsWith(d.dataset.date));
    const dayHours = hours.map((x, idx) => ({ x, idx })).filter(({ x }) => x.time.startsWith(d.dataset.date));
    const best = dayHours.filter(({ x }) => x.daylight && x.score != null).sort((a, b) => b.x.score - a.x.score)[0];
    selectedIdx = best ? best.idx : Math.max(0, i);
    wrap.scrollTo({ left: Math.max(0, geom.left + i * geom.px - 10), behavior: "smooth" });
    document.querySelectorAll(".day").forEach((x) => x.classList.toggle("on", x === d));
    paintHourPanel(true);
  });
  $("#refresh", view).onclick = async () => {
    $("#refresh", view).disabled = true;
    invalidate(spot.id);
    try {
      draw(view, await getSpot(spot.id, true));
    } catch (err) {
      $("#refresh", view).disabled = false;
      alert("No se pudo actualizar: " + err.message);
    }
  };
  $("#fav", view).onclick = () => {
    $("#fav", view).textContent = toggleFavorite(spot.id) ? "★ Favorito" : "☆ Favorito";
  };
  view.querySelectorAll("[data-cal]").forEach((b) => {
    b.onclick = async () => {
      const r = Number(b.dataset.cal);
      if (r !== 1) updateCalib(spot.id, r);
      invalidate(spot.id);
      draw(view, await getSpot(spot.id));
    };
  });
  const rs = $("#cal-reset", view);
  if (rs) rs.onclick = async () => {
    resetCalib(spot.id);
    invalidate(spot.id);
    draw(view, await getSpot(spot.id));
  };
  renderAiPanel($("#ai-panel", view), e, async () => {
    invalidate(spot.id);
    draw(view, await getSpot(spot.id));
  });
  $("#obs-confirm", view).onclick = async () => {
    const msg = $("#obs-msg", view);
    const stNow = load();
    const obs = Number($("#obs-m", view).value);
    const aiCam = stNow.aiLog?.[spot.id]?.cam;
    const refM = aiCam?.visible && aiCam?.faceHeightM != null ? aiCam.faceHeightM : h?.surfH;
    try {
      const confirmed = getWallet(stNow.user)?.confirmedSpots?.includes(spot.id);
      const res = confirmed
        ? await submitPrediction(stNow.user, spot, { reportedM: obs, referenceM: refM })
        : await confirmSpotWaves(stNow.user, spot, { observedM: obs, referenceM: refM });
      if (res.wallet) await syncAccountWithCloud(stNow.user, res.wallet);
      msg.textContent = (res.ok ? "✅ " : "⚠️ ") + res.message;
    } catch (err) {
      msg.textContent = "⚠️ " + err.message;
    }
  };
  addEventListener("resize", () => {
    if (document.body.contains(canvas)) geom = drawChart(canvas, hours, { nowIdx, selected: selectedIdx });
  }, { once: true });
}