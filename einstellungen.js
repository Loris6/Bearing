// ============================================================
//  einstellungen.js  –  Alle Einstellungen von Bearing an EINEM Ort
// ============================================================
//
//  Bearing hat eine EIGENE KI: Sie wird einmal auf dein Gerät geladen und
//  rechnet dann direkt im Browser. Es gibt keinen KI-Dienst im Hintergrund.
//
//  Es gibt zwei "Motoren":
//    "gpu"  – schnell, nutzt die Grafikeinheit (WebGPU). Neuere iPhones/iPads
//             (iOS 26+), Android mit Chrome, Windows/Mac mit Chrome/Edge/Safari.
//    "cpu"  – läuft auf JEDEM Gerät, aber langsamer. Wird automatisch genommen,
//             wenn das Gerät kein WebGPU hat.

export const MODELLE = [
  // ---------- Grafikeinheit (WebGPU) ----------
  {
    id: "mini",
    name: "Bearing Mini",
    beschreibung: "Sehr schnell · für Handys",
    motor: "gpu",
    webllm: "Qwen3.5-0.8B-{q}-MLC",
    groesseGB: 1.6,
    denkenAus: true,
  },
  {
    id: "standard",
    name: "Bearing",
    beschreibung: "Ausgewogen · empfohlen",
    motor: "gpu",
    webllm: "Qwen3.5-2B-{q}-MLC",
    groesseGB: 2.2,
    denkenAus: true,
  },
  {
    id: "pro",
    name: "Bearing Pro",
    beschreibung: "Klügste Antworten · Tablets & Computer",
    motor: "gpu",
    webllm: "Qwen3.5-4B-{q}-MLC",
    groesseGB: 3.9,
    denkenAus: true,
  },
  {
    id: "vision",
    name: "Bearing Vision",
    beschreibung: "Versteht Bilder · Tablets & Computer",
    motor: "gpu",
    webllm: "Phi-3.5-vision-instruct-{q}-MLC",
    groesseGB: 4.5,
    sehen: true,
  },

  // ---------- Prozessor (läuft überall) ----------
  {
    id: "cpu-mini",
    name: "Bearing Mini",
    beschreibung: "Läuft auf jedem Gerät",
    motor: "cpu",
    gguf: { repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF", file: "qwen2.5-0.5b-instruct-q4_k_m.gguf" },
    groesseGB: 0.4,
  },
  {
    id: "cpu-standard",
    name: "Bearing",
    beschreibung: "Bessere Antworten · braucht etwas Geduld",
    motor: "cpu",
    gguf: { repo: "Qwen/Qwen2.5-1.5B-Instruct-GGUF", file: "qwen2.5-1.5b-instruct-q4_k_m.gguf" },
    groesseGB: 1.1,
  },
];

// Welches Modell beim ersten Start gewählt wird (je nach Motor)
export const STANDARD = { gpu: "standard", cpu: "cpu-mini" };

// ---------- Internet ----------
// Wie viele Webseiten liest Bearing pro Frage höchstens?
export const MAX_SEITEN = 4;

// Wie viel gelesener Text geht pro Frage an die KI? (in Buchstaben)
// Kleine Modelle haben ein kleines "Gedächtnis" – zu viel macht sie langsam.
export const MAX_QUELLENTEXT = 6000;

// Webseiten können aus Sicherheitsgründen nicht direkt aus dem Browser gelesen
// werden. Bearing nutzt deshalb einen "Leser", der die Seite abholt:
//   1. deine EIGENE Brücke (siehe Ordner bruecke/ – empfohlen), falls eingetragen
//   2. sonst den kostenlosen Leser von Jina (r.jina.ai, ohne Anmeldung)
// Die Adresse deiner Brücke kannst du auch in der App unter Einstellungen eintragen.
export const BRUECKE = "";

// ---------- Antworten ----------
export const MAX_ANTWORT = 1200;   // maximale Länge (1 Token ≈ 4 Buchstaben)

export function systemPrompt() {
  const heute = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `Du bist Bearing, ein hilfreicher Assistent. Heute ist ${heute}.
Regeln:
- Beantworte genau die Frage des Nutzers – direkt, korrekt und vollständig.
- Wenn unten QUELLEN stehen: Stütze dich darauf und schreibe hinter jede Aussage daraus die Nummer in eckigen Klammern, z.B. [1] oder [2].
- Erfinde nichts. Steht die Antwort nicht in den Quellen, sag das ehrlich.
- Antworte in der Sprache der Frage. Nutze Markdown (kurze Absätze, Listen, **fett**), ohne unnötige Einleitung.`;
}
