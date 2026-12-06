import { clamp, labelFor, dirName } from "./scoring.js";

const API = "https://generativelanguage.googleapis.com/v1beta/models";

export function extractJson(text) {
  if (!text) return null;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [];
  if (fence) candidates.push(fence[1]);
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c.trim());
    } catch {
    }
  }
  return null;
}

export function stripJsonBlock(text) {
  return (text || "").replace(/```(?:json)?\s*[\s\S]*?```/gi, "").trim();
}

export async function callGemini({ apiKey, model, parts, tools, json = false, system }) {
  if (!apiKey) throw new Error("Falta la clave de Gemini. Añádela en Ajustes (se guarda solo en tu navegador).");
  const body = { contents: [{ role: "user", parts }] };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (tools) body.tools = tools;
  body.generationConfig = { temperature: 0.3 };
  if (json) body.generationConfig.responseMimeType = "application/json";
  const r = await fetch(`${API}/${encodeURIComponent(model || "gemini-3.5-flash-lite")}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `Gemini HTTP ${r.status}`);
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || "").join("");
  if (!text) throw new Error(cand?.finishReason ? `Gemini no devolvió texto (${cand.finishReason})` : "Respuesta vacía de Gemini");
  const gm = cand.groundingMetadata || {};
  const sources = (gm.groundingChunks || []).map((c) => c.web).filter(Boolean).map((w) => ({ title: w.title || w.uri, uri: w.uri }));
  return { text, sources, searchEntry: gm.searchEntryPoint?.renderedContent || "", queries: gm.webSearchQueries || [] };
}

export function forecastBrief(spot, h) {
  if (!h) return `Spot ${spot.name}: sin datos de previsión.`;
  const f = (v, d = 1) => (v == null ? "—" : Number(v).toFixed(d));
  return `Spot ${spot.name} (${spot.region}), orientado al ${dirName(spot.facing)} (${spot.facing}°), ${spot.type}. Previsión ${h.time}: altura surfeable estimada ${f(h.surfH)} m (rango modelos ${f(h.surfMin)}-${f(h.surfMax)} m), mar de fondo ${f(h.swellH)} m ${f(h.swellT, 0)} s del ${dirName(h.swellDir)}, viento ${f(h.windSpeed, 0)} km/h del ${dirName(h.windDirection)} (${h.wind}), puntuación ${f(h.score)}/10, confianza ${h.conf ?? "—"}%.`;
}

export const CAM_PROMPT = (spot, brief) => `Eres un analista experto de surf. Analiza esta imagen/vídeo de la cámara del spot ${spot.name}.
Contexto numérico del modelo: ${brief}
Devuelve SOLO JSON con estas claves:
{"visible": boolean (true si se ve el mar con claridad),
 "faceHeightM": number|null (altura de cara de las olas en metros),
 "quality": number 0-10 (calidad surfeable real),
 "conditions": "plano"|"limpio"|"con algo de viento"|"picado"|"caótico",
 "wind": "terral"|"lateral"|"de mar"|"calma"|"desconocido",
 "crowd": "vacío"|"poco"|"medio"|"lleno"|"desconocido",
 "surfersVisible": number|null,
 "setsPerMinute": number|null,
 "confidence": number 0-1,
 "summary": "2-3 frases en español explicando lo que se ve y si coincide con la previsión"}
Si es de noche, hay niebla o no se ve el mar, pon visible=false y confidence baja. No inventes.`;

export async function analyzeCam(settings, spot, hour, media) {
  const parts = [{ text: CAM_PROMPT(spot, forecastBrief(spot, hour)) }];
  if (media.base64) parts.push({ inlineData: { mimeType: media.mime || "image/jpeg", data: media.base64 } });
  else if (media.youtube) parts.push({ fileData: { fileUri: media.youtube } });
  else throw new Error("No hay imagen ni vídeo que analizar.");
  const res = await callGemini({ ...settings, parts, json: true });
  const j = extractJson(res.text);
  if (!j) throw new Error("La IA no devolvió un análisis válido. Prueba con otra captura.");
  return normalizeCam(j);
}

export function normalizeCam(j) {
  const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    visible: Boolean(j.visible),
    faceHeightM: num(j.faceHeightM),
    quality: num(j.quality) == null ? null : clamp(num(j.quality), 0, 10),
    conditions: j.conditions || "desconocido",
    wind: j.wind || "desconocido",
    crowd: j.crowd || "desconocido",
    surfersVisible: num(j.surfersVisible),
    setsPerMinute: num(j.setsPerMinute),
    confidence: clamp(num(j.confidence) ?? 0.4, 0, 1),
    summary: String(j.summary || "")
  };
}

export const PULSE_PROMPT = (spot, brief, today) => `Hoy es ${today}. Busca en internet información MUY reciente (últimas 48 horas, prioriza hoy) sobre el estado del mar y las olas en ${spot.name} (${spot.region}, España): partes de escuelas de surf, foros, redes sociales públicas, noticias, avisos de AEMET o Salvamento Marítimo, y comentarios de surfistas.
Contexto del modelo numérico: ${brief}
Responde en español con:
1) Un resumen de 3-5 viñetas de lo que dice la gente/fuentes (indica la antigüedad de cada dato).
2) Si hay avisos de seguridad (temporal, costeros, banderas), destácalos.
3) Si las opiniones contradicen la previsión, explícalo.
Termina con un bloque \`\`\`json con: {"sentiment": número -1 a 1, "reportedHeightM": número|null, "reportedQuality": número 0-10|null, "freshnessHours": número|null, "warnings": [texto], "agreesWithForecast": true|false|null}.
Si no encuentras nada reciente, dilo claramente y usa null. No inventes fuentes.`;

export async function communityPulse(settings, spot, hour, today = new Date().toISOString().slice(0, 10)) {
  const res = await callGemini({ ...settings, parts: [{ text: PULSE_PROMPT(spot, forecastBrief(spot, hour), today) }], tools: [{ google_search: {} }] });
  const j = extractJson(res.text) || {};
  const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    summary: stripJsonBlock(res.text),
    sentiment: clamp(num(j.sentiment) ?? 0, -1, 1),
    reportedHeightM: num(j.reportedHeightM),
    reportedQuality: num(j.reportedQuality) == null ? null : clamp(num(j.reportedQuality), 0, 10),
    freshnessHours: num(j.freshnessHours),
    warnings: Array.isArray(j.warnings) ? j.warnings.map(String) : [],
    agrees: typeof j.agreesWithForecast === "boolean" ? j.agreesWithForecast : null,
    sources: res.sources,
    searchEntry: res.searchEntry,
    queries: res.queries
  };
}

export function fuseVerdict(hour, cam, pulse, now = Date.now()) {
  const parts = [];
  let wSum = 1;
  let sSum = hour?.score ?? 0;
  let hW = 1;
  let hSum = hour?.surfH ?? 0;
  parts.push({ src: "Modelos", score: hour?.score ?? null, weight: 1 });
  if (cam && cam.visible && cam.quality != null) {
    const age = cam.at ? (now - cam.at) / 3600000 : 0;
    const w = 1.6 * cam.confidence * clamp(1 - age / 4, 0, 1);
    if (w > 0) {
      sSum += cam.quality * w;
      wSum += w;
      if (cam.faceHeightM != null) {
        hSum += cam.faceHeightM * w;
        hW += w;
      }
      parts.push({ src: "Cámara", score: cam.quality, weight: Math.round(w * 100) / 100 });
    }
  }
  if (pulse && pulse.reportedQuality != null) {
    const fresh = pulse.freshnessHours == null ? 0.4 : clamp(1 - pulse.freshnessHours / 36, 0.1, 1);
    const w = 0.7 * fresh;
    sSum += pulse.reportedQuality * w;
    wSum += w;
    if (pulse.reportedHeightM != null) {
      hSum += pulse.reportedHeightM * w;
      hW += w;
    }
    parts.push({ src: "Opiniones", score: pulse.reportedQuality, weight: Math.round(w * 100) / 100 });
  }
  let score = sSum / wSum;
  if (pulse && pulse.warnings && pulse.warnings.length) score = Math.min(score, 9);
  score = Math.round(clamp(score, 0, 10) * 10) / 10;
  const surfH = hW > 0 ? hSum / hW : null;
  const ratio = cam && cam.visible && cam.faceHeightM != null && hour?.surfH > 0.2 ? cam.faceHeightM / hour.surfH : null;
  return { score, surfH, label: labelFor(score), parts, calibRatio: ratio };
}

export async function fileToBase64(file) {
  const buf = await file.arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(bin), mime: file.type || "image/jpeg" };
}

export async function urlToBase64(url) {
  let r;
  try {
    r = await fetch(url, { mode: "cors" });
  } catch {
    throw new Error("La cámara no permite leer la imagen desde otra web (CORS). Haz una captura de pantalla y súbela, o usa un enlace de YouTube.");
  }
  if (!r.ok) throw new Error(`No se pudo descargar la imagen (HTTP ${r.status}).`);
  const blob = await r.blob();
  if (!blob.type.startsWith("image/")) throw new Error("El enlace no es una imagen directa (.jpg/.png). Usa una captura o un enlace de YouTube.");
  return fileToBase64(blob);
}

export function youtubeId(url) {
  const m = String(url || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/))([\w-]{11})/);
  return m ? m[1] : null;
}

export async function almeriaBriefing(settings, entries, today = new Date().toISOString().slice(0, 10)) {
  const f = (v, d = 1) => (v == null ? "—" : Number(v).toFixed(d));
  const summaryLines = entries.map((e) => {
    const h = e.hours[e.nowIdx];
    return `- ${e.spot.name} (${e.spot.zone}): ${f(h?.surfH)} m, ${f(h?.swellT, 0)} s ${dirName(h?.swellDir)}, viento ${f(h?.windSpeed, 0)} km/h ${dirName(h?.windDirection)} (${h?.wind || "—"}), nota ${f(h?.score)}/10`;
  }).join("\n");
  const prompt = `Hoy es ${today}. Eres un surfista local experto de Almería.
Datos actuales de los 8 spots de Almería (Poniente/Bahía vs Levante/Cabo de Gata):
${summaryLines}

Busca en internet partes recientes de surf/viento en Almería, escuelas locales, webcams o avisos costeros de AEMET (últimas 48 h) y responde en español de forma directa:
1) Dónde ir hoy/ahora mismo entre Almerimar, El Zapillo, El Río, Costacabana, Torregarcía, Los Genoveses, El Playazo y Mojácar según entre Poniente o Levante (y dónde estará más limpio).
2) Opiniones, reportes locales o avisos recientes si los hay (indicando antigüedad; si no hay reportes recientes, dilo claro).
3) Consejo práctico de tabla/neopreno o franja horaria.`;
  const res = await callGemini({ ...settings, parts: [{ text: prompt }], tools: [{ google_search: {} }] });
  return { summary: res.text.trim(), sources: res.sources, searchEntry: res.searchEntry, queries: res.queries };
}
