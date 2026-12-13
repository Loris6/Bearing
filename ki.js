// ============================================================
//  ki.js  –  Das "Gehirn" von Bearing
// ============================================================
//
//  Ablauf bei jeder Frage:
//    1. Modell laden (beim allerersten Mal wird es heruntergeladen)
//    2. Die KI entscheidet: Muss ich im Internet nachsehen? Wenn ja, wonach?
//    3. Suchen, die besten Webseiten öffnen und lesen (+ Links aus der Frage)
//    4. Die passendsten Textstellen auswählen (auch aus deinen Dateien)
//    5. Antwort schreiben und mit [1], [2] … auf die Quellen verweisen
//
//  frage() liefert Ereignisse, die app.js anzeigt:
//    { typ: "laden", anteil }               Download-Fortschritt
//    { typ: "status", text }                kurzer Hinweis
//    { typ: "schritt", art, text, url }     suche | lesen | datei
//    { typ: "quellen", liste }              nummerierte Quellen
//    { typ: "text", text }                  ein Stück der Antwort

import * as motor from "./motor.js";
import { suche, lies } from "./netz.js";
import { MAX_ANTWORT, MAX_QUELLENTEXT, MAX_SEITEN, systemPrompt } from "./einstellungen.js";

// ---------- Hilfen für die Textauswahl ----------
const STOPP = new Set(("der die das und oder aber ist sind war waren ein eine einer eines einem einen wie was wer wo wann " +
  "warum welche welcher welches mit von zu im in am an auf für aus bei nach über unter nicht auch noch nur sich mir mich " +
  "dir dich ich du er sie es wir ihr man kann können hat haben wird werden the a an and or of to in on at for is are was " +
  "were be by with from that this what who how why when which bitte erkläre erklär sag sage mal gibt gib zum zur dem den " +
  "des mehr viel sehr dass etwas einfach").split(" "));

const woerter = (t) => (t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOPP.has(w));

function zerteile(text, laenge = 700) {
  const stuecke = [];
  let aktuell = "";
  for (const absatz of text.split(/\n\s*\n|\n(?=#)/).map((a) => a.trim()).filter(Boolean)) {
    if ((aktuell + absatz).length > laenge && aktuell) { stuecke.push(aktuell); aktuell = ""; }
    if (absatz.length > laenge * 1.5) {
      for (let i = 0; i < absatz.length; i += laenge) stuecke.push(absatz.slice(i, i + laenge));
    } else aktuell += (aktuell ? "\n" : "") + absatz;
  }
  if (aktuell) stuecke.push(aktuell);
  return stuecke;
}

function bewerte(stueck, frageWoerter) {
  const w = new Set(woerter(stueck));
  let punkte = 0;
  for (const fw of frageWoerter) {
    if (w.has(fw)) punkte += 2;
    else if (fw.length > 5 && [...w].some((x) => x.startsWith(fw.slice(0, 5)))) punkte += 1;
  }
  return punkte;
}

// ---------- Schritt 2: Braucht es eine Suche? Wonach? ----------
async function planeSuche(frage, vorher, dateinamen) {
  const text = await motor.frageKurz([
    {
      role: "system",
      content: "Entscheide, ob für die Frage eine Internetsuche nötig ist, und gib Suchbegriffe aus.\n" +
        "Antworte NUR mit 1 bis 2 Zeilen, jede Zeile ist eine Suchanfrage wie bei Google (3 bis 6 Wörter).\n" +
        "Bei Fakten, Personen, Orten, Produkten, Preisen, Nachrichten, Zahlen, Ereignissen: IMMER suchen.\n" +
        "Nur bei Begrüßung, Smalltalk, Rechnen, Übersetzen, kreativem Schreiben oder Fragen nur zu angehängten Dateien antworte genau: KEINE",
    },
    {
      role: "user",
      content: (vorher ? `Vorherige Frage: ${vorher}\n` : "") +
        (dateinamen.length ? `Angehängt: ${dateinamen.join(", ")}\n` : "") + `Frage: ${frage}`,
    },
  ], 48);

  if (/^\W*KEINE/i.test(text)) return [];
  const zeilen = text.split("\n")
    .map((z) => z.replace(/^[\s\-*•\d.)"„:]+|["“]+$/g, "").replace(/^(suche|suchanfrage)\s*:\s*/i, "").trim())
    .filter((z) => z.length > 2 && z.length < 100 && !/^KEINE$/i.test(z));
  return zeilen.length ? zeilen.slice(0, 2) : [woerter(frage).slice(0, 6).join(" ")].filter(Boolean);
}

// ---------- Die Hauptfunktion ----------
export async function* frage({ modell, verlauf, dateien = [], bilder = [], websuche = true }) {
  const frageText = verlauf[verlauf.length - 1].text;
  const vorher = verlauf.filter((m) => m.rolle === "nutzer").slice(-2, -1)[0]?.text || "";

  // 1. Modell laden – Fortschritt nach außen geben
  const meldungen = [];
  let fertig = false;
  const laden = motor.lade(modell, (anteil, text) => meldungen.push({ anteil, text })).finally(() => (fertig = true));
  while (!fertig) {
    while (meldungen.length) yield { typ: "laden", ...meldungen.shift() };
    await new Promise((r) => setTimeout(r, 100));
  }
  await laden;
  yield { typ: "laden", anteil: 1 };

  const kandidaten = [];   // { titel, url, ort, text, datei }

  // 2. + 3. Im Internet suchen und lesen
  const linksInFrage = frageText.match(/https?:\/\/[^\s)]+/g) || [];
  if (websuche || linksInFrage.length) {
    const zuLesen = [...linksInFrage];

    if (websuche) {
      yield { typ: "status", text: "Überlegt …" };
      const begriffe = linksInFrage.length && woerter(frageText.replace(/https?:\/\/\S+/g, "")).length < 3
        ? [] : await planeSuche(frageText, vorher, dateien.map((d) => d.name));

      for (const begriff of begriffe) {
        yield { typ: "schritt", art: "suche", text: begriff };
        yield { typ: "status", text: "Sucht im Internet …" };
        const treffer = await suche(begriff).catch(() => []);
        // Treffer nach Passung sortieren und die besten merken
        const fw = woerter(frageText + " " + begriff);
        treffer
          .map((t, i) => ({ ...t, punkte: bewerte(t.titel + " " + t.auszug, fw) - i * 0.3 }))
          .sort((a, b) => b.punkte - a.punkte)
          .slice(0, 3)
          .forEach((t) => { if (!zuLesen.includes(t.url)) zuLesen.push(t.url); });
      }
    }

    // Seiten gleichzeitig lesen
    const seiten = zuLesen.slice(0, MAX_SEITEN + linksInFrage.length);
    for (const url of seiten) yield { typ: "schritt", art: "lesen", text: domain(url), url };
    yield { typ: "status", text: `Liest ${seiten.length} ${seiten.length === 1 ? "Seite" : "Seiten"} …` };
    const gelesen = await Promise.allSettled(seiten.map((url) => lies(url)));
    gelesen.forEach((g, i) => {
      if (g.status !== "fulfilled" || !g.value.text) return;
      const eigenerLink = i < linksInFrage.length;
      for (const stueck of zerteile(g.value.text)) {
        kandidaten.push({ titel: g.value.titel, url: seiten[i], text: stueck, bonus: eigenerLink ? 3 : 0 });
      }
    });
  }

  // Dateien des Nutzers
  for (const datei of dateien) {
    yield { typ: "schritt", art: "datei", text: datei.name };
    for (const teil of datei.teile) {
      for (const stueck of zerteile(teil.text)) {
        kandidaten.push({ titel: datei.name, ort: teil.ort, text: stueck, datei: true, bonus: 1 });
      }
    }
  }

  // 4. Die passendsten Textstellen auswählen
  const fw = woerter(frageText + " " + vorher);
  kandidaten.forEach((k, i) => { k.punkte = bewerte(k.titel + " " + k.text, fw) + (k.bonus || 0) - i * 0.0001; });
  const ausgewaehlt = [];
  let laenge = 0;
  for (const k of [...kandidaten].sort((a, b) => b.punkte - a.punkte)) {
    if (k.punkte < 1 && !k.datei && !k.bonus) continue;
    if (laenge + k.text.length > MAX_QUELLENTEXT) continue;
    ausgewaehlt.push(k);
    laenge += k.text.length;
  }
  // in Lesereihenfolge zurück, damit zusammenhängender Text zusammenbleibt
  ausgewaehlt.sort((a, b) => kandidaten.indexOf(a) - kandidaten.indexOf(b));

  const quellen = [];
  for (const k of ausgewaehlt) {
    const schluessel = k.url || `${k.titel}|${k.ort}`;
    let q = quellen.find((x) => x.schluessel === schluessel);
    if (!q) {
      q = { schluessel, nr: quellen.length + 1, titel: k.titel + (k.ort ? ` · ${k.ort}` : ""), url: k.url || "", datei: !!k.datei, stellen: [] };
      quellen.push(q);
    }
    q.stellen.push(k.text);
  }
  yield { typ: "quellen", liste: quellen.map(({ nr, titel, url, datei, stellen }) => ({ nr, titel, url, datei, stellen })) };

  // 5. Antwort schreiben
  yield { typ: "status", text: "Schreibt …" };
  const quellenText = quellen.length
    ? "\n\nQUELLEN:\n" + quellen.map((q) => `[${q.nr}] ${q.titel}\n${q.stellen.join("\n…\n")}`).join("\n\n")
    : websuche ? "\n\n(Es wurden keine passenden Quellen gefunden. Antworte aus deinem Wissen und sag kurz dazu, dass du es nicht im Internet prüfen konntest.)" : "";

  const nachrichten = [{ role: "system", content: systemPrompt() + quellenText }];
  for (const m of verlauf.slice(-5, -1)) {
    nachrichten.push({ role: m.rolle === "nutzer" ? "user" : "assistant", content: m.text.slice(0, 800) });
  }
  nachrichten.push(modell.sehen && bilder.length
    ? { role: "user", content: [{ type: "text", text: frageText }, { type: "image_url", image_url: { url: bilder[0] } }] }
    : { role: "user", content: frageText });

  for await (const stueck of motor.schreibe({ nachrichten, maxTokens: MAX_ANTWORT })) {
    yield { typ: "text", text: stueck };
  }
}

export function stoppe() {
  motor.stoppe();
}

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
