export const REGIONS = ["País Vasco", "Cantabria", "Asturias", "Galicia", "Andalucía", "Almería", "Mediterráneo", "Canarias"];

const S = (id, name, region, lat, lon, facing, opts = {}) => ({
  id,
  name,
  region,
  lat,
  lon,
  facing,
  window: opts.window ?? 70,
  minH: opts.minH ?? 0.6,
  maxH: opts.maxH ?? 2.2,
  tide: opts.tide ?? "any",
  type: opts.type ?? "Beach break",
  level: opts.level ?? "Todos",
  amp: opts.amp ?? 1,
  zone: opts.zone ?? null,
  bestSwell: opts.bestSwell ?? null,
  bestWind: opts.bestWind ?? null,
  notes: opts.notes ?? null
});

export const SPOTS = [
  S("mundaka", "Mundaka", "País Vasco", 43.407, -2.698, 345, { window: 45, minH: 1.2, maxH: 3.5, tide: "low", type: "Izquierda de barra de río", level: "Experto", amp: 0.9 }),
  S("zarautz", "Zarautz", "País Vasco", 43.287, -2.170, 0, { minH: 0.5, maxH: 2.0 }),
  S("zurriola", "La Zurriola (Donostia)", "País Vasco", 43.326, -1.975, 10, { minH: 0.5, maxH: 2.0 }),
  S("sopelana", "Sopelana", "País Vasco", 43.388, -2.995, 320, { minH: 0.6, maxH: 2.5, tide: "mid" }),
  S("bakio", "Bakio", "País Vasco", 43.430, -2.811, 350, { minH: 0.5, maxH: 2.2 }),
  S("somo", "Somo", "Cantabria", 43.455, -3.735, 15, { minH: 0.6, maxH: 2.2, amp: 0.85 }),
  S("liencres", "Liencres (Valdearenas)", "Cantabria", 43.460, -3.960, 330, { minH: 0.5, maxH: 2.2 }),
  S("locos", "Los Locos (Suances)", "Cantabria", 43.437, -4.043, 350, { minH: 0.7, maxH: 2.5, tide: "mid" }),
  S("rodiles", "Rodiles", "Asturias", 43.538, -5.380, 0, { window: 50, minH: 1.0, maxH: 3.0, tide: "mid", type: "Izquierda de río", level: "Avanzado" }),
  S("salinas", "Salinas", "Asturias", 43.578, -5.958, 350, { minH: 0.5, maxH: 2.0 }),
  S("xago", "Xagó", "Asturias", 43.605, -5.920, 320, { minH: 0.5, maxH: 2.2 }),
  S("tapia", "Tapia de Casariego", "Asturias", 43.571, -6.946, 0, { minH: 0.7, maxH: 2.5, tide: "mid" }),
  S("razo", "Razo", "Galicia", 43.293, -8.700, 315, { minH: 0.6, maxH: 2.5 }),
  S("pantin", "Pantín", "Galicia", 43.638, -8.112, 300, { minH: 0.6, maxH: 2.5 }),
  S("doninos", "Doniños", "Galicia", 43.497, -8.320, 280, { minH: 0.6, maxH: 2.5 }),
  S("lanzada", "A Lanzada", "Galicia", 42.440, -8.880, 260, { minH: 0.5, maxH: 2.0 }),
  S("patos", "Patos (Nigrán)", "Galicia", 42.150, -8.830, 270, { minH: 0.7, maxH: 2.5, tide: "mid" }),
  S("palmar", "El Palmar (Vejer)", "Andalucía", 36.235, -6.075, 235, { minH: 0.5, maxH: 2.0 }),
  S("canos", "Los Caños de Meca", "Andalucía", 36.190, -6.030, 210, { minH: 0.8, maxH: 2.5, tide: "mid", type: "Reef break", level: "Avanzado" }),
  S("barrosa", "La Barrosa", "Andalucía", 36.380, -6.185, 250, { minH: 0.5, maxH: 1.8 }),
  S("lances", "Los Lances (Tarifa)", "Andalucía", 36.030, -5.630, 210, { minH: 0.5, maxH: 1.8 }),
  S("matalascanas", "Matalascañas", "Andalucía", 36.990, -6.540, 210, { minH: 0.4, maxH: 1.6 }),
  S("almerimar", "Almerimar", "Almería", 36.695, -2.798, 205, { window: 75, minH: 0.4, maxH: 1.8, amp: 1.1, type: "Beach break / Espigón", zone: "Poniente / Bahía", bestSwell: "O / SO (Poniente) y SE", bestWind: "N / NE", notes: "Espigones que ordenan el poniente; recoge algo de levante en la zona este." }),
  S("zapillo", "El Zapillo", "Almería", 36.824, -2.456, 205, { window: 70, minH: 0.4, maxH: 1.6, amp: 1.1, type: "Beach break urbano", zone: "Poniente / Bahía", bestSwell: "SO / S y Levante cruzado", bestWind: "N / NNE", notes: "Playa urbana de Almería con varios picos junto a los espigones del paseo marítimo." }),
  S("elrio", "El Río", "Almería", 36.817, -2.426, 200, { window: 70, minH: 0.45, maxH: 1.8, amp: 1.1, type: "Desembocadura / Barra", level: "Intermedio", zone: "Poniente / Bahía", bestSwell: "SO / S (Poniente y Sur)", bestWind: "N / NNE", notes: "Desembocadura del río Andarax: bancos de arena con picos potentes con mar de sur/suroeste." }),
  S("costacabana", "Costacabana", "Almería", 36.820, -2.382, 195, { window: 75, minH: 0.4, maxH: 1.7, amp: 1.1, type: "Beach break / Espigones", zone: "Poniente / Bahía", bestSwell: "SO / S / SE", bestWind: "N / NO", notes: "Recoge bien poniente y colas de levante con varios picos repartidos." }),
  S("torregarcia", "Torregarcía", "Almería", 36.826, -2.295, 210, { window: 70, minH: 0.45, maxH: 1.8, amp: 1.1, type: "Beach break abierto", zone: "Poniente / Bahía", bestSwell: "O / SO (Poniente)", bestWind: "NE / N", notes: "Playa abierta en la entrada de Cabo de Gata; muy consistente con poniente." }),
  S("genoveses", "Los Genoveses", "Almería", 36.743, -2.118, 135, { window: 65, minH: 0.45, maxH: 1.8, amp: 1.1, type: "Bahía / Beach break", zone: "Levante / Cabo de Gata", bestSwell: "E / SE / S (Levante)", bestWind: "O / NO (Poniente)", notes: "Bahía virgen en San José; olas limpias con levante y terral perfecto con poniente." }),
  S("playazo", "El Playazo", "Almería", 36.859, -2.005, 110, { window: 65, minH: 0.45, maxH: 1.8, amp: 1.1, type: "Beach break / Cala", zone: "Levante / Cabo de Gata", bestSwell: "E / NE / SE (Levante)", bestWind: "O / ONO (Poniente)", notes: "Rodalquilar: refugio clave cuando sopla poniente fuerte en la bahía y entra mar de levante." }),
  S("mojacar", "Mojácar", "Almería", 37.136, -1.825, 105, { window: 70, minH: 0.4, maxH: 1.8, amp: 1.1, type: "Beach break", zone: "Levante / Cabo de Gata", bestSwell: "E / NE / SE (Levante)", bestWind: "O / NO (Poniente)", notes: "Levante almeriense: picos consistentes con borrascas mediterráneas de levante y gregal." }),
  S("barceloneta", "Barceloneta (Barcelona)", "Mediterráneo", 41.378, 2.192, 135, { minH: 0.4, maxH: 1.6, amp: 1.1 }),
  S("pals", "Platja de Pals", "Mediterráneo", 42.003, 3.205, 95, { minH: 0.4, maxH: 1.6, amp: 1.1 }),
  S("saler", "El Saler (Valencia)", "Mediterráneo", 39.355, -0.315, 95, { minH: 0.4, maxH: 1.6, amp: 1.1 }),
  S("sonserra", "Son Serra de Marina (Mallorca)", "Mediterráneo", 39.735, 3.205, 30, { minH: 0.5, maxH: 1.8, amp: 1.1 }),
  S("lasanta", "La Santa (Lanzarote)", "Canarias", 29.113, -13.657, 320, { window: 55, minH: 1.0, maxH: 3.5, type: "Reef break", level: "Experto" }),
  S("famara", "Famara (Lanzarote)", "Canarias", 29.115, -13.555, 320, { minH: 0.5, maxH: 2.2 }),
  S("confital", "El Confital (Gran Canaria)", "Canarias", 28.160, -15.440, 350, { window: 50, minH: 1.0, maxH: 3.0, type: "Reef break", level: "Experto" }),
  S("socorro", "El Socorro (Tenerife)", "Canarias", 28.398, -16.623, 340, { minH: 0.6, maxH: 2.2 }),
  S("americas", "Las Américas (Tenerife)", "Canarias", 28.060, -16.735, 230, { minH: 0.6, maxH: 2.2, type: "Reef break" }),
  S("majanicho", "North Shore (Fuerteventura)", "Canarias", 28.735, -13.940, 0, { window: 55, minH: 1.0, maxH: 3.0, type: "Reef break", level: "Avanzado" }),
  S("cotillo", "El Cotillo (Fuerteventura)", "Canarias", 28.685, -14.015, 280, { minH: 0.6, maxH: 2.5 })
];

export function spotById(id) {
  return SPOTS.find((s) => s.id === id) || null;
}

export function almeriaSpots() {
  return SPOTS.filter((s) => s.region === "Almería");
}

export function camSearchLinks(spot) {
  const q = encodeURIComponent(`webcam ${spot.name} surf en directo`);
  return [
    { label: "YouTube en directo", url: `https://www.youtube.com/results?search_query=${q}&sp=EgJAAQ%253D%253D` },
    { label: "Buscar webcams", url: `https://www.google.com/search?q=${q}` },
    { label: "Ver en Windy", url: `https://www.windy.com/?waves,${spot.lat},${spot.lon},10` }
  ];
}
