// ============================================================
//  suche.js  –  Websuche ohne KI-Dienst
// ============================================================
//
//  Bearing fragt Wikipedia direkt aus dem Browser ab (kostenlos, ohne Schlüssel).
//  Jede Suchquelle ist eine Funktion, die eine Liste zurückgibt:
//     [{ titel: "...", url: "https://...", text: "...", herkunft: "Wikipedia" }, ...]
//
//  Eigene Quelle hinzufügen: Funktion schreiben und unten in QUELLEN eintragen.
//  Wichtig: Die Seite muss Abfragen aus dem Browser erlauben ("CORS").

import { WIKIPEDIA_SPRACHEN } from "./einstellungen.js";

async function wikipedia(anfrage, sprache) {
  const basis = `https://${sprache}.wikipedia.org/w/api.php?format=json&origin=*&action=query`;

  // 1. Suchen + kurze Einleitung der besten Treffer
  const such = await fetch(`${basis}&generator=search&gsrsearch=${encodeURIComponent(anfrage)}` +
    `&gsrlimit=3&prop=extracts|info&inprop=url&explaintext=1&exintro=1`).then((r) => r.json());
  const seiten = Object.values(such.query?.pages || {}).sort((a, b) => a.index - b.index);
  if (!seiten.length) return [];

  // 2. Vom besten Treffer den ganzen Artikel laden
  const beste = seiten[0];
  const voll = await fetch(`${basis}&prop=extracts&explaintext=1&pageids=${beste.pageid}`).then((r) => r.json());
  const volltext = voll.query?.pages?.[beste.pageid]?.extract;

  return seiten.map((s) => ({
    titel: `${s.title} – Wikipedia`,
    url: s.fullurl,
    text: (s === beste && volltext ? volltext : s.extract || "").slice(0, 30000),
    herkunft: `Wikipedia (${sprache})`,
  }));
}

// Alle Suchquellen, die Bearing benutzt
const QUELLEN = WIKIPEDIA_SPRACHEN.map((sprache) => (anfrage) => wikipedia(anfrage, sprache));

export async function sucheImWeb(anfrage) {
  const ergebnisse = await Promise.allSettled(QUELLEN.map((quelle) => quelle(anfrage)));
  return ergebnisse.flatMap((e) => (e.status === "fulfilled" ? e.value : []));
}
