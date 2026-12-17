const KEY = "surfai:v1";

const DEFAULTS = {
  apiKey: "",
  model: "gemini-3.5-flash-lite",
  googleClientId: "",
  requireLogin: false,
  user: null,
  userLocation: null,
  neobankUrl: "",
  superAdminEmail: "ramosrozalen@gmail.com",
  mapStyle: "streets",
  wallets: {},
  favorites: ["zarautz", "somo", "razo", "palmar", "famara"],
  calib: {},
  cams: {},
  alerts: { enabled: false, threshold: 6, lastNotified: {} },
  region: "Todas",
  aiLog: {}
};

let state = null;

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function load() {
  if (state) return state;
  let saved = {};
  try {
    saved = JSON.parse(storage()?.getItem(KEY) || "{}");
  } catch {
    saved = {};
  }
  state = { ...structuredClone(DEFAULTS), ...saved, alerts: { ...DEFAULTS.alerts, ...(saved.alerts || {}) }, wallets: { ...(saved.wallets || {}) } };
  if (state.model === "gemini-2.5-flash") state.model = "gemini-3.5-flash-lite";
  return state;
}

export function save() {
  try {
    storage()?.setItem(KEY, JSON.stringify(load()));
  } catch {
  }
}

export function update(patch) {
  Object.assign(load(), patch);
  save();
  return state;
}

export function toggleFavorite(id) {
  const s = load();
  s.favorites = s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id];
  save();
  return s.favorites.includes(id);
}

export function getCalib(id) {
  return load().calib[id]?.factor ?? 1;
}

export function updateCalib(id, ratio, weight = 0.3) {
  if (!Number.isFinite(ratio) || ratio <= 0) return getCalib(id);
  const r = Math.max(0.5, Math.min(2, ratio));
  const s = load();
  const prev = s.calib[id] || { factor: 1, n: 0 };
  const factor = Math.round((prev.factor * (1 - weight) + prev.factor * r * weight) * 1000) / 1000;
  s.calib[id] = { factor: Math.max(0.5, Math.min(2, factor)), n: prev.n + 1, at: Date.now() };
  save();
  return s.calib[id].factor;
}

export function resetCalib(id) {
  delete load().calib[id];
  save();
}

export function setCam(id, url) {
  const s = load();
  if (url) s.cams[id] = url;
  else delete s.cams[id];
  save();
}

export function logAi(id, kind, data) {
  const s = load();
  s.aiLog[id] = { ...(s.aiLog[id] || {}), [kind]: { ...data, at: Date.now() } };
  save();
}

export function _reset() {
  state = null;
}