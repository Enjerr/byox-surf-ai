import { load, update } from "./store.js";
import { esc } from "./ui-util.js";

export function parseJwt(token) {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const p = JSON.parse(json);
    return { name: p.name || p.email || "Usuario", email: p.email || "", picture: p.picture || "", sub: p.sub || "" };
  } catch {
    return null;
  }
}

let initedFor = null;
let onChangeCb = null;

function ensureGis(clientId) {
  const gsi = globalThis.google?.accounts?.id;
  if (!gsi || !clientId) return null;
  if (initedFor !== clientId) {
    gsi.initialize({
      client_id: clientId,
      callback: (res) => {
        const user = parseJwt(res?.credential || "");
        if (!user) return;
        update({ user });
        renderAuthSlot();
        onChangeCb?.(user);
      }
    });
    initedFor = clientId;
  }
  return gsi;
}

export function mountGoogleButton(el, onChange) {
  if (onChange) onChangeCb = onChange;
  const st = load();
  if (!el) return false;
  if (!st.googleClientId) {
    el.innerHTML = `<div class="small muted">Configura tu <b>Google OAuth Client ID</b> en <a href="#/ajustes">Ajustes</a> para activar el botón oficial de Google.</div>`;
    return false;
  }
  const gsi = ensureGis(st.googleClientId);
  if (!gsi) {
    el.innerHTML = `<div class="small muted">Cargando Google Identity Services…</div>`;
    setTimeout(() => document.body.contains(el) && mountGoogleButton(el, onChange), 500);
    return false;
  }
  el.innerHTML = "";
  gsi.renderButton(el, { theme: "filled_blue", size: "large", shape: "pill", text: "signin_with", locale: "es" });
  return true;
}

export function renderAuthSlot() {
  const slot = document.getElementById("auth-slot");
  if (!slot) return;
  const st = load();
  if (st.user) {
    const first = esc((st.user.name || "Usuario").split(" ")[0]);
    slot.innerHTML = `<a class="auth-pill" href="#/ajustes" title="${esc(st.user.email || st.user.name)}">${st.user.picture ? `<img src="${esc(st.user.picture)}" alt="" referrerpolicy="no-referrer" />` : "👤"}<span>${first}</span></a>`;
  } else if (st.googleClientId) {
    slot.innerHTML = `<button class="auth-pill" id="hdr-signin" type="button">🔵 Entrar con Google</button>`;
    slot.querySelector("#hdr-signin").onclick = () => {
      const gsi = ensureGis(st.googleClientId);
      if (gsi) gsi.prompt();
      else location.hash = "#/ajustes";
    };
  } else {
    slot.innerHTML = `<a class="auth-pill" href="#/ajustes" title="Configurar acceso con Google">👤 Invitado</a>`;
  }
}

export function signOut() {
  globalThis.google?.accounts?.id?.disableAutoSelect?.();
  update({ user: null });
  renderAuthSlot();
}

export function shouldGateApp() {
  const st = load();
  return Boolean(st.requireLogin && st.googleClientId && !st.user);
}

export function renderLoginGate(view, onSuccess) {
  view.innerHTML = `<div class="card ai-box" style="max-width:440px;margin:40px auto;text-align:center">
    <img src="./icons/icon.svg" alt="SurfAI" width="60" height="60" style="border-radius:14px;margin-bottom:8px" />
    <h1 style="margin:6px 0">Inicia sesión en SurfAI</h1>
    <p class="small muted">Accede con tu cuenta de Google para consultar las previsiones, el mapa y las cámaras IA.</p>
    <div id="gate-gsi" style="display:flex;justify-content:center;margin:18px 0"></div>
    <div class="small muted"><a href="#/ajustes">Configurar Client ID en Ajustes</a></div>
  </div>`;
  mountGoogleButton(view.querySelector("#gate-gsi"), onSuccess);
}

export function initGoogleAuth({ onAuthChange } = {}) {
  onChangeCb = onAuthChange || null;
  renderAuthSlot();
  const st = load();
  if (st.googleClientId && !st.user) setTimeout(() => ensureGis(st.googleClientId), 400);
}
