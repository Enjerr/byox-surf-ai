import { load, save } from "./store.js";
import { getUserKey, levelFromXp } from "./crypto.js";

export function isSuperAdmin(user) {
  const st = load();
  const adm = String(st.superAdminEmail || "ramosrozalen@gmail.com").trim().toLowerCase();
  return Boolean(user?.email && user.email.trim().toLowerCase() === adm);
}

export async function syncAccountWithCloud(user, wallet) {
  const st = load();
  const base = String(st.neobankUrl || "").trim().replace(/\/+$/, "");
  const key = getUserKey(user);
  if (!base || !key || !wallet) return { synced: false, reason: "local" };
  try {
    const r = await fetch(`${base}/surfai/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        googleSub: user.sub || key,
        email: user.email || "",
        name: user.name || "",
        surfAddress: wallet.address,
        evmAddress: wallet.evmAddress || "",
        xp: wallet.xp ?? 0,
        level: wallet.level ?? 1,
        balance: wallet.balance ?? 0,
        streak: wallet.streak ?? 0,
        lastDaily: wallet.lastDaily || null,
        confirmedSpots: wallet.confirmedSpots || [],
        ledgerCount: wallet.ledger?.length || 0
      })
    });
    if (!r.ok) return { synced: false, reason: `HTTP ${r.status}` };
    const data = await r.json();
    const acc = data.account;
    if (acc) {
      wallet.xp = acc.xp ?? wallet.xp;
      wallet.level = acc.level ?? levelFromXp(wallet.xp);
      wallet.balance = acc.balance ?? (Number(acc.lockedBalance || 0) + Number(acc.redeemableBalance || 0));
      wallet.streak = acc.streak ?? wallet.streak;
      wallet.lastDaily = acc.lastDaily ?? wallet.lastDaily;
      wallet.frozen = Boolean(acc.frozen);
      if (Array.isArray(acc.confirmedSpots)) wallet.confirmedSpots = [...new Set([...wallet.confirmedSpots, ...acc.confirmedSpots])];
      save();
    }
    return { synced: true, account: acc };
  } catch (e) {
    return { synced: false, reason: e.message };
  }
}

export async function fetchAllUsersCloud(adminUser) {
  const base = String(load().neobankUrl || "").trim().replace(/\/+$/, "");
  if (!base) return null;
  const r = await fetch(`${base}/admin/users`, {
    headers: { "x-admin-email": adminUser?.email || "" }
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function adjustUserCloud(adminUser, googleSub, patch) {
  const base = String(load().neobankUrl || "").trim().replace(/\/+$/, "");
  if (!base) return null;
  const r = await fetch(`${base}/admin/users/adjust`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-email": adminUser?.email || "" },
    body: JSON.stringify({ googleSub, ...patch })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}