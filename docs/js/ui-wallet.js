import { load, save } from "./store.js";
import { claimLoginAndDaily, connectEvmWallet, verifyLedger, buildNeobankExport, adminAdjustWallet, getUserKey } from "./crypto.js";
import { isSuperAdmin, syncAccountWithCloud, fetchAllUsersCloud, adjustUserCloud } from "./cloud-sync.js";
import { mountGoogleButton } from "./auth.js";
import { $, esc, fmt } from "./ui-util.js";

const TYPE_LABEL = {
  welcome_login: "🎁 Bienvenida",
  daily_checkin: "☀️ Conexión diaria",
  spot_first_confirm: "🏄 1ª confirmación olas",
  spot_flat_confirm: "🪁 Spot pequeño/plato",
  prediction_exact: "🎯 Predicción exacta",
  prediction_close: "🌊 Predicción cercana",
  prediction_miss: "⚠️ Parte erróneo",
  spot_rejected: "❌ Parte erróneo",
  inactivity_decay: "⏳ Inactividad",
  admin_adjust: "🛡️ Ajuste SuperAdmin"
};

export async function renderWallet(view) {
  const st = load();
  if (!getUserKey(st.user)) {
    view.innerHTML = `<h1>🪙 SurfCoin Wallet & Recompensas</h1>
      <div class="grid two">
        <section class="card ai-box">
          <h2>Inicia sesión con Google para activar tu monedero</h2>
          <p class="small">Cada cuenta de Google genera su monedero criptográfico (<b>RSA-PSS 4096 + SHA-256</b>, compatible RSA-2048) y sincroniza saldo y nivel entre dispositivos cuando conectas <code>byox-neobank-core</code>.</p>
          <div id="w-gsi" style="margin:14px 0"></div>
          <a class="btn small" href="#/ajustes">Configurar Google OAuth y Cloud Sync</a>
        </section>
        <section class="card">
          <h2>Reglas flexibles de nivel y SurfCoin</h2>
          <ul class="small">
            <li><b>1er login:</b> +15 SURF (Nivel 1).</li>
            <li><b>Conexión diaria:</b> +1 SURF y <b>+100 XP (+1 nivel)</b> cada día.</li>
            <li><b>Confirmar spot con olas (1ª vez):</b> +50 SURF y <b>+500 XP (+5 niveles)</b>.</li>
            <li><b>Informar spot pequeño / no surfeable:</b> +15 SURF y <b>+200 XP (+2 niveles)</b>.</li>
            <li><b>Predicciones precisas:</b> recompensas exponenciales y <b>+300 XP (+3 niveles)</b>.</li>
            <li><b>Inactividad (≥3 días) o partes erróneos:</b> pérdida de XP y nivel.</li>
          </ul>
        </section>
      </div>`;
    mountGoogleButton($("#w-gsi", view), () => renderWallet(view));
    return;
  }

  view.innerHTML = `<h1>🪙 SurfCoin Wallet</h1><div class="loading">Sincronizando cuenta y verificando cadena RSA…</div>`;
  const { minted, wallet: w } = await claimLoginAndDaily(st.user);
  const cloud = await syncAccountWithCloud(st.user, w);
  const xp = w.xp ?? 0;
  const xpInLvl = xp % 100;
  const mult = (1 + (w.level - 1) * 0.12).toFixed(2);
  const rows = [...w.ledger].reverse().slice(0, 30).map((b) => `<tr>
    <td>#${b.index}</td>
    <td>${esc(TYPE_LABEL[b.type] || b.type)}</td>
    <td>${esc(b.note)}</td>
    <td><b>${b.amount > 0 ? "+" : ""}${fmt(b.amount, 2)} SURF</b></td>
    <td><code>${esc(b.hash.slice(0, 14))}…</code></td>
  </tr>`).join("");

  view.innerHTML = `<h1>🪙 SurfCoin Wallet <span class="pill">Nivel ${w.level} · ${xp} XP · ×${mult}</span></h1>
    ${w.frozen ? `<div class="card warn" style="margin-bottom:12px">⛔ Cuenta congelada por el SuperAdmin.</div>` : ""}
    ${minted.length ? `<div class="card" style="margin-bottom:12px;border-color:var(--good)">✅ Recompensa: ${minted.map((m) => `<b>${m.amount > 0 ? "+" : ""}${m.amount} SURF</b> (${esc(m.note)})`).join(" · ")}</div>` : ""}
    <div class="grid two">
      <section class="card ai-box">
        <h2>Saldo, nivel y experiencia</h2>
        <div class="kv">
          <div><b>${fmt(w.balance, 2)} SURF</b><span>Saldo común</span></div>
          <div><b>Nivel ${w.level}</b><span>${xpInLvl}/100 XP siguiente</span></div>
          <div><b>×${w.streak}</b><span>Racha aciertos</span></div>
          <div><b>${w.confirmedSpots.length}</b><span>Spots confirmados</span></div>
        </div>
        <div class="small muted" style="margin-top:10px">Dirección: <code>${esc(w.address)}</code> · ${cloud.synced ? `<span style="color:var(--good)">☁️ Sincronizado con Google Cloud</span>` : `<span>💾 Local (${esc(cloud.reason)}) — <a href="#/ajustes">Configurar Cloud Sync</a></span>`}</div>
        <div class="row" style="margin-top:12px">
          <button class="btn primary" id="w-verify">🔐 Verificar RSA</button>
          <button class="btn" id="w-sync">🔄 Sincronizar</button>
          <span id="w-vmsg" class="small"></span>
        </div>
      </section>
      <section class="card">
        <h2>Monedero Web3 y Neobank Bridge</h2>
        <p class="small muted">Vincula MetaMask o exporta/importa tu JSON firmado para <a href="https://github.com/Enjerr/byox-neobank-core" target="_blank" rel="noopener">byox-neobank-core</a>.</p>
        <div class="small" style="margin-bottom:10px">MetaMask: ${w.evmAddress ? `<code>${esc(w.evmAddress)}</code>` : `<span class="muted">No conectado</span>`}</div>
        <div class="row">
          <button class="btn" id="w-evm">🦊 ${w.evmAddress ? "Actualizar" : "Conectar MetaMask"}</button>
          <button class="btn primary" id="w-export">📤 Exportar JSON</button>
          <label class="btn small" style="margin:0;cursor:pointer">📥 Importar<input type="file" id="w-import" accept=".json" hidden /></label>
        </div>
        <div id="w-emsg" class="small muted" style="margin-top:8px"></div>
      </section>
    </div>
    ${isSuperAdmin(st.user) ? `<section class="card" style="margin-top:12px" id="admin-box"><h2>🛡️ Panel SuperAdmin (Control de usuarios)</h2><div id="admin-list" class="small muted">Cargando usuarios…</div></section>` : ""}
    <section class="card" style="margin-top:12px">
      <h2>Ledger criptográfico (${w.ledger.length} bloques)</h2>
      <div class="tbl-wrap"><table class="cmp"><thead><tr><th>Bloque</th><th>Tipo</th><th>Detalle</th><th>Importe</th><th>Hash SHA-256</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="muted">Sin movimientos aún.</td></tr>`}</tbody></table></div>
    </section>`;

  $("#w-verify", view).onclick = async () => {
    const res = await verifyLedger(w);
    $("#w-vmsg", view).textContent = res.ok ? `✅ Cadena íntegra (${res.checked} bloques RSA)` : `❌ ${res.error}`;
  };
  $("#w-sync", view).onclick = async () => {
    const r = await syncAccountWithCloud(st.user, w);
    $("#w-vmsg", view).textContent = r.synced ? "✅ Sincronizado con la nube" : "⚠️ " + r.reason;
    if (r.synced) renderWallet(view);
  };
  $("#w-evm", view).onclick = async () => {
    try {
      const addr = await connectEvmWallet(st.user);
      await syncAccountWithCloud(st.user, w);
      $("#w-emsg", view).textContent = `✅ Conectado: ${addr}`;
      renderWallet(view);
    } catch (e) {
      $("#w-emsg", view).textContent = "⚠️ " + e.message;
    }
  };
  $("#w-export", view).onclick = async () => {
    const bundle = await buildNeobankExport(st.user, w);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }));
    a.download = `surfcoin-${w.address.slice(0, 12)}.neobank.json`;
    a.click();
    $("#w-emsg", view).textContent = "✅ Exportado JSON firmado (byox-neobank-surf-bridge/v1).";
  };
  $("#w-import", view).onchange = async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.surfAddress && Array.isArray(data.ledger)) {
        w.xp = data.xp ?? w.xp;
        w.level = data.level ?? w.level;
        w.balance = data.balance ?? w.balance;
        w.streak = data.streak ?? w.streak;
        w.confirmedSpots = data.confirmedSpots || w.confirmedSpots;
        w.ledger = data.ledger;
        save();
        renderWallet(view);
      }
    } catch (e) {
      $("#w-emsg", view).textContent = "⚠️ Archivo inválido: " + e.message;
    }
  };
  if (isSuperAdmin(st.user)) loadAdminPanel(view, st.user);
}

async function loadAdminPanel(view, adminUser) {
  const box = $("#admin-list", view);
  let users = [];
  let fromCloud = false;
  try {
    const res = await fetchAllUsersCloud(adminUser);
    if (res?.users) {
      users = res.users;
      fromCloud = true;
    }
  } catch {
  }
  if (!fromCloud) {
    users = Object.entries(load().wallets || {}).map(([sub, w]) => ({ googleSub: sub, email: sub, level: w.level, xp: w.xp ?? 0, balance: w.balance, frozen: Boolean(w.frozen) }));
  }
  box.innerHTML = `<div class="small muted" style="margin-bottom:8px">Origen: ${fromCloud ? "☁️ Google Cloud (byox-neobank-core)" : "💾 Navegador local"}</div>
    <div class="tbl-wrap"><table class="cmp"><thead><tr><th>Usuario</th><th>Nivel / XP</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
      ${users.map((u) => `<tr>
        <td>${esc(u.email || u.googleSub)}</td>
        <td>Nv.${u.level} (${u.xp ?? 0} XP)</td>
        <td>${fmt(u.balance, 2)} SURF</td>
        <td>${u.frozen ? "⛔ Congelado" : "✅ Activo"}</td>
        <td>
          <button class="btn small" data-adj="${esc(u.googleSub)}" data-xp="100" data-amt="0">+1 Nv</button>
          <button class="btn small" data-adj="${esc(u.googleSub)}" data-xp="-100" data-amt="0">-1 Nv</button>
          <button class="btn small" data-adj="${esc(u.googleSub)}" data-xp="0" data-amt="-10">-10 SURF</button>
          <button class="btn small" data-freeze="${esc(u.googleSub)}" data-val="${!u.frozen}">${u.frozen ? "Activar" : "Congelar"}</button>
        </td>
      </tr>`).join("")}
    </tbody></table></div>`;
  box.querySelectorAll("[data-adj]").forEach((b) => {
    b.onclick = async () => {
      const sub = b.dataset.adj;
      const xpDelta = Number(b.dataset.xp);
      const amountDelta = Number(b.dataset.amt);
      if (fromCloud) await adjustUserCloud(adminUser, sub, { xpDelta, amountDelta, reason: "Ajuste SuperAdmin" });
      if (load().wallets?.[sub]) await adminAdjustWallet(sub, { xpDelta, amountDelta });
      renderWallet(view);
    };
  });
  box.querySelectorAll("[data-freeze]").forEach((b) => {
    b.onclick = async () => {
      const sub = b.dataset.freeze;
      const frozen = b.dataset.val === "true";
      if (fromCloud) await adjustUserCloud(adminUser, sub, { frozen, reason: frozen ? "Congelado por SuperAdmin" : "Reactivado" });
      if (load().wallets?.[sub]) await adminAdjustWallet(sub, { frozen });
      renderWallet(view);
    };
  });
}