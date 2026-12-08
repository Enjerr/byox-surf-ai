import { load, save } from "./store.js";

const enc = new TextEncoder();
const round2 = (n) => Math.round(n * 100) / 100;
export const levelFromXp = (xp) => Math.max(1, 1 + Math.floor(Math.max(0, xp) / 100));

function b64u(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function sha256Hex(text) {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function getUserKey(user) {
  return user?.sub || user?.email || null;
}

export function getWallet(user) {
  const key = getUserKey(user);
  if (!key) return null;
  const w = load().wallets?.[key] || null;
  if (w && w.xp == null) w.xp = Math.max(0, ((w.level || 1) - 1) * 100);
  return w;
}

export async function ensureWallet(user, rsaBits = 4096) {
  const key = getUserKey(user);
  if (!key) throw new Error("Inicia sesión con Google para crear tu monedero.");
  const st = load();
  st.wallets = st.wallets || {};
  if (st.wallets[key]?.privateKeyJwk && st.wallets[key]?.publicKeyJwk) {
    const w = st.wallets[key];
    if (w.xp == null) w.xp = Math.max(0, ((w.level || 1) - 1) * 100);
    return w;
  }
  const bits = rsaBits === 2048 ? 2048 : 4096;
  const kp = await globalThis.crypto.subtle.generateKey(
    { name: "RSA-PSS", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", kp.publicKey);
  const privateKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", kp.privateKey);
  const fp = await sha256Hex(JSON.stringify({ n: publicKeyJwk.n, e: publicKeyJwk.e }));
  const wallet = {
    address: "surf1" + fp.slice(0, 38),
    rsaBits: bits,
    publicKeyJwk,
    privateKeyJwk,
    xp: 0,
    level: 1,
    balance: 0,
    streak: 0,
    welcomeClaimed: false,
    lastDaily: null,
    confirmedSpots: [],
    evmAddress: "",
    frozen: false,
    ledger: []
  };
  st.wallets[key] = wallet;
  save();
  return wallet;
}

function addXp(wallet, delta) {
  wallet.xp = Math.max(0, (wallet.xp ?? 0) + delta);
  wallet.level = levelFromXp(wallet.xp);
}

async function appendBlock(wallet, userKey, { type, spotId = null, amount = 0, xpDelta = 0, note = "" }) {
  const prevHash = wallet.ledger.length ? wallet.ledger[wallet.ledger.length - 1].hash : "0".repeat(64);
  const payload = {
    index: wallet.ledger.length,
    timestamp: new Date().toISOString(),
    userKey,
    address: wallet.address,
    type,
    spotId,
    amount: round2(amount),
    xpDelta,
    xpAfter: wallet.xp,
    levelAfter: wallet.level,
    streakAfter: wallet.streak,
    note,
    prevHash,
    alg: `RSA-PSS-${wallet.rsaBits}-SHA256`
  };
  const hash = await sha256Hex(JSON.stringify(payload));
  const priv = await globalThis.crypto.subtle.importKey("jwk", wallet.privateKeyJwk, { name: "RSA-PSS", hash: "SHA-256" }, false, ["sign"]);
  const sigBuf = await globalThis.crypto.subtle.sign({ name: "RSA-PSS", saltLength: 32 }, priv, enc.encode(hash));
  const block = { ...payload, hash, sig: b64u(sigBuf) };
  wallet.balance = round2(Math.max(0, wallet.balance + payload.amount));
  wallet.ledger.push(block);
  save();
  return block;
}

export async function verifyLedger(wallet) {
  if (!wallet?.publicKeyJwk || !Array.isArray(wallet.ledger)) return { ok: false, checked: 0, error: "Monedero vacío" };
  const pub = await globalThis.crypto.subtle.importKey("jwk", wallet.publicKeyJwk, { name: "RSA-PSS", hash: "SHA-256" }, false, ["verify"]);
  let prev = "0".repeat(64);
  for (const b of wallet.ledger) {
    if (b.prevHash !== prev) return { ok: false, checked: b.index, error: `Cadena rota en bloque #${b.index}` };
    const { hash, sig, ...payload } = b;
    const expected = await sha256Hex(JSON.stringify(payload));
    if (expected !== hash) return { ok: false, checked: b.index, error: `Hash inválido en bloque #${b.index}` };
    const valid = await globalThis.crypto.subtle.verify({ name: "RSA-PSS", saltLength: 32 }, pub, unb64u(sig), enc.encode(hash));
    if (!valid) return { ok: false, checked: b.index, error: `Firma RSA inválida en bloque #${b.index}` };
    prev = hash;
  }
  return { ok: true, checked: wallet.ledger.length };
}

export async function claimLoginAndDaily(user, today = new Date().toISOString().slice(0, 10)) {
  const key = getUserKey(user);
  if (!key) return { minted: [], wallet: null };
  const w = await ensureWallet(user);
  if (w.frozen) return { minted: [], wallet: w };
  const minted = [];
  if (!w.welcomeClaimed) {
    w.welcomeClaimed = true;
    minted.push(await appendBlock(w, key, { type: "welcome_login", amount: 15, xpDelta: 0, note: "Primer inicio de sesión (+15 SURF · Nivel 1)" }));
  }
  if (w.lastDaily && w.lastDaily < today) {
    const daysGap = Math.round((Date.parse(today) - Date.parse(w.lastDaily)) / 86400000);
    if (daysGap >= 3 && w.xp > 0) {
      const loss = Math.min(w.xp, (daysGap - 2) * 50);
      addXp(w, -loss);
      w.streak = 0;
      minted.push(await appendBlock(w, key, { type: "inactivity_decay", amount: 0, xpDelta: -loss, note: `Inactividad ${daysGap} días (-${loss} XP)` }));
    }
  }
  if (w.lastDaily !== today) {
    w.lastDaily = today;
    addXp(w, 100);
    minted.push(await appendBlock(w, key, { type: "daily_checkin", amount: 1, xpDelta: 100, note: `Conexión diaria ${today} (+1 SURF, +100 XP / +1 nivel)` }));
  }
  return { minted, wallet: w };
}

export async function confirmSpotWaves(user, spot, { observedM, referenceM }) {
  const key = getUserKey(user);
  if (!key) throw new Error("Inicia sesión con Google para confirmar spots y ganar SURF.");
  if (!Number.isFinite(observedM) || observedM < 0) throw new Error("Indica una altura de ola válida.");
  const w = await ensureWallet(user);
  if (w.frozen) throw new Error("Cuenta congelada por el administrador.");
  if (w.confirmedSpots.includes(spot.id)) {
    return submitPrediction(user, spot, { reportedM: observedM, referenceM });
  }
  const ref = referenceM ?? 0;
  const bothWaves = ref >= 0.35 && observedM >= 0.35 && Math.abs(observedM - ref) <= 1.0;
  const bothFlat = ref < 0.35 && observedM < 0.35;
  if (!bothWaves && !bothFlat) {
    w.streak = 0;
    const xpLoss = Math.min(w.xp, 100);
    addXp(w, -xpLoss);
    const note = `Parte erróneo en ${spot.name}: reportado ${observedM} m vs ref ${ref.toFixed(1)} m (-${xpLoss} XP)`;
    const block = await appendBlock(w, key, { type: "spot_rejected", spotId: spot.id, amount: 0, xpDelta: -xpLoss, note });
    return { ok: false, firstTime: false, reward: 0, levelDelta: 0, block, wallet: w, message: note };
  }
  w.confirmedSpots.push(spot.id);
  if (bothFlat) {
    const reward = round2(15 * (1 + (w.level - 1) * 0.05));
    addXp(w, 200);
    const block = await appendBlock(w, key, { type: "spot_flat_confirm", spotId: spot.id, amount: reward, xpDelta: 200, note: `Confirmado spot pequeño/plato en ${spot.name} (+${reward} SURF, +200 XP / +2 niveles)` });
    return { ok: true, firstTime: true, reward, levelDelta: 2, block, wallet: w, message: `¡Spot pequeño confirmado! +${reward} SURF y +2 niveles.` };
  }
  const reward = round2(50 * (1 + (w.level - 1) * 0.05));
  addXp(w, 500);
  const block = await appendBlock(w, key, { type: "spot_first_confirm", spotId: spot.id, amount: reward, xpDelta: 500, note: `1ª confirmación con olas en ${spot.name} (+${reward} SURF, +500 XP / +5 niveles)` });
  return { ok: true, firstTime: true, reward, levelDelta: 5, block, wallet: w, message: `¡Spot confirmado! +${reward} SURF y +5 niveles.` };
}

export async function submitPrediction(user, spot, { reportedM, referenceM }) {
  const key = getUserKey(user);
  if (!key) throw new Error("Inicia sesión con Google para colaborar con predicciones.");
  if (!Number.isFinite(reportedM) || reportedM < 0) throw new Error("Altura reportada inválida.");
  const w = await ensureWallet(user);
  if (w.frozen) throw new Error("Cuenta congelada por el administrador.");
  const ref = referenceM ?? reportedM;
  const err = Math.abs(reportedM - ref);
  if (err <= 0.25) {
    const levelBefore = w.level;
    w.streak += 1;
    addXp(w, 300);
    const reward = round2(5 * (1 + (levelBefore - 1) * 0.12) * Math.pow(1.35, Math.min(w.streak, 6)));
    const block = await appendBlock(w, key, { type: "prediction_exact", spotId: spot.id, amount: reward, xpDelta: 300, note: `Predicción precisa (${reportedM} m vs ${ref.toFixed(1)} m) · racha ×${w.streak} (+300 XP)` });
    return { ok: true, accuracy: "exact", reward, levelDelta: w.level - levelBefore, block, wallet: w, message: `¡Predicción exacta! +${reward} SURF, +3 niveles (racha ×${w.streak}).` };
  }
  if (err <= 0.55) {
    const levelBefore = w.level;
    w.streak += 1;
    addXp(w, 100);
    const reward = round2(2 * (1 + (levelBefore - 1) * 0.08) * Math.pow(1.2, Math.min(w.streak, 5)));
    const block = await appendBlock(w, key, { type: "prediction_close", spotId: spot.id, amount: reward, xpDelta: 100, note: `Predicción cercana (${reportedM} m vs ${ref.toFixed(1)} m) · racha ×${w.streak} (+100 XP)` });
    return { ok: true, accuracy: "close", reward, levelDelta: w.level - levelBefore, block, wallet: w, message: `Buena estimación: +${reward} SURF y +1 nivel.` };
  }
  const prevLvl = w.level;
  w.streak = 0;
  const xpLoss = Math.min(w.xp, 100);
  addXp(w, -xpLoss);
  const block = await appendBlock(w, key, { type: "prediction_miss", spotId: spot.id, amount: 0, xpDelta: -xpLoss, note: `Parte erróneo (${reportedM} m vs ${ref.toFixed(1)} m) (-${xpLoss} XP)` });
  return { ok: false, accuracy: "miss", reward: 0, levelDelta: w.level - prevLvl, block, wallet: w, message: `La ola real ronda ${ref.toFixed(1)} m (dijiste ${reportedM} m). Pierdes ${xpLoss} XP y racha reiniciada.` };
}

export async function adminAdjustWallet(targetUserKey, { xpDelta = 0, amountDelta = 0, frozen = null, reason = "Ajuste SuperAdmin" }) {
  const st = load();
  const w = st.wallets?.[targetUserKey];
  if (!w) throw new Error("Usuario no encontrado.");
  if (xpDelta) addXp(w, Number(xpDelta));
  if (typeof frozen === "boolean") w.frozen = frozen;
  const block = await appendBlock(w, targetUserKey, { type: "admin_adjust", amount: Number(amountDelta) || 0, xpDelta: Number(xpDelta) || 0, note: reason });
  return { wallet: w, block };
}

export async function connectEvmWallet(user) {
  const eth = globalThis.ethereum;
  if (!eth?.request) throw new Error("No se detectó MetaMask ni monedero Web3 en este navegador.");
  const accounts = await eth.request({ method: "eth_requestAccounts" });
  const addr = accounts?.[0];
  if (!addr) throw new Error("No se seleccionó ninguna cuenta.");
  const w = await ensureWallet(user);
  w.evmAddress = addr;
  save();
  return addr;
}

export async function buildNeobankExport(user, wallet) {
  const payload = {
    protocol: "byox-neobank-surf-bridge/v1",
    targetRepo: "https://github.com/Enjerr/byox-neobank-core",
    exportedAt: new Date().toISOString(),
    user: { sub: user.sub, email: user.email, name: user.name },
    surfAddress: wallet.address,
    evmAddress: wallet.evmAddress || null,
    cryptoSpec: { signatureAlg: `RSA-PSS-${wallet.rsaBits}-SHA256`, hashChain: "SHA-256", pqcAdvisory: "RSA-2048 compatible; RSA-4096 recomendado para transición post-cuántica" },
    xp: wallet.xp,
    level: wallet.level,
    streak: wallet.streak,
    balance: wallet.balance,
    confirmedSpots: wallet.confirmedSpots,
    publicKeyJwk: wallet.publicKeyJwk,
    ledger: wallet.ledger
  };
  const integrityHash = await sha256Hex(JSON.stringify(payload));
  const priv = await globalThis.crypto.subtle.importKey("jwk", wallet.privateKeyJwk, { name: "RSA-PSS", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64u(await globalThis.crypto.subtle.sign({ name: "RSA-PSS", saltLength: 32 }, priv, enc.encode(integrityHash)));
  return { ...payload, integrityHash, signature: sig };
}