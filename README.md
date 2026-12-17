# 🌊 SurfAI España

Predicción de olas para **41 spots de España** (País Vasco, Cantabria, Asturias, Galicia, Andalucía, **sección especializada de Almería**, Mediterráneo y Canarias). Funciona como Windy, Wisuki o Surfline, y además tiene **IA que mira las cámaras y lee lo que se dice en internet** en tiempo real.

👉 **Abrir la app:** https://enjerr.github.io/byox-surf-ai/

## Qué hace

| Función | Cómo funciona |
|---|---|
| Previsión multi-modelo | Oleaje de Météo-France, ECMWF y NOAA, y viento de ECMWF, ICON, GFS y Météo-France (Open-Meteo, sin clave) |
| Altura real en la playa | Fórmula de rotura de Komar-Gaughan corregida por la orientación de cada spot |
| Puntuación 0-10 | Tamaño ideal del spot × periodo × viento (terral/lateral/de mar) × marea |
| Confianza % | Cuánto discrepan los modelos entre sí |
| Mapa tipo Windy | Capas de olas y viento animadas a 72 h, con los spots coloreados por puntuación |
| Sección Almería | Vista dedicada (`#/almeria`) con **Almerimar, El Zapillo, El Río, Costacabana, Torregarcía, Los Genoveses, El Playazo y Mojácar**, detección Poniente/Levante, comparativa y parte IA |
| Gráfica hora a hora | Hasta 10 días de olas y 16 de viento, con mareas, noche y rango entre modelos |
| Mareas | Pleamares y bajamares estimadas (orientativas) |
| 📷 IA de cámaras | Gemini analiza una webcam (YouTube en directo, imagen o captura): altura, calidad, viento y gente |
| 💬 IA de opiniones | Gemini con Búsqueda de Google resume partes, foros y avisos de las últimas 48 h, con sus fuentes |
| Veredicto fusionado | Combina los modelos, la cámara y las opiniones en una sola nota |
| Calibración | Aprende de tus sesiones y de la cámara para cada spot |
| Alertas | Avisos cuando tus favoritos superan la nota que elijas |
| App instalable | Se instala en el móvil como PWA y funciona sin conexión con la última previsión |

## 🧪 Guía rápida para probarla (5 minutos)

1. **Abre** https://enjerr.github.io/byox-surf-ai/ desde el ordenador o el móvil.
2. **Inicio («Spots»)**: arriba verás las 3 mejores apuestas de las próximas 48 h. Filtra por región con los botones (Cantabria, Canarias…) y marca favoritos con ☆.
3. **Abre un spot** (por ejemplo, Zarautz):
   - La nota grande es la calidad actual, con su confianza y el número de modelos.
   - En «Mejores ventanas» tienes las horas de luz en las que merece la pena ir.
   - En la gráfica, toca una barra para ver los datos de esa hora. Pulsa un día para saltar a él.
   - Más abajo tienes las mareas, y los botones «Era más pequeño / Era más grande» para calibrar el spot.
4. **Activa la IA** (gratis):
   1. Consigue una clave en https://aistudio.google.com/apikey.
   2. En **Ajustes**, pégala y pulsa Guardar. Solo se guarda en tu navegador.
   3. Vuelve al spot y pulsa **«Buscar opiniones en tiempo real»**. Verás un resumen, los avisos y las fuentes.
   4. En **📷 Cámara**, pega un enlace de YouTube en directo (el botón «YouTube en directo» del spot ayuda a encontrarlo) o sube una captura, y pulsa **«Analizar cámara con IA»**.
   5. El **Veredicto IA** se recalcula con todo. Si la cámara ve olas distintas a las previstas, aparece el botón «Calibrar spot».
5. **Mapa**: cambia entre 🌊 Olas y 💨 Viento, mueve la barra de tiempo o pulsa ▶ para animarlo. Toca un círculo para abrir el spot.
6. **Alertas**: actívalas, elige la nota mínima y acepta las notificaciones. Pulsa «Probar notificación».
7. **Instalar en el móvil**: usa el botón «Instalar app» (Chrome/Edge) o, en iPhone, Compartir → «Añadir a pantalla de inicio».

## Desarrollo

```powershell
node --test tests/          # 11 pruebas del motor (oleaje, viento, mareas, IA, alertas)
node scripts/check.mjs      # guardrails: archivos <= 16 KB, sin credenciales, sintaxis válida
node scripts/live-check.mjs # comprobación con datos reales de Open-Meteo (requiere red)
node scripts/make-icons.mjs # regenera los iconos PNG
```

Es una web estática sin dependencias (ES modules) servida desde `docs/` con GitHub Pages. Consulta [FEATURE_MAP.md](FEATURE_MAP.md) para ver dónde está cada funcionalidad.

> ⚠️ Es una previsión orientativa. Consulta siempre los avisos de AEMET y Salvamento Marítimo, y respeta las banderas.

## © Licencia y derechos de autor

Copyright (c) 2026 **Enmanuel Jesús Ramos Rozalén (Enjerr)** — Todos los derechos reservados. Consulta [LICENSE](LICENSE) y [NOTICE](NOTICE) para detalles de propiedad intelectual y atribuciones de fuentes y librerías de terceros.