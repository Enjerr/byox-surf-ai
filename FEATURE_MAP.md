# FEATURE_MAP

| Funcionalidad | Ruta UI | Archivo |
|---|---|---|
| Catálogo de spots (orientación, tamaño ideal, marea) | — | `docs/js/spots.js` |
| Puntuación, altura en rompiente, viento, mareas, ventanas | — | `docs/js/scoring.js` |
| Descarga multi-modelo, caché, confianza | — | `docs/js/forecast.js` |
| Ranking y mejores apuestas | `#/` | `docs/js/ui-home.js` |
| Sección especializada de Almería (8 spots, Poniente/Levante, parte IA) | `#/almeria` | `docs/js/ui-almeria.js` |
| Detalle de spot, gráfica, mareas, calibración | `#/spot/<id>` | `docs/js/ui-spot.js`, `docs/js/chart.js` |
| IA: cámara, opiniones, veredicto | `#/spot/<id>` panel «Veredicto IA» | `docs/js/ai.js`, `docs/js/ui-ai.js` |
| Mapa olas/viento animado | `#/mapa` | `docs/js/ui-map.js` |
| Alertas y ajustes (clave Gemini) | `#/alertas`, `#/ajustes` | `docs/js/ui-settings.js`, `docs/js/alerts.js` |
| Preferencias locales | — | `docs/js/store.js` |
| PWA offline y alertas en segundo plano | — | `docs/sw.js`, `docs/manifest.webmanifest` |
| Pruebas | — | `tests/engine.test.mjs` |
| Guardrails | — | `scripts/check.mjs`, `.github/workflows/ci.yml` |
