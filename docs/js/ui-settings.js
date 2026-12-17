import { SPOTS } from "./spots.js";
import { load, update, save } from "./store.js";
import { findAlerts, alertText, ensurePermission, notify, registerBackgroundSync } from "./alerts.js";
import { mountGoogleButton, renderAuthSlot, signOut } from "./auth.js";
import { $, esc, getOverview, colorLegendHtml } from "./ui-util.js";

export async function checkAlerts({ silent = false } = {}) {
  const st = load();
  if (!st.alerts.enabled || !st.favorites.length) return [];
  const data = await getOverview();
  const entries = data.filter((e) => st.favorites.includes(e.spot.id)).map((e) => ({ spot: e.spot, hours: e.hours, startIdx: e.nowIdx }));
  const found = findAlerts(entries, st.alerts.threshold, st.alerts.lastNotified);
  if (!silent) {
    for (const a of found.filter((x) => x.isNew)) {
      await notify("🌊 ¡Hay olas! " + a.spot.name, alertText(a), a.key);
      st.alerts.lastNotified[a.key] = Date.now();
    }
    const cutoff = Date.now() - 10 * 86400000;
    for (const [k, v] of Object.entries(st.alerts.lastNotified)) if (v < cutoff) delete st.alerts.lastNotified[k];
    save();
  }
  return found;
}

export async function renderAlerts(view) {
  const st = load();
  view.innerHTML = `<h1>Alertas de olas</h1>
    <div class="grid two">
      <section class="card">
        <h2>Configuración</h2>
        <label><input type="checkbox" id="al-on" ${st.alerts.enabled ? "checked" : ""} style="width:auto" /> Activar alertas para mis spots favoritos</label>
        <label for="al-th">Avisarme cuando la puntuación media de una ventana (≥2 h de luz) supere: <b id="al-v">${st.alerts.threshold}</b>/10</label>
        <input type="range" id="al-th" min="3" max="9" step="0.5" value="${st.alerts.threshold}" style="width:100%" />
        <h3 style="margin-top:12px">Spots vigilados</h3>
        <div class="chips" style="flex-wrap:wrap">${SPOTS.map((s) => `<button class="chip${st.favorites.includes(s.id) ? " on" : ""}" data-s="${s.id}">${esc(s.name)}</button>`).join("")}</div>
        <p class="small muted">Las alertas se comprueban al abrir la app y cada 30 minutos mientras está abierta. Si la instalas en Android (Chrome), también se revisan en segundo plano cada pocas horas cuando el sistema lo permite.</p>
        <div class="row"><button class="btn" id="al-test">Probar notificación</button><span id="al-msg" class="small muted"></span></div>
      </section>
      <section class="card ai-box"><h2>Próximas 72 h</h2><div id="al-list" class="loading">Calculando…</div></section>
    </div>`;
  const refresh = async () => {
    const box = $("#al-list", view);
    if (!load().alerts.enabled) {
      box.className = "muted";
      box.textContent = "Activa las alertas para ver las ventanas de tus spots.";
      return;
    }
    try {
      const list = await checkAlerts({ silent: true });
      box.className = "";
      box.innerHTML = list.length ? list.map((a) => `<a class="card spot-card" style="margin-bottom:8px" href="#/spot/${a.spot.id}"><b>${esc(a.spot.name)}</b><span class="small">${esc(alertText(a))}</span></a>`).join("") : `<div class="muted">Ningún favorito supera ${load().alerts.threshold}/10 en las próximas 72 h.</div>`;
    } catch (e) {
      box.textContent = "Error: " + e.message;
    }
  };
  $("#al-on", view).onchange = async (ev) => {
    const s = load();
    s.alerts.enabled = ev.target.checked;
    save();
    if (ev.target.checked) {
      const p = await ensurePermission();
      $("#al-msg", view).textContent = p === "granted" ? "Notificaciones permitidas ✅" : p === "unsupported" ? "Tu navegador no soporta notificaciones; verás las alertas aquí." : "Permiso de notificaciones denegado: verás las alertas solo aquí.";
      registerBackgroundSync();
      checkAlerts();
    }
    refresh();
  };
  $("#al-th", view).oninput = (ev) => {
    $("#al-v", view).textContent = ev.target.value;
  };
  $("#al-th", view).onchange = (ev) => {
    const s = load();
    s.alerts.threshold = Number(ev.target.value);
    save();
    refresh();
  };
  view.querySelector(".chips").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-s]");
    if (!b) return;
    const s = load();
    const id = b.dataset.s;
    update({ favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id] });
    b.classList.toggle("on");
    refresh();
  });
  $("#al-test", view).onclick = async () => {
    const p = await ensurePermission();
    const ok = p === "granted" && (await notify("🌊 SurfAI", "Las notificaciones funcionan. Te avisaremos cuando haya olas.", "test"));
    $("#al-msg", view).textContent = ok ? "Enviada ✅" : "No se pudo mostrar (permiso: " + p + ")";
  };
  refresh();
}

export function renderSettings(view) {
  const st = load();
  view.innerHTML = `<h1>Ajustes</h1>
    <div class="grid two">
      <section class="card ai-box">
        <h2>🤖 Inteligencia artificial (Gemini)</h2>
        <p class="small">La IA analiza imágenes de las cámaras y busca en Google opiniones y partes recientes. Usa <b>tu propia clave</b>, que se guarda solo en este navegador y se envía únicamente a Google.</p>
        <ol class="small"><li>Entra en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio → API keys</a>.</li><li>Pulsa «Create API key» y cópiala.</li><li>Pégala aquí y guarda.</li></ol>
        <label for="key">Clave de Gemini</label><input id="key" type="password" autocomplete="off" value="${esc(st.apiKey)}" placeholder="AIza…" />
        <label for="model">Modelo</label><input id="model" type="text" value="${esc(st.model)}" />
        <div class="row" style="margin-top:10px"><button class="btn primary" id="save">Guardar</button><button class="btn" id="clear">Borrar clave</button><span id="msg" class="small muted"></span></div>
      </section>
      <section class="card">
        <h2>👤 Cuenta de Google</h2>
        ${st.user ? `<div class="row" style="margin-bottom:10px">${st.user.picture ? `<img src="${esc(st.user.picture)}" alt="" width="40" height="40" style="border-radius:50%" referrerpolicy="no-referrer" />` : ""}<div><b>${esc(st.user.name)}</b><div class="small muted">${esc(st.user.email)}</div></div><button class="btn small" id="g-out" style="margin-left:auto">Cerrar sesión</button></div>` : `<div id="g-btn" style="margin:8px 0"></div>`}
        <p class="small muted">Para activar el inicio de sesión real con Google en GitHub Pages crea un <b>OAuth 2.0 Client ID</b> (Aplicación web) en <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Google Cloud</a> con origen autorizado <code>${esc(location.origin)}</code>.</p>
        <label for="g-cid">Google OAuth Client ID</label><input id="g-cid" type="text" value="${esc(st.googleClientId)}" placeholder="1234567890-xxxx.apps.googleusercontent.com" />
        <label for="nb-url">URL Google Cloud / byox-neobank-core (sincroniza entre dispositivos)</label><input id="nb-url" type="url" value="${esc(st.neobankUrl || "")}" placeholder="https://byox-rewards-xxxx.europe-southwest1.run.app" />
        <label for="adm-email">Email SuperAdmin</label><input id="adm-email" type="text" value="${esc(st.superAdminEmail || "ramosrozalen@gmail.com")}" />
        <label><input type="checkbox" id="g-req" ${st.requireLogin ? "checked" : ""} style="width:auto" /> Exigir inicio de sesión con Google al abrir la app</label>
        <div class="row" style="margin-top:10px"><button class="btn primary" id="g-save">Guardar Google</button><span id="g-msg" class="small muted"></span></div>
      </section>
    </div>
    <section class="card" style="margin-top:12px">
      <h2>Cómo calculamos la previsión</h2>
      <ul class="small">
        <li><b>Oleaje:</b> Météo-France MFWAM, ECMWF WAM y NOAA GFS-Wave (Open-Meteo), hasta ~10 días.</li>
        <li><b>Viento:</b> media de ECMWF IFS, DWD ICON, NOAA GFS y Météo-France ARPEGE/AROME, hasta 16 días.</li>
        <li><b>Altura en rompiente:</b> fórmula de Komar-Gaughan con el periodo, corregida por la orientación de cada playa respecto al mar de fondo.</li>
        <li><b>Puntuación 0-10:</b> tamaño ideal del spot × periodo × viento (terral/lateral/de mar) × marea.</li>
        <li><b>Confianza:</b> según cuánto discrepan los modelos entre sí.</li>
        <li><b>IA:</b> cámara + opiniones se fusionan con el modelo, y la calibración aprende de cada spot.</li>
      </ul>
      <button class="btn small" id="wipe">Borrar caché de previsiones</button>
    </section>
    ${colorLegendHtml({ open: false })}
    <section class="card" style="margin-top:12px">
      <h2>© Propiedad intelectual y licencia</h2>
      <p class="small">Copyright (c) 2026 <b>Enmanuel Jesús Ramos Rozalén (Enjerr)</b>. Todos los derechos reservados sobre el código fuente, el diseño metálico, el motor de previsión física, la integración con IA y el sistema criptográfico SurfCoin / BYOX.</p>
      <div class="row small">
        <a class="btn small" href="https://github.com/Enjerr/byox-surf-ai/blob/main/LICENSE" target="_blank" rel="noopener">Ver LICENSE</a>
        <a class="btn small" href="https://github.com/Enjerr/byox-surf-ai/blob/main/NOTICE" target="_blank" rel="noopener">Ver NOTICE y atribuciones</a>
      </div>
    </section>`;
  if (!st.user) mountGoogleButton($("#g-btn", view), () => renderSettings(view));
  else $("#g-out", view).onclick = () => {
    signOut();
    renderSettings(view);
  };
  $("#g-save", view).onclick = () => {
    update({
      googleClientId: $("#g-cid", view).value.trim(),
      neobankUrl: $("#nb-url", view).value.trim(),
      superAdminEmail: $("#adm-email", view).value.trim() || "ramosrozalen@gmail.com",
      requireLogin: $("#g-req", view).checked
    });
    renderAuthSlot();
    renderSettings(view);
    $("#g-msg", view).textContent = "Guardado ✅";
  };
  $("#save", view).onclick = () => {
    update({ apiKey: $("#key", view).value.trim(), model: $("#model", view).value.trim() || "gemini-3.5-flash-lite" });
    $("#msg", view).textContent = "Guardado ✅";
  };
  $("#clear", view).onclick = () => {
    update({ apiKey: "" });
    $("#key", view).value = "";
    $("#msg", view).textContent = "Clave borrada";
  };
  $("#wipe", view).onclick = () => {
    Object.keys(localStorage).filter((k) => k.startsWith("fc:")).forEach((k) => localStorage.removeItem(k));
    $("#msg", view).textContent = "Caché borrada";
  };
}