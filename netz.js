// ============================================================
//  netz.js  –  Im Internet suchen und Webseiten lesen
// ============================================================
//
//  Browser dürfen fremde Webseiten aus Sicherheitsgründen nicht direkt
//  auslesen. Deshalb holt ein "Leser" die Seite ab und gibt den Text zurück:
//
//    1. deine eigene Brücke (Ordner bruecke/, kostenlos bei Cloudflare) – falls eingetragen
//    2. sonst der kostenlose Leser von Jina (r.jina.ai, ohne Anmeldung)
//    + Wikipedia, die das direkte Abfragen erlaubt
//
//  Zwei Funktionen:
//    suche(anfrage)  -> [{ titel, url, auszug }]
//    lies(url)       -> { titel, url, text }

import { BRUECKE } from "./einstellungen.js";

export function brueckenAdresse() {
  return (localStorage.getItem("bearing.bruecke") || BRUECKE || "").replace(/\/+$/, "");
}

const JINA = "https://r.jina.ai/";

async function holeText(url, ms = 20000) {
  const strg = new AbortController();
  const zeit = setTimeout(() => strg.abort(), ms);
  try {
    const antwort = await fetch(url, { signal: strg.signal });
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    return await antwort.text();
  } finally {
    clearTimeout(zeit);
  }
}

// ------------------------------------------------------------
// SUCHEN
// ------------------------------------------------------------
export async function suche(anfrage) {
  const bruecke = brueckenAdresse();
  const wege = [wikipedia(anfrage, "de"), wikipedia(anfrage, "en")];
  wege.unshift(bruecke ? sucheUeberBruecke(bruecke, anfrage) : sucheUeberJina(anfrage));

  const ergebnisse = await Promise.allSettled(wege);
  const alle = ergebnisse.flatMap((e) => (e.status === "fulfilled" ? e.value : []));

  // doppelte Adressen entfernen
  const gesehen = new Set();
  return alle.filter((t) => {
    const schluessel = t.url.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (gesehen.has(schluessel)) return false;
    gesehen.add(schluessel);
    return true;
  });
}

async function sucheUeberBruecke(bruecke, anfrage) {
  const daten = JSON.parse(await holeText(`${bruecke}/suche?q=${encodeURIComponent(anfrage)}`));
  return daten.ergebnisse || [];
}

// Liest die Ergebnisseite von DuckDuckGo (bzw. Bing als Ersatz) über den Jina-Leser
async function sucheUeberJina(anfrage) {
  const q = encodeURIComponent(anfrage);
  try {
    const text = await holeText(`${JINA}https://html.duckduckgo.com/html/?q=${q}`);
    const treffer = linksAusMarkdown(text)
      .map((l) => ({ ...l, url: ausDuckDuckGo(l.url) }))
      .filter((l) => l.url && !/duckduckgo\.com/.test(l.url));
    if (treffer.length) return zusammenfassen(treffer).slice(0, 8);
  } catch {}
  const text = await holeText(`${JINA}https://www.bing.com/search?q=${q}`);
  const treffer = linksAusMarkdown(text)
    .map((l) => ({ ...l, url: ausBing(l.url) }))
    .filter((l) => l.url && !/(bing|microsoft|msn|live)\.(com|net)/.test(l.url));
  return zusammenfassen(treffer).slice(0, 8);
}

function linksAusMarkdown(md) {
  return [...md.matchAll(/\[([^\]\n]{3,200})\]\((https?:\/\/[^)\s]+)\)/g)]
    .map((m) => ({ text: m[1].replace(/[*_#`]/g, "").trim(), url: m[2] }))
    .filter((l) => !/^!\[|^Image/.test(l.text));
}

function ausDuckDuckGo(url) {
  const m = url.match(/[?&]uddg=([^&]+)/);
  if (m) return decodeURIComponent(m[1]);
  return /duckduckgo\.com/.test(url) ? null : url;
}

function ausBing(url) {
  const m = url.match(/[?&]u=a1([^&]+)/);
  if (m) {
    try { return atob(m[1].replace(/-/g, "+").replace(/_/g, "/")); } catch { return null; }
  }
  return url;
}

// Titel + Auszug derselben Adresse zusammenführen
function zusammenfassen(links) {
  const nachUrl = new Map();
  for (const l of links) {
    const t = nachUrl.get(l.url) || { titel: "", url: l.url, auszug: "" };
    if (!t.titel) t.titel = l.text;
    else if (l.text.length > t.auszug.length && l.text !== t.titel) t.auszug = l.text;
    nachUrl.set(l.url, t);
  }
  return [...nachUrl.values()];
}

async function wikipedia(anfrage, sprache) {
  const basis = `https://${sprache}.wikipedia.org/w/api.php?format=json&origin=*&action=query`;
  const daten = await fetch(`${basis}&list=search&srlimit=2&srsearch=${encodeURIComponent(anfrage)}`).then((r) => r.json());
  return (daten.query?.search || []).map((s) => ({
    titel: `${s.title} – Wikipedia`,
    url: `https://${sprache}.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, "_"))}`,
    auszug: s.snippet.replace(/<[^>]+>/g, ""),
  }));
}

// ------------------------------------------------------------
// LESEN
// ------------------------------------------------------------
export async function lies(url) {
  const wiki = url.match(/^https:\/\/(\w+)\.wikipedia\.org\/wiki\/([^#?]+)/);
  if (wiki) return liesWikipedia(wiki[1], decodeURIComponent(wiki[2]), url);

  const bruecke = brueckenAdresse();
  if (bruecke) {
    const daten = JSON.parse(await holeText(`${bruecke}/lies?url=${encodeURIComponent(url)}`));
    return { titel: daten.titel || url, url, text: daten.text || "" };
  }

  const roh = await holeText(JINA + url);
  const titel = roh.match(/^Title:\s*(.+)$/m)?.[1]?.trim() || url;
  const inhalt = roh.split(/^Markdown Content:\s*$/m)[1] ?? roh;
  return { titel, url, text: saeubern(inhalt) };
}

async function liesWikipedia(sprache, titel, url) {
  const daten = await fetch(`https://${sprache}.wikipedia.org/w/api.php?format=json&origin=*&action=query` +
    `&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(titel)}`).then((r) => r.json());
  const seite = Object.values(daten.query?.pages || {})[0];
  return { titel: `${seite?.title || titel} – Wikipedia`, url, text: (seite?.extract || "").slice(0, 40000) };
}

// Markdown von Bildern, Links und Navigations-Resten befreien
function saeubern(md) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split("\n")
    .map((z) => z.trim())
    .filter((z) => z.length > 25 || /^#{1,4}\s/.test(z) || /^[-*]\s.{10,}/.test(z))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, 40000);
}

// Für die Einstellungen: funktioniert die Brücke?
export async function testeBruecke(adresse) {
  const daten = JSON.parse(await holeText(`${adresse.replace(/\/+$/, "")}/suche?q=wikipedia`, 15000));
  return Array.isArray(daten.ergebnisse);
}
