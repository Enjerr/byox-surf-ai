import { analyzeCam, communityPulse, fuseVerdict, fileToBase64, urlToBase64, youtubeId } from "./ai.js";
import { load, setCam, logAi, updateCalib } from "./store.js";
import { esc, fmt, scoreBadge, settings, timeAgo } from "./ui-util.js";

const FRESH = 6 * 3600000;

function camHtml(c) {
  if (!c) return "";
  if (!c.visible) return `<div class="ai-out">🌫️ La IA no ve el mar con claridad (${esc(c.summary || "noche, niebla o encuadre")}). No se usa en el veredicto.</div>`;
  return `<div class="ai-out"><b>📷 Cámara (${timeAgo(c.at)}):</b> ${fmt(c.faceHeightM)} m · calidad ${fmt(c.quality)}/10 · ${esc(c.conditions)} · viento ${esc(c.wind)} · gente: ${esc(c.crowd)}${c.surfersVisible != null ? ` (${c.surfersVisible} surfistas)` : ""} · confianza ${Math.round(c.confidence * 100)}%\n${esc(c.summary)}</div>`;
}

function pulseHtml(p) {
  if (!p) return "";
  const src = (p.sources || []).slice(0, 8).map((s) => `<a href="${esc(s.uri)}" target="_blank" rel="noopener">🔗 ${esc(s.title)}</a>`).join("");
  return `<div class="ai-out"><b>💬 Opiniones en internet (${timeAgo(p.at)}):</b>\n${esc(p.summary)}</div>
    ${(p.warnings || []).map((w) => `<div class="warn" style="margin-top:6px">⚠️ ${esc(w)}</div>`).join("")}
    ${src ? `<div class="sources"><span class="muted">Fuentes:</span>${src}</div>` : ""}
    ${p.searchEntry ? `<iframe title="Búsquedas de Google" sandbox="allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:70px;border:0;margin-top:6px" srcdoc="${esc(p.searchEntry)}"></iframe>` : ""}`;
}

function preview(url) {
  const yt = youtubeId(url);
  if (yt) return `<iframe class="yt" src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=0&mute=1" title="Webcam" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  if (/^https?:\/\//.test(url || "")) return `<img class="cam-preview" src="${esc(url)}" alt="Webcam" referrerpolicy="no-referrer" />`;
  return "";
}

export function renderAiPanel(box, entry, onCalibrated) {
  const { spot, hours, nowIdx } = entry;
  const st = load();
  const hour = hours[nowIdx];
  const log = st.aiLog[spot.id] || {};
  const cam = log.cam && Date.now() - log.cam.at < FRESH ? log.cam : null;
  const pulse = log.pulse && Date.now() - log.pulse.at < FRESH * 2 ? log.pulse : null;
  const v = fuseVerdict(hour, cam, pulse);
  const camUrl = st.cams[spot.id] || "";
  const hasKey = Boolean(st.apiKey);
  box.innerHTML = `
    <h2>🤖 Veredicto IA en tiempo real</h2>
    <div class="fuse">${scoreBadge(v, true)}<div class="grow"><b>${esc(v.label.text)}</b> · ${fmt(v.surfH)} m estimados
      <div class="fuse-parts">${v.parts.map((p) => `<span class="pill">${esc(p.src)}: ${fmt(p.score)} ×${p.weight}</span>`).join("")}</div>
      <div class="small muted">${v.parts.length === 1 ? "Solo modelos numéricos. Analiza la cámara y las opiniones para afinar." : "Fusión de modelos + observación real."}</div></div></div>
    ${v.calibRatio && Math.abs(v.calibRatio - 1) > 0.15 ? `<div class="row small" style="margin-top:8px"><span class="grow">La cámara ve olas ×${fmt(v.calibRatio, 2)} respecto al modelo.</span><button class="btn small" id="apply-cal">Calibrar spot</button></div>` : ""}
    ${hasKey ? "" : `<div class="warn" style="margin-top:10px">Para analizar cámaras y opiniones necesitas una clave gratuita de Gemini: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">consíguela aquí</a> y pégala en <a href="#/ajustes">Ajustes</a>. Se guarda solo en tu navegador.</div>`}
    <h3 style="margin-top:14px">📷 Cámara</h3>
    <div class="row"><input id="cam-url" type="url" class="grow" placeholder="Enlace de YouTube en directo o imagen .jpg de la webcam" value="${esc(camUrl)}" style="flex:1;min-width:180px" /><button class="btn small" id="cam-save">Guardar</button></div>
    <div id="cam-prev">${preview(camUrl)}</div>
    <div class="row" style="margin-top:8px">
      <label class="btn small" style="margin:0;color:var(--text)">📁 Subir captura<input id="cam-file" type="file" accept="image/*" capture="environment" hidden /></label>
      <button class="btn primary small" id="cam-go" ${hasKey ? "" : "disabled"}>Analizar cámara con IA</button>
    </div>
    <div id="cam-out" style="margin-top:8px">${camHtml(cam)}</div>
    <h3 style="margin-top:14px">💬 Opiniones y partes en internet</h3>
    <button class="btn primary small" id="pulse-go" ${hasKey ? "" : "disabled"}>Buscar opiniones en tiempo real</button>
    <div id="pulse-out" style="margin-top:8px">${pulseHtml(pulse)}</div>`;
  let file = null;
  const q = (s) => box.querySelector(s);
  q("#cam-save").onclick = () => {
    const u = q("#cam-url").value.trim();
    setCam(spot.id, u);
    q("#cam-prev").innerHTML = preview(u);
  };
  q("#cam-file").onchange = (ev) => {
    file = ev.target.files[0] || null;
    if (file) q("#cam-prev").innerHTML = `<img class="cam-preview" alt="Captura" src="${URL.createObjectURL(file)}" />`;
  };
  q("#cam-go").onclick = async () => {
    const btn = q("#cam-go");
    btn.disabled = true;
    btn.textContent = "Analizando…";
    try {
      const u = q("#cam-url").value.trim();
      let media;
      if (file) media = await fileToBase64(file);
      else if (youtubeId(u)) media = { youtube: `https://www.youtube.com/watch?v=${youtubeId(u)}` };
      else if (u) media = await urlToBase64(u);
      else throw new Error("Pega el enlace de una webcam (YouTube o imagen) o sube una captura.");
      const res = await analyzeCam(settings(), spot, hour, media);
      logAi(spot.id, "cam", res);
      renderAiPanel(box, entry, onCalibrated);
    } catch (e) {
      q("#cam-out").innerHTML = `<div class="warn">${esc(e.message)}</div>`;
      btn.disabled = false;
      btn.textContent = "Analizar cámara con IA";
    }
  };
  q("#pulse-go").onclick = async () => {
    const btn = q("#pulse-go");
    btn.disabled = true;
    btn.textContent = "Buscando en internet…";
    try {
      const res = await communityPulse(settings(), spot, hour);
      logAi(spot.id, "pulse", res);
      renderAiPanel(box, entry, onCalibrated);
    } catch (e) {
      q("#pulse-out").innerHTML = `<div class="warn">${esc(e.message)}</div>`;
      btn.disabled = false;
      btn.textContent = "Buscar opiniones en tiempo real";
    }
  };
  const ac = q("#apply-cal");
  if (ac) ac.onclick = () => {
    updateCalib(spot.id, v.calibRatio, 0.5);
    onCalibrated?.();
  };
}
