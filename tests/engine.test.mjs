import { test } from "node:test";
import assert from "node:assert/strict";
import { LABELS, ENERGY_LEVELS, PERIOD_LEVELS, waveEnergyKJ, energyLevelFor, periodLevelFor, angDiff, exposure, breakingHeight, windKind, windQuality, scoreHour, tideExtremes, normalizeTide, bestWindows, dirName } from "../docs/js/scoring.js";
import { buildHours, modelSeries, circularMean, nowIndex } from "../docs/js/forecast.js";
import { extractJson, fuseVerdict, normalizeCam, youtubeId } from "../docs/js/ai.js";
import { findAlerts } from "../docs/js/alerts.js";
import { SPOTS, spotById, almeriaSpots } from "../docs/js/spots.js";
import { detectAlmeriaRegime } from "../docs/js/ui-almeria.js";
import { _reset } from "../docs/js/store.js";
import { ensureWallet, claimLoginAndDaily, confirmSpotWaves, submitPrediction, verifyLedger, buildNeobankExport, adminAdjustWallet } from "../docs/js/crypto.js";
import { haversineKm, rankSpotsWithMedals, selectNearbySpots } from "../docs/js/geo.js";
import { METRIC_TABS, renderSpotBottomMenu, chartGuideHtml } from "../docs/js/ui-guides.js";

const spot = spotById("zarautz");

test("geometría: diferencias angulares, exposición y nombres de dirección", () => {
  assert.equal(angDiff(350, 10), 20);
  assert.equal(angDiff(90, 270), 180);
  assert.equal(exposure(0, 0, 70), 1);
  assert.ok(exposure(180, 0, 70) < 0.05);
  assert.ok(exposure(315, 0, 70) > exposure(270, 0, 70));
  assert.equal(dirName(315), "NO");
  assert.equal(dirName(225), "SO");
});

test("altura de rotura Komar-Gaughan crece con periodo y altura", () => {
  const a = breakingHeight(1, 8);
  const b = breakingHeight(1, 14);
  const c = breakingHeight(2, 8);
  assert.ok(a > 1 && a < 2);
  assert.ok(b > a && c > b * 0.9);
  assert.equal(breakingHeight(0, 10), 0);
});

test("viento terral puntúa mejor que viento de mar", () => {
  assert.equal(windKind(180, 0), "terral");
  assert.equal(windKind(0, 0), "de mar");
  assert.equal(windKind(90, 0), "lateral");
  assert.ok(windQuality(20, 180, 0) > windQuality(20, 0, 0) * 3);
  const base = { swellH: 1.5, swellT: 12, swellDir: 330 };
  const off = scoreHour({ ...base, windSpeed: 12, windDirection: 170 }, spot);
  const on = scoreHour({ ...base, windSpeed: 25, windDirection: 350 }, spot);
  assert.ok(off.score >= 6, `terral ${off.score}`);
  assert.ok(on.score < 3, `de mar ${on.score}`);
  assert.equal(off.wind, "terral");
});

test("mar de fondo que no entra en la playa da puntuación baja", () => {
  const blocked = scoreHour({ swellH: 2, swellT: 13, swellDir: 160, windSpeed: 5, windDirection: 180 }, spot);
  assert.ok(blocked.score < 1.5, `bloqueado ${blocked.score}`);
  const flat = scoreHour({ swellH: 0.1, swellT: 6, swellDir: 0, windSpeed: 3, windDirection: 180 }, spot);
  assert.ok(flat.score <= 0.5);
  assert.equal(flat.label.text, "Plano");
});

test("mareas: extremos detectados y normalización diaria", () => {
  const times = [];
  const lv = [];
  for (let i = 0; i < 48; i++) {
    times.push(`2026-12-0${3 + Math.floor(i / 24)}T${String(i % 24).padStart(2, "0")}:00`);
    lv.push(1.8 * Math.cos((2 * Math.PI * (i - 3)) / 12.42));
  }
  const ex = tideExtremes(times, lv);
  assert.ok(ex.length >= 6 && ex.length <= 9, `extremos ${ex.length}`);
  assert.equal(ex[0].type, "Pleamar");
  assert.ok(ex.some((e) => e.type === "Bajamar"));
  const n = normalizeTide(times, lv);
  assert.ok(Math.min(...n) === 0 && Math.max(...n) === 1);
});

test("ventanas buenas solo de día y ordenadas por calidad", () => {
  const hours = Array.from({ length: 12 }, (_, i) => ({ time: `2026-12-04T${String(i + 6).padStart(2, "0")}:00`, score: i >= 3 && i <= 6 ? 7 : 2, daylight: i > 0 }));
  const w = bestWindows(hours, 5);
  assert.equal(w.length, 1);
  assert.equal(w[0].hours, 4);
  assert.equal(w[0].start, "2026-12-04T09:00");
});

function fixture() {
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-0${3 + Math.floor(i / 24)}T${String(i % 24).padStart(2, "0")}:00`);
  const fill = (v) => time.map(() => v);
  const marine = { utc_offset_seconds: 3600, hourly: { time, wave_height: fill(1.6), wave_direction: fill(320), wave_period: fill(11), swell_wave_height: fill(1.4), swell_wave_direction: fill(325), swell_wave_period: fill(12), wind_wave_height: fill(0.3), wind_wave_direction: fill(300), wind_wave_period: fill(4), sea_level_height_msl: time.map((_, i) => Math.cos(i / 2)), sea_surface_temperature: fill(15) } };
  const ens = { hourly: { time } };
  for (const [m, k] of [["meteofrance_wave", 1], ["ecmwf_wam025", 1.15], ["ncep_gfswave025", 0.9]]) {
    ens.hourly[`wave_height_${m}`] = fill(1.6 * k);
    ens.hourly[`wave_period_${m}`] = fill(11);
    ens.hourly[`wave_direction_${m}`] = fill(320);
    ens.hourly[`swell_wave_height_${m}`] = fill(1.4 * k);
    ens.hourly[`swell_wave_direction_${m}`] = fill(325);
    ens.hourly[`swell_wave_period_${m}`] = m === "ecmwf_wam025" ? fill(null) : fill(12);
  }
  const weather = { hourly: { time }, daily: { time: ["2026-12-03", "2026-12-04"] } };
  for (const m of ["ecmwf_ifs025", "icon_seamless", "gfs_seamless", "meteofrance_seamless"]) {
    weather.hourly[`wind_speed_10m_${m}`] = fill(10);
    weather.hourly[`wind_direction_10m_${m}`] = fill(m === "gfs_seamless" ? 190 : 170);
    weather.hourly[`wind_gusts_10m_${m}`] = fill(18);
    weather.hourly[`temperature_2m_${m}`] = fill(14);
    weather.daily[`sunrise_${m}`] = ["2026-12-03T08:25", "2026-12-04T08:26"];
    weather.daily[`sunset_${m}`] = ["2026-12-03T17:36", "2026-12-04T17:35"];
  }
  return { marine, ens, weather };
}

test("buildHours combina 3 modelos de oleaje + 4 de viento con confianza", () => {
  const { marine, ens, weather } = fixture();
  const hours = buildHours(spot, marine, ens, weather);
  assert.equal(hours.length, 48);
  const h = hours[12];
  assert.ok(Math.abs(h.windDirection - 175) < 1);
  assert.equal(h.windSpeed, 10);
  assert.equal(h.models, 4);
  assert.ok(h.surfMin < h.surfH + 1e-9 && h.surfMax >= h.surfH);
  assert.ok(h.conf > 40 && h.conf <= 98, `conf ${h.conf}`);
  assert.ok(h.score >= 6);
  assert.equal(hours[3].daylight, false);
  assert.equal(hours[12].daylight, true);
  const calibrated = buildHours(spot, marine, ens, weather, 1.5);
  assert.ok(Math.abs(calibrated[12].surfH / h.surfH - 1.5) < 1e-9);
});

test("utilidades de modelos y hora local", () => {
  assert.deepEqual(Object.keys(modelSeries({ a_x: [1], a_y: [2] }, "a", ["x", "y"])), ["x", "y"]);
  assert.deepEqual(Object.keys(modelSeries({ a: [1] }, "a", ["x"])), ["best"]);
  assert.ok(Math.abs(circularMean([350, 10]) % 360) < 1e-6 || Math.abs(circularMean([350, 10]) - 360) < 1e-6);
  const hours = [{ time: "2026-12-03T18:00" }, { time: "2026-12-03T19:00" }, { time: "2026-12-03T20:00" }];
  assert.equal(nowIndex(hours, 3600, new Date("2026-12-03T18:30:00Z")), 1);
  assert.equal(nowIndex(hours, 0, new Date("2026-12-03T18:30:00Z")), 0);
});

test("IA: JSON robusto, fusión cámara + opiniones y calibración", () => {
  assert.deepEqual(extractJson('texto\n```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('bla {"b":2} bla'), { b: 2 });
  assert.equal(extractJson("nada"), null);
  const cam = { ...normalizeCam({ visible: true, faceHeightM: "2", quality: 8, confidence: 0.9 }), at: Date.now() };
  assert.equal(cam.faceHeightM, 2);
  const hour = { score: 4, surfH: 1 };
  const v = fuseVerdict(hour, cam, { reportedQuality: 7, reportedHeightM: 1.8, freshnessHours: 3, warnings: [] });
  assert.ok(v.score > 5.5 && v.score < 8, `fusión ${v.score}`);
  assert.equal(v.parts.length, 3);
  assert.equal(v.calibRatio, 2);
  const noCam = fuseVerdict(hour, { visible: false, quality: 9, confidence: 1 }, null);
  assert.equal(noCam.score, 4);
  assert.equal(youtubeId("https://www.youtube.com/live/abcdefghijk?si=x"), "abcdefghijk");
  assert.equal(youtubeId("https://youtu.be/abcdefghijk"), "abcdefghijk");
});

test("alertas: detecta próxima ventana y evita repetir", () => {
  const hours = Array.from({ length: 30 }, (_, i) => ({ time: `2026-12-04T${String(i % 24).padStart(2, "0")}:00`, score: i >= 10 && i <= 13 ? 7.5 : 1, daylight: true }));
  const a = findAlerts([{ spot, hours }], 6);
  assert.equal(a.length, 1);
  assert.equal(a[0].isNew, true);
  const again = findAlerts([{ spot, hours }], 6, { [a[0].key]: Date.now() });
  assert.equal(again[0].isNew, false);
  assert.equal(findAlerts([{ spot, hours }], 8).length, 0);
});

test("catálogo de spots válido", () => {
  assert.ok(SPOTS.length >= 30);
  const ids = new Set(SPOTS.map((s) => s.id));
  assert.equal(ids.size, SPOTS.length);
  for (const s of SPOTS) {
    assert.ok(s.lat > 27 && s.lat < 44.5 && s.lon > -19 && s.lon < 4.5, s.id);
    assert.ok(s.facing >= 0 && s.facing < 360 && s.minH < s.maxH, s.id);
  }
});

test("sección Almería: 8 spots completos, física Poniente/Levante y régimen", () => {
  const alm = almeriaSpots();
  assert.equal(alm.length, 8);
  for (const id of ["almerimar", "zapillo", "elrio", "costacabana", "torregarcia", "playazo", "genoveses", "mojacar"]) {
    const s = spotById(id);
    assert.ok(s && s.region === "Almería", id);
    assert.ok(s.zone && s.bestSwell && s.bestWind, id);
    assert.ok(s.lat >= 36.5 && s.lat <= 37.3 && s.lon >= -3.0 && s.lon <= -1.7, id);
  }
  const swSwell = { swellH: 1.0, swellT: 8, swellDir: 215, windSpeed: 10, windDirection: 10 };
  assert.ok(scoreHour(swSwell, spotById("torregarcia")).score > scoreHour(swSwell, spotById("playazo")).score);
  const levSwell = { swellH: 1.1, swellT: 8, swellDir: 100, windSpeed: 12, windDirection: 280 };
  assert.ok(scoreHour(levSwell, spotById("playazo")).score > scoreHour(levSwell, spotById("almerimar")).score);
  const rLev = detectAlmeriaRegime([{ nowIdx: 0, hours: [{ windSpeed: 18, windDirection: 95 }] }]);
  assert.match(rLev.regime, /Levante/);
  const rPon = detectAlmeriaRegime([{ nowIdx: 0, hours: [{ windSpeed: 20, windDirection: 265 }] }]);
  assert.match(rPon.regime, /Poniente/);
});

test("SurfCoin RSA-2048/4096: bienvenida +15, diario +1/+1 lvl, spot plato +15/+2 lvl, inactividad y SuperAdmin", async () => {
  _reset();
  const user = { sub: "u-test-1", email: "surf@test.es", name: "Tester" };
  await ensureWallet(user, 2048);
  const d1 = await claimLoginAndDaily(user, "2026-12-06");
  assert.equal(d1.wallet.balance, 16);
  assert.equal(d1.wallet.level, 2);
  const d1Again = await claimLoginAndDaily(user, "2026-12-06");
  assert.equal(d1Again.minted.length, 0);
  const flat = await confirmSpotWaves(user, spotById("zapillo"), { observedM: 0.1, referenceM: 0.2 });
  assert.equal(flat.ok, true);
  assert.equal(flat.levelDelta, 2);
  assert.ok(flat.reward >= 15);
  const conf = await confirmSpotWaves(user, spotById("genoveses"), { observedM: 1.0, referenceM: 1.0 });
  assert.equal(conf.ok, true);
  assert.ok(conf.reward >= 50);
  assert.equal(conf.wallet.level, 9);
  const p1 = await submitPrediction(user, spotById("genoveses"), { reportedM: 1.2, referenceM: 1.1 });
  const p2 = await submitPrediction(user, spotById("genoveses"), { reportedM: 1.4, referenceM: 1.3 });
  assert.equal(p1.ok, true);
  assert.ok(p2.reward > p1.reward, `exponencial ${p2.reward} > ${p1.reward}`);
  const miss = await submitPrediction(user, spotById("genoveses"), { reportedM: 2.5, referenceM: 0.2 });
  assert.equal(miss.ok, false);
  assert.equal(miss.reward, 0);
  assert.equal(miss.wallet.streak, 0);
  const decay = await claimLoginAndDaily(user, "2026-12-12");
  assert.ok(decay.minted.some((m) => m.type === "inactivity_decay"));
  const adj = await adminAdjustWallet("u-test-1", { xpDelta: -200, amountDelta: -5, frozen: true, reason: "Test Admin" });
  assert.equal(adj.wallet.frozen, true);
  const ver = await verifyLedger(adj.wallet);
  assert.equal(ver.ok, true);
  const exp = await buildNeobankExport(user, adj.wallet);
  assert.equal(exp.protocol, "byox-neobank-surf-bridge/v1");
  assert.ok(exp.signature && exp.integrityHash);
});

test("geolocalización: Haversine, spots cercanos y medallas Oro/Plata/Bronce", () => {
  const zapillo = spotById("zapillo");
  const genoveses = spotById("genoveses");
  const zarautz = spotById("zarautz");
  const dAlmeria = haversineKm(zapillo.lat, zapillo.lon, genoveses.lat, genoveses.lon);
  const dNorte = haversineKm(zapillo.lat, zapillo.lon, zarautz.lat, zarautz.lon);
  assert.ok(dAlmeria > 25 && dAlmeria < 40, `Almería dist ${dAlmeria}`);
  assert.ok(dNorte > 700, `Norte dist ${dNorte}`);

  const mkEntry = (id, score) => ({
    spot: spotById(id),
    nowIdx: 0,
    hours: [0, 1, 2, 3].map((i) => ({ time: `2026-12-17T1${i}:00`, score, daylight: true }))
  });
  const pool = [mkEntry("zapillo", 5.2), mkEntry("genoveses", 8.1), mkEntry("torregarcia", 6.7), mkEntry("mojacar", 4.3), mkEntry("zarautz", 9.5)];
  const ranked = rankSpotsWithMedals(pool);
  assert.equal(ranked[0].medal.key, "gold");
  assert.equal(ranked[1].medal.key, "silver");
  assert.equal(ranked[2].medal.key, "bronze");
  assert.equal(ranked[3].medal, null);

  const nearby = selectNearbySpots(pool, { lat: 36.84, lon: -2.46 }, { radiusKm: 180 });
  assert.ok(nearby.every((r) => r.entry.spot.id !== "zarautz"));
  assert.equal(nearby[0].entry.spot.id, "genoveses");
  assert.equal(nearby[0].medal.key, "gold");
  assert.equal(nearby[1].medal.key, "silver");
  assert.equal(nearby[2].medal.key, "bronze");
  assert.ok(nearby.every((r) => Number.isFinite(r.distanceKm)));
});

test("escala de colores metálicos y descripciones de puntuación válida", () => {
  assert.equal(LABELS.length, 6);
  for (const l of LABELS) {
    assert.ok(l.text && l.range && l.desc, l.text);
    assert.match(l.color, /^#[0-9a-f]{6}$/i);
    assert.match(l.grad, /^linear-gradient\(/);
  }
});

test("energía de la ola (kJ), periodo y escala de color claro a oscuro", () => {
  assert.equal(waveEnergyKJ(1, 10), 49);
  assert.equal(waveEnergyKJ(2, 14), 384.2);
  assert.equal(waveEnergyKJ(0, 12), 0);
  assert.equal(energyLevelFor(10).text, "Muy baja");
  assert.equal(energyLevelFor(10).color, "#bae6fd");
  assert.equal(energyLevelFor(900).text, "Extrema");
  assert.equal(energyLevelFor(900).color, "#2e1065");
  assert.equal(periodLevelFor(5).text, "Muy corto");
  assert.equal(periodLevelFor(15).text, "Muy largo");
  for (const list of [ENERGY_LEVELS, PERIOD_LEVELS]) {
    for (const item of list) {
      assert.ok(item.text && item.range && item.color && item.textColor, item.text);
      assert.match(item.grad, /^linear-gradient\(/);
    }
  }
  const scored = scoreHour({ swellH: 1.5, swellT: 12, swellDir: 330, windSpeed: 10, windDirection: 170 }, spot);
  assert.ok(scored.energyKJ > 0);
  assert.equal(scored.period, 12);
  assert.ok(scored.energyLevel && scored.periodLevel);
});

test("guía de velas y menú inferior de métricas del spot", () => {
  const guide = chartGuideHtml();
  for (const term of ["Velas y mechas", "Mar de fondo", "Mar de viento", "Energía (kJ)", "Periodo (s)", "Viento", "Marea"]) {
    assert.ok(guide.includes(term), term);
  }
  const { marine, ens, weather } = fixture();
  const hours = buildHours(spot, marine, ens, weather);
  for (const t of METRIC_TABS) {
    const html = renderSpotBottomMenu(hours, 12, t.id);
    assert.ok(html.includes("data-hidx="), t.id);
  }
});