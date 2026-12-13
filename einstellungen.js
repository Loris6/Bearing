// ============================================================
//  einstellungen.js  –  Alle Einstellungen von Bearing an EINEM Ort
// ============================================================
//
//  Bearing läuft komplett auf deinem Gerät: Die KI wird einmal
//  heruntergeladen und dann direkt im Browser (über die Grafikkarte, "WebGPU")
//  ausgeführt. Es gibt keinen Server und keinen KI-Dienst im Hintergrund.
//
//  Neues Modell hinzufügen? Einfach einen Eintrag in MODELLE kopieren.
//  Alle möglichen Modelle findest du hier:
//  https://github.com/mlc-ai/web-llm  (Datei src/config.ts, "model_id")
//  "{q}" wird automatisch durch die passende Rechengenauigkeit ersetzt.

export const MODELLE = [
  {
    id: "mini",
    name: "Bearing Mini",
    beschreibung: "Qwen 3.5 · 0,8 B · für ältere iPads",
    webllm: "Qwen3.5-0.8B-{q}-MLC",
    speicherGB: 1.6,
    denkenAus: true,      // Qwen-Modelle können "nachdenken" – das schalten wir aus, damit es schneller geht
  },
  {
    id: "standard",
    name: "Bearing",
    beschreibung: "Qwen 3.5 · 2 B · guter Allrounder",
    webllm: "Qwen3.5-2B-{q}-MLC",
    speicherGB: 2.2,
    denkenAus: true,
  },
  {
    id: "pro",
    name: "Bearing Pro",
    beschreibung: "Qwen 3.5 · 4 B · iPad mit M-Chip",
    webllm: "Qwen3.5-4B-{q}-MLC",
    speicherGB: 3.9,
    denkenAus: true,
  },
  {
    id: "vision",
    name: "Bearing Vision",
    beschreibung: "Phi 3.5 Vision · sieht Bilder · iPad mit M-Chip",
    webllm: "Phi-3.5-vision-instruct-{q}-MLC",
    speicherGB: 4.5,
    sehen: true,          // dieses Modell kann Bilder direkt ansehen
  },
];

export const STANDARD_MODELL = "standard";

// Wie lang darf eine Antwort höchstens werden? (in "Tokens", 1 Token ≈ 4 Buchstaben)
export const MAX_ANTWORT = 1200;

// Wie viel Text aus Quellen und Dateien bekommt die KI pro Frage? (in Buchstaben)
// Kleine Modelle haben wenig "Gedächtnis" – zu viel macht sie langsam und ungenau.
export const MAX_QUELLENTEXT = 6000;

// In welchen Wikipedia-Sprachen wird gesucht?
export const WIKIPEDIA_SPRACHEN = ["de", "en"];

// Die Grundanweisung: So soll sich Bearing verhalten.
export const SYSTEM_PROMPT = `Du bist Bearing, ein hilfreicher Recherche-Assistent.
Regeln:
- Nutze die nummerierten QUELLEN unten, wenn sie zur Frage passen.
- Schreibe hinter jede Aussage aus einer Quelle ihre Nummer in eckigen Klammern, z.B. [1] oder [2].
- Erfinde nichts. Wenn die Quellen die Antwort nicht enthalten, sag das ehrlich.
- Antworte in der Sprache der Frage, klar gegliedert mit Markdown (Überschriften, Listen, **fett**), kurz und präzise.`;
