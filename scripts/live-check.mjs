import { SPOTS } from "../docs/js/spots.js";
import { loadSpotRaw, buildHours, nowIndex } from "../docs/js/forecast.js";
import { tideExtremes, bestWindows } from "../docs/js/scoring.js";

for (const id of ["zarautz", "mundaka", "famara", "barceloneta", "palmar"]) {
  const s = SPOTS.find((x) => x.id === id);
  const raw = await loadSpotRaw(s, { force: true });
  const hours = buildHours(s, raw.marine, raw.ens, raw.weather);
  const i = nowIndex(hours, raw.marine.utc_offset_seconds);
  const h = hours[i];
  const valid = hours.filter((x) => x.score != null).length;
  const ex = tideExtremes(hours.map((x) => x.time), hours.map((x) => x.tide)).slice(0, 4);
  const w = bestWindows(hours, 4).slice(0, 2);
  console.log(id, h.time, "surfH", h.surfH?.toFixed(2), "score", h.score, h.label?.text, "wind", h.windSpeed?.toFixed(0), h.wind, "conf", h.conf, "models", h.models, "valid", valid, "/", hours.length, "ens", !!raw.ens);
  console.log("  tides", ex.map((e) => `${e.type} ${e.time.slice(5)} ${e.level.toFixed(2)}`).join(" | "));
  console.log("  windows", JSON.stringify(w));
}
