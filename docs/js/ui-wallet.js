import { load } from "./store.js";
import { claimLoginAndDaily, connectEvmWallet, verifyLedger, buildNeobankExport, getUserKey } from "./crypto.js";
import { mountGoogleButton } from "./auth.js";
import { $, esc, fmt } from "./ui-util.js";

const TYPE_LABEL = {
  welcome_login: "🎁 Bienvenida",
  daily_checkin: "☀️ Uso diario",
  spot_first_confirm: "🏄 1ª confirmación",
  prediction_exact: "🎯 Predicción exacta",
  prediction_close: "🌊 Predicción cercana",
  prediction_miss: "⚠️ Desviación",
  spot_rejected: "❌ Sin confirmación"
};

export async function renderWallet(view) {
  const st = load();
  if (!getUserKey(st.user)) {
    view.innerHTML = `<h1>🪙 SurfCoin Wallet & Recompensas</h1>
      <div class="grid two">
        <section class="card ai-box">
          <h2>Inicia sesión con Google para activar tu monedero</h2>
          <p class="small">Cada cuenta de Google genera su propio monedero criptográfico (<b>RSA-PSS 4096 + SHA-256</b>, compatible con RSA-2048) y controla sus recompensas de forma individual.</p>
          <div id="w-gsi" style="margin:14px 0"></div>
          <a class="btn small" href="#/ajustes">Configurar Google OAuth en Ajustes</a>
        </section>
        <section class="card">
          <h2>Reglas de SurfCoin (SURF)</h2>
          <ul class="small">
            <li><b>1er inicio de sesión:</b> +15 SURF (Nivel 1).</li>
            <li><b>Uso diario:</b> +1 SURF cada día que uses la app.</li>
            <li><b>Confirmar spot con olas (1ª vez):</b> +50 SURF y <b>+5 niveles</b>.</li>
            <li><b>Predicciones precisas:</b> recompensas <b>exponenciales</b> por racha y nivel, y <b>+3 niveles</b>.</li>
            <li><b>Integración futura:</b> exportación firmada para <code>byox-neobank-core</code> + MetaMask.</li>
          </ul>
        </section>
      </div>`;
    mountGoogleButton($("#w-gsi", view), () => renderWallet(view));
    return;
  }

  view.innerHTML = `<h1>🪙 SurfCoin Wallet</h1><div class="loading">Verificando monedero RSA-PSS…</div>`;
  const { minted, wallet: w } = await claimLoginAndDaily(st.user);
  const mult = (1 + (w.level - 1) * 0.12).toFixed(2);
  const rows = [...w.ledger].reverse().slice(0, 30).map((b) => `<tr>
    <td>#${b.index}</td>
    <td>${esc(TYPE_LABEL[b.type] || b.type)}</td>
    <td>${esc(b.note)}</td>
    <td><b>${b.amount > 0 ? "+" : ""}${fmt(b.amount, 2)} SURF</b></td>
    <td><code>${esc(b.hash.slice(0, 14))}…</code></td>
  </tr>`).join("");

  view.innerHTML = `<h1>🪙 SurfCoin Wallet <span class="pill">Nivel ${w.level} · ×${mult}</span></h1>
    ${minted.length ? `<div class="card" style="margin-bottom:12px;border-color:var(--good)">✅ Recompensa acreditada: ${minted.map((m) => `<b>+${m.amount} SURF</b> (${esc(m.note)})`).join(" · ")}</div>` : ""}
    <div class="grid two">
      <section class="card ai-box">
        <h2>Saldo y reputación</h2>
        <div class="kv">
          <div><b>${fmt(w.balance, 2)} SURF</b><span>Saldo firmado</span></div>
          <div><b>Nivel ${w.level}</b><span>Multiplicador ×${mult}</span></div>
          <div><b>×${w.streak}</b><span>Racha de aciertos</span></div>
          <div><b>${w.confirmedSpots.length}</b><span>Spots confirmados</span></div>
        </div>
        <div class="small muted" style="margin-top:12px">Dirección SurfCoin: <code>${esc(w.address)}</code></div>
        <div class="small muted">Esquema: <b>RSA-PSS ${w.rsaBits} + SHA-256</b> (compatible RSA-2048 · endurecido post-cuántico)</div>
        <div class="row" style="margin-top:12px">
          <button class="btn primary" id="w-verify">🔐 Verificar cadena RSA</button>
          <span id="w-vmsg" class="small"></span>
        </div>
      </section>
      <section class="card">
        <h2>Monedero externo y Neobank</h2>
        <p class="small muted">Vincula tu dirección Web3 (MetaMask / EVM) y exporta tu saldo + historial firmado para integrarlo con <a href="https://github.com/Enjerr/byox-neobank-core" target="_blank" rel="noopener">byox-neobank-core</a>.</p>
        <div class="small" style="margin-bottom:10px">MetaMask / EVM: ${w.evmAddress ? `<code>${esc(w.evmAddress)}</code>` : `<span class="muted">No conectado</span>`}</div>
        <div class="row">
          <button class="btn" id="w-evm">🦊 ${w.evmAddress ? "Actualizar MetaMask" : "Conectar MetaMask"}</button>
          <button class="btn primary" id="w-export">📤 Exportar para byox-neobank-core</button>
        </div>
        <div id="w-emsg" class="small muted" style="margin-top:8px"></div>
      </section>
    </div>
    <section class="card" style="margin-top:12px">
      <h2>Ledger criptográfico (${w.ledger.length} bloques)</h2>
      <div class="tbl-wrap"><table class="cmp"><thead><tr><th>Bloque</th><th>Tipo</th><th>Detalle</th><th>Importe</th><th>Hash SHA-256</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="muted">Sin movimientos aún.</td></tr>`}</tbody></table></div>
    </section>`;

  $("#w-verify", view).onclick = async () => {
    const res = await verifyLedger(w);
    $("#w-vmsg", view).textContent = res.ok ? `✅ Cadena íntegra (${res.checked} bloques RSA verificados)` : `❌ ${res.error}`;
  };
  $("#w-evm", view).onclick = async () => {
    try {
      const addr = await connectEvmWallet(st.user);
      $("#w-emsg", view).textContent = `✅ Conectado: ${addr}`;
      renderWallet(view);
    } catch (e) {
      $("#w-emsg", view).textContent = "⚠️ " + e.message;
    }
  };
  $("#w-export", view).onclick = async () => {
    const bundle = await buildNeobankExport(st.user, w);
    const json = JSON.stringify(bundle, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = `surfcoin-${w.address.slice(0, 12)}.neobank.json`;
    a.click();
    $("#w-emsg", view).textContent = "✅ Exportado JSON firmado (protocolo byox-neobank-surf-bridge/v1).";
  };
}
