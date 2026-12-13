// ============================================================
//  ki.js  –  Das "Gehirn" von Bearing
// ============================================================
//
//  Ablauf bei jeder Frage:
//    1. Modell laden (beim allerersten Mal wird es heruntergeladen)
//    2. Die KI überlegt sich Suchbegriffe
//    3. Wikipedia wird durchsucht, Dateien (PDF/Bild) werden einbezogen
//    4. Die passendsten Textstellen werden nummeriert als QUELLEN übergeben
//    5. Die KI schreibt die Antwort und zitiert die Quellen mit [1], [2] …
//
//  Die Funktion frage() gibt Ereignisse zurück (wie früher der Server):
//    { typ: "laden", anteil: 0.4, text: "..." }   Download-Fortschritt
//    { typ: "status", text: "..." }               kurzer Hinweis
//    { typ: "schritt", art: "suche" | "lesen" | "datei", text: "..." }
//    { typ: "quellen", liste: [...] }             die nummerierten Quellen
//    { typ: "text", text: "..." }                 ein Stück der Antwort

import * as webllm from "./lib/web-llm.js";
import { MODELLE, MAX_ANTWORT, MAX_QUELLENTEXT, SYSTEM_PROMPT } from "./einstellungen.js";
import { sucheImWeb } from "./suche.js";

let engine = null;
let geladeneId = null;
let f16 = null;

// ---------- Kann dieses Gerät die KI ausführen? ----------
export async function pruefeGeraet() {
  if (!navigator.gpu) {
    return { ok: false, grund: "Dein Browser unterstützt kein WebGPU. Auf dem iPad brauchst du iPadOS 26 (Safari) oder neuer." };
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false, grund: "Keine passende Grafikeinheit gefunden. Auf dem iPad: iPadOS 26 oder neuer mit Safari verwenden." };
    f16 = adapter.features.has("shader-f16");
    return { ok: true };
  } catch (e) {
    return { ok: false, grund: "WebGPU konnte nicht gestartet werden: " + e.message };
  }
}

function webllmId(modell) {
  return modell.webllm.replace("{q}", f16 === false ? "q4f32_1" : "q4f16_1");
}

export async function istGespeichert(modell) {
  try { return await webllm.hasModelInCache(webllmId(modell)); } catch { return false; }
}

export async function loescheModell(modell) {
  await webllm.deleteModelAllInfoInCache(webllmId(modell));
  if (geladeneId === webllmId(modell)) { await engine?.unload(); geladeneId = null; }
}

// ---------- Modell laden ----------
export async function lade(modell, fortschritt) {
  if (f16 === null) await pruefeGeraet();
  const id = webllmId(modell);
  if (engine && geladeneId === id) return engine;

  const melde = (r) => fortschritt({ anteil: r.progress, text: r.text });
  if (!engine) {
    const worker = new Worker(new URL("./ki-worker.js", import.meta.url), { type: "module" });
    engine = await webllm.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: melde });
  } else {
    engine.setInitProgressCallback(melde);
    await engine.reload(id);
  }
  geladeneId = id;
  return engine;
}

export function stoppe() {
  engine?.interruptGenerate();
}

// ---------- Hilfsfunktionen für die Textsuche ----------
const STOPPWOERTER = new Set(("der die das und oder aber ist sind war waren ein eine einer eines einem einen " +
  "wie was wer wo wann warum welche welcher welches mit von zu im in am an auf für aus bei nach über unter " +
  "nicht auch noch nur sich mir mich dir dich ich du er sie es wir ihr man kann können hat haben wird werden " +
  "the a an and or of to in on at for is are was were be by with from that this what who how why when which " +
  "bitte erkläre erklär sag sage mal gibt gib es zum zur dem den des").split(" "));

function woerter(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOPPWOERTER.has(w));
}

// Langen Text in Abschnitte von ca. 700 Zeichen schneiden
function zerteile(text, laenge = 700) {
  const absaetze = text.split(/\n\s*\n|\n(?==)/).map((a) => a.trim()).filter(Boolean);
  const stuecke = [];
  let aktuell = "";
  for (const absatz of absaetze) {
    if ((aktuell + absatz).length > laenge && aktuell) { stuecke.push(aktuell); aktuell = ""; }
    if (absatz.length > laenge * 1.5) {
      for (let i = 0; i < absatz.length; i += laenge) stuecke.push(absatz.slice(i, i + laenge));
    } else {
      aktuell += (aktuell ? "\n" : "") + absatz;
    }
  }
  if (aktuell) stuecke.push(aktuell);
  return stuecke;
}

// Wie gut passt ein Textstück zur Frage? (zählt gemeinsame Wörter)
function bewerte(stueck, frageWoerter) {
  const w = new Set(woerter(stueck));
  let punkte = 0;
  for (const fw of frageWoerter) {
    if (w.has(fw)) punkte += 2;
    else if ([...w].some((x) => x.startsWith(fw.slice(0, 5)))) punkte += 1;
  }
  return punkte;
}

// ---------- Schritt 2: Suchbegriffe von der KI ----------
async function suchbegriffe(frageText, vorherigeFrage, dateinamen) {
  const antwort = await engine.chat.completions.create({
    messages: [
      {
        role: "system",
        content: "Du erzeugst Suchbegriffe für eine Wikipedia-Suche. Antworte NUR mit 1 bis 2 Zeilen, " +
          "jede Zeile ein kurzer Suchbegriff (2 bis 4 Wörter, Fachbegriffe, Namen). Keine Erklärungen. " +
          "Wenn keine Suche nötig ist (Begrüßung, Smalltalk, Rechnen, Schreiben, Fragen nur zu angehängten Dateien), " +
          "antworte nur mit: KEINE",
      },
      {
        role: "user",
        content: (vorherigeFrage ? `Vorherige Frage: ${vorherigeFrage}\n` : "") +
          (dateinamen.length ? `Angehängte Dateien: ${dateinamen.join(", ")}\n` : "") +
          `Frage: ${frageText}`,
      },
    ],
    max_tokens: 40,
    temperature: 0,
    ...denkenAus(),
  });
  const text = ohneDenken(antwort.choices[0].message.content || "");
  if (/^\s*KEINE/i.test(text)) return [];
  const zeilen = text.split("\n")
    .map((z) => z.replace(/^[\s\-*•\d.)"„]+|["“]+$/g, "").trim())
    .filter((z) => z.length > 1 && z.length < 80);
  return zeilen.length ? zeilen.slice(0, 2) : [woerter(frageText).slice(0, 5).join(" ")].filter(Boolean);
}

let aktuellesModell = null;
function denkenAus() {
  return aktuellesModell?.denkenAus ? { extra_body: { enable_thinking: false } } : {};
}
function ohneDenken(text) {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
}

// ---------- Die Hauptfunktion ----------
export async function* frage({ modell, verlauf, dateien, bilder, websuche }) {
  aktuellesModell = modell;
  const frageText = verlauf[verlauf.length - 1].text;
  const vorherigeFrage = verlauf.filter((m) => m.rolle === "nutzer").slice(-2, -1)[0]?.text || "";

  // 1. Modell laden (mit Fortschritt)
  const fortschritte = [];
  let fertig = false;
  const laden = lade(modell, (f) => fortschritte.push(f)).finally(() => (fertig = true));
  while (!fertig) {
    while (fortschritte.length) yield { typ: "laden", ...fortschritte.shift() };
    await new Promise((r) => setTimeout(r, 120));
  }
  await laden; // wirft den Fehler weiter, falls das Laden fehlschlug
  yield { typ: "laden", anteil: 1, text: "" };

  // 2. + 3. Suchen
  const kandidaten = []; // { titel, url, ort, text }
  if (websuche) {
    yield { typ: "status", text: "Überlegt, wonach gesucht wird …" };
    const begriffe = await suchbegriffe(frageText, vorherigeFrage, dateien.map((d) => d.name));
    for (const begriff of begriffe) {
      yield { typ: "schritt", art: "suche", text: begriff };
      yield { typ: "status", text: "Durchsucht Wikipedia …" };
      for (const seite of await sucheImWeb(begriff)) {
        if (kandidaten.some((k) => k.url === seite.url)) continue;
        yield { typ: "schritt", art: "lesen", text: seite.url, titel: seite.titel };
        for (const stueck of zerteile(seite.text)) {
          kandidaten.push({ titel: seite.titel, url: seite.url, text: stueck });
        }
      }
    }
  }

  for (const datei of dateien) {
    yield { typ: "schritt", art: "datei", text: datei.name };
    for (const teil of datei.teile) {
      for (const stueck of zerteile(teil.text)) {
        kandidaten.push({ titel: datei.name, ort: teil.ort, datei: true, text: stueck });
      }
    }
  }

  // 4. Die besten Textstellen auswählen
  const frageWoerter = woerter(frageText + " " + vorherigeFrage);
  kandidaten.forEach((k, i) => {
    k.punkte = bewerte(k.titel + " " + k.text, frageWoerter) + (k.datei ? 1 : 0) - i * 0.001;
  });
  const ausgewaehlt = [];
  let laenge = 0;
  for (const k of [...kandidaten].sort((a, b) => b.punkte - a.punkte)) {
    if (k.punkte <= 0 && !k.datei) continue;
    if (laenge + k.text.length > MAX_QUELLENTEXT) continue;
    ausgewaehlt.push(k);
    laenge += k.text.length;
  }

  // Gleiche Quelle = gleiche Nummer
  const quellen = [];
  for (const k of ausgewaehlt) {
    const schluessel = k.url || k.titel + "|" + k.ort;
    let q = quellen.find((x) => x.schluessel === schluessel);
    if (!q) {
      q = { schluessel, nr: quellen.length + 1, titel: k.titel + (k.ort ? ` (${k.ort})` : ""), url: k.url || "", datei: !!k.datei, stellen: [] };
      quellen.push(q);
    }
    q.stellen.push(k.text);
  }
  yield { typ: "quellen", liste: quellen.map(({ nr, titel, url, datei }) => ({ nr, titel, url, datei })) };

  // 5. Antwort schreiben
  yield { typ: "status", text: "Schreibt …" };
  const quellenText = quellen.length
    ? "\n\nQUELLEN:\n" + quellen.map((q) => `[${q.nr}] ${q.titel}\n${q.stellen.join("\n…\n")}`).join("\n\n")
    : "\n\n(Keine Quellen gefunden. Antworte aus deinem Wissen und sag dazu, dass du es nicht belegen konntest.)";

  const nachrichten = [{ role: "system", content: SYSTEM_PROMPT + quellenText }];
  for (const m of verlauf.slice(-5, -1)) {
    nachrichten.push({ role: m.rolle === "nutzer" ? "user" : "assistant", content: m.text.slice(0, 800) });
  }
  if (modell.sehen && bilder.length) {
    nachrichten.push({
      role: "user",
      content: [{ type: "text", text: frageText }, ...bilder.slice(0, 1).map((url) => ({ type: "image_url", image_url: { url } }))],
    });
  } else {
    nachrichten.push({ role: "user", content: frageText });
  }

  const strom = await engine.chat.completions.create({
    messages: nachrichten,
    stream: true,
    max_tokens: MAX_ANTWORT,
    temperature: 0.4,
    ...denkenAus(),
  });

  // Text weitergeben – aber einen eventuellen "Nachdenk"-Teil <think>…</think> ausblenden
  let roh = "", gezeigt = 0;
  for await (const teil of strom) {
    roh += teil.choices[0]?.delta?.content || "";
    const sichtbar = roh.replace(/<think>[\s\S]*?(<\/think>\s*|$)/g, "").replace(/<[a-z/]*$/, "");
    if (sichtbar.length > gezeigt) {
      yield { typ: "text", text: sichtbar.slice(gezeigt) };
      gezeigt = sichtbar.length;
    }
  }
}
