// ============================================================
//  app.js  –  Alles, was auf dem Bildschirm passiert
// ============================================================
//
//  Aufbau dieser Datei:
//    1. Zustand        – welche Unterhaltungen es gibt (gespeichert im Browser)
//    2. Modelle        – Auswahl oben links, Download-Status
//    3. Seitenleiste   – Liste der Unterhaltungen
//    4. Nachrichten    – Anzeigen von Fragen & Antworten
//    5. Markdown       – Text hübsch formatieren
//    6. Animation      – jeder Buchstabe blendet schnell ein
//    7. Anhänge        – Bilder & PDFs hochladen
//    8. Fragen         – Frage an die KI (ki.js) geben & Antwort anzeigen
//    9. Kleinkram      – Tastenkürzel, Design, Export …

import { MODELLE, STANDARD_MODELL } from "./einstellungen.js";
import * as ki from "./ki.js";
import { leseDatei } from "./dateien.js";

const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------
// 1. ZUSTAND
// ------------------------------------------------------------
const SPEICHER = "bearing.chats.v2";
let chats = JSON.parse(localStorage.getItem(SPEICHER) || "[]");
let aktiveId = null;
let laufend = null;              // { abgebrochen, nachricht }
const ui = new WeakMap();        // Nachricht -> ihre HTML-Elemente

function speichern() {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(chats));
  } catch {
    toast("Speicher voll – lösche alte Unterhaltungen");
  }
}

function aktiverChat() {
  return chats.find((c) => c.id === aktiveId) || null;
}

function neueId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ------------------------------------------------------------
// 2. MODELLE
// ------------------------------------------------------------
let modellId = localStorage.getItem("bearing.modell");
if (!MODELLE.some((m) => m.id === modellId)) modellId = STANDARD_MODELL;
const modell = () => MODELLE.find((m) => m.id === modellId);
const gespeichert = {};          // Modell-ID -> schon heruntergeladen?
let geraet = { ok: true };

async function modelleZeichnen() {
  $("#modell-name").textContent = modell().name;
  $("#modell-menue").innerHTML = MODELLE.map((m) => `
    <div class="modell-option ${m.id === modellId ? "gewaehlt" : ""}" data-id="${m.id}">
      <span class="modell-info"><strong>${esc(m.name)}</strong><small>${esc(m.beschreibung)}</small>
        <small class="modell-status">${gespeichert[m.id] ? "✓ Gespeichert" : "Wird beim ersten Mal geladen"} · ~${String(m.speicherGB).replace(".", ",")} GB</small>
      </span>
      ${gespeichert[m.id] ? `<button class="modell-loeschen" data-loeschen="${m.id}" title="Vom Gerät löschen">${ICON.muell}</button>` : ""}
      <svg class="haken" viewBox="0 0 24 24"><path d="M5 12l5 5 9-11"/></svg>
    </div>`).join("") +
    `<p class="modell-hinweis">Alle Modelle laufen komplett auf deinem Gerät – ohne Server, ohne KI-Dienst.</p>`;
  $("#websuche-text").textContent = websuche ? "Wikipedia-Suche an" : "Websuche aus";
  $("#websuche").classList.toggle("aus", !websuche);
}

async function speicherStatusLaden() {
  for (const m of MODELLE) gespeichert[m.id] = await ki.istGespeichert(m);
  modelleZeichnen();
}

$("#modell-knopf").onclick = (e) => {
  e.stopPropagation();
  $("#modell-wahl").classList.toggle("offen");
};
$("#modell-menue").onclick = async (e) => {
  e.stopPropagation();
  const loeschen = e.target.closest("[data-loeschen]");
  if (loeschen) {
    const m = MODELLE.find((x) => x.id === loeschen.dataset.loeschen);
    if (laufend || !confirm(`${m.name} vom Gerät löschen? Beim nächsten Mal wird es neu heruntergeladen.`)) return;
    await ki.loescheModell(m);
    gespeichert[m.id] = false;
    modelleZeichnen();
    toast(`${m.name} gelöscht`);
    return;
  }
  const option = e.target.closest(".modell-option");
  if (!option) return;
  modellId = option.dataset.id;
  localStorage.setItem("bearing.modell", modellId);
  modelleZeichnen();
  $("#modell-wahl").classList.remove("offen");
  toast(`Modell: ${modell().name}`);
};
document.addEventListener("click", () => $("#modell-wahl").classList.remove("offen"));

// Websuche an/aus
let websuche = localStorage.getItem("bearing.websuche") !== "aus";
$("#websuche").onclick = () => {
  websuche = !websuche;
  localStorage.setItem("bearing.websuche", websuche ? "an" : "aus");
  modelleZeichnen();
};

// ------------------------------------------------------------
// 3. SEITENLEISTE
// ------------------------------------------------------------
const ICON = {
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/></svg>',
  stift: '<svg viewBox="0 0 24 24"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  muell: '<svg viewBox="0 0 24 24"><path d="M4 7h16M5 7l1 13h12l1-13M9 7V4h6v3"/></svg>',
  kopie: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  neu: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  haken: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-11"/></svg>',
  suche: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  seite: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h4"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><text x="12" y="17" font-size="5.5" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">PDF</text></svg>',
  bild: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  runter: '<svg viewBox="0 0 24 24" class="pfeil"><path d="M7 10l5 5 5-5"/></svg>',
  zu: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function listeZeichnen() {
  const filter = $("#chat-suche").value.trim().toLowerCase();
  const liste = chats
    .filter((c) => !filter || c.titel.toLowerCase().includes(filter) ||
      c.nachrichten.some((n) => n.text.toLowerCase().includes(filter)))
    .sort((a, b) => (b.angepinnt - a.angepinnt) || (b.geaendert - a.geaendert));

  if (!liste.length) {
    $("#chat-liste").innerHTML = `<div class="leer-liste">${filter ? "Nichts gefunden." : "Noch keine Unterhaltungen."}</div>`;
    return;
  }

  const heute = new Date().setHours(0, 0, 0, 0);
  const gruppeVon = (c) => {
    if (c.angepinnt) return "Angepinnt";
    if (c.geaendert >= heute) return "Heute";
    if (c.geaendert >= heute - 864e5) return "Gestern";
    if (c.geaendert >= heute - 7 * 864e5) return "Letzte 7 Tage";
    return "Älter";
  };

  let html = "", letzteGruppe = "";
  for (const c of liste) {
    const g = gruppeVon(c);
    if (g !== letzteGruppe) { html += `<div class="gruppe">${g}</div>`; letzteGruppe = g; }
    html += `
      <div class="chat-eintrag ${c.id === aktiveId ? "aktiv" : ""}" data-id="${c.id}">
        ${c.angepinnt ? ICON.pin.replace("<svg", '<svg class="pin"') : ""}
        <span class="titel">${esc(c.titel)}</span>
        <span class="aktionen">
          <button data-aktion="pin" title="${c.angepinnt ? "Lösen" : "Anpinnen"}">${ICON.pin}</button>
          <button data-aktion="umbenennen" title="Umbenennen">${ICON.stift}</button>
          <button data-aktion="loeschen" title="Löschen">${ICON.muell}</button>
        </span>
      </div>`;
  }
  $("#chat-liste").innerHTML = html;
}

$("#chat-liste").onclick = (e) => {
  const eintrag = e.target.closest(".chat-eintrag");
  if (!eintrag) return;
  const chat = chats.find((c) => c.id === eintrag.dataset.id);
  const aktion = e.target.closest("button")?.dataset.aktion;

  if (aktion === "pin") {
    chat.angepinnt = !chat.angepinnt;
    speichern(); listeZeichnen();
  } else if (aktion === "umbenennen") {
    umbenennen(eintrag, chat);
  } else if (aktion === "loeschen") {
    if (laufend && chat.nachrichten.includes(laufend.nachricht)) abbrechen();
    chats = chats.filter((c) => c !== chat);
    speichern();
    if (aktiveId === chat.id) neuerChat(); else listeZeichnen();
    toast("Unterhaltung gelöscht");
  } else if (!eintrag.querySelector("input")) {
    oeffneChat(chat.id);
    seitenleiste(false);
  }
};
$("#chat-liste").ondblclick = (e) => {
  const eintrag = e.target.closest(".chat-eintrag");
  if (eintrag) umbenennen(eintrag, chats.find((c) => c.id === eintrag.dataset.id));
};

function umbenennen(eintrag, chat) {
  const titel = eintrag.querySelector(".titel");
  const feld = document.createElement("input");
  feld.className = "titel-input";
  feld.value = chat.titel;
  titel.replaceWith(feld);
  feld.focus(); feld.select();
  const fertig = () => {
    chat.titel = feld.value.trim() || chat.titel;
    speichern(); listeZeichnen();
  };
  feld.onblur = fertig;
  feld.onkeydown = (e) => {
    if (e.key === "Enter") feld.blur();
    if (e.key === "Escape") { feld.value = chat.titel; feld.blur(); }
  };
}

$("#chat-suche").oninput = listeZeichnen;

function neuerChat() {
  aktiveId = null;
  anhaenge = [];
  anhaengeZeichnen();
  $("#nachrichten").innerHTML = "";
  $("#start").classList.remove("versteckt");
  listeZeichnen();
  eingabe.focus();
}

function oeffneChat(id) {
  aktiveId = id;
  const chat = aktiverChat();
  $("#start").classList.add("versteckt");
  $("#nachrichten").innerHTML = "";
  chat.nachrichten.forEach((n) => $("#nachrichten").append(baueNachricht(n)));
  listeZeichnen();
  nachUntenScrollen(true);
}

$("#neuer-chat").onclick = () => { neuerChat(); seitenleiste(false); };
$("#neuer-chat-oben").onclick = neuerChat;

function seitenleiste(auf) { $("#seitenleiste").classList.toggle("offen", auf); }
$("#seitenleiste-auf").onclick = () => seitenleiste(true);
$("#seitenleiste-zu").onclick = () => seitenleiste(false);
$("#abdunkler").onclick = () => seitenleiste(false);

// ------------------------------------------------------------
// 4. NACHRICHTEN ANZEIGEN
// ------------------------------------------------------------
function anhangHtml(a) {
  return a.vorschau
    ? `<span class="anhang bild-anhang"><img src="${a.vorschau}" alt=""><span>${esc(a.name)}</span></span>`
    : `<span class="anhang">${a.art === "pdf" ? ICON.pdf : ICON.seite}<span>${esc(a.name)}</span></span>`;
}

function baueNachricht(n) {
  const el = document.createElement("div");
  el.className = `nachricht ${n.rolle}`;

  if (n.rolle === "nutzer") {
    el.innerHTML = `${n.anhaenge?.length ? `<div class="anhaenge-zeile">${n.anhaenge.map(anhangHtml).join("")}</div>` : ""}<div class="nutzer-blase"></div>`;
    el.querySelector(".nutzer-blase").textContent = n.text;
    el.querySelector(".nutzer-blase").ondblclick = () => bearbeiten(n);
    return el;
  }

  el.innerHTML = `
    <div class="bearing-kopf"><img src="icon.svg" alt=""><span class="name">Bearing</span><span class="status"></span></div>
    <div class="laden"><div class="laden-text"></div><div class="laden-balken"><div></div></div></div>
    <div class="recherche"><button class="recherche-kopf"><span class="punkt"></span><span class="recherche-text"></span>${ICON.runter}</button><div class="recherche-inhalt"></div></div>
    <div class="antwort"></div>
    <div class="quellen-platz"></div>
    <div class="fehler-platz"></div>
    <div class="nachricht-aktionen">
      <button data-aktion="kopieren">${ICON.kopie}Kopieren</button>
      <button data-aktion="neu">${ICON.neu}Neu generieren</button>
    </div>`;

  const teile = {
    el,
    status: el.querySelector(".status"),
    laden: el.querySelector(".laden"),
    recherche: el.querySelector(".recherche"),
    rechercheText: el.querySelector(".recherche-text"),
    rechercheInhalt: el.querySelector(".recherche-inhalt"),
    antwort: el.querySelector(".antwort"),
    quellen: el.querySelector(".quellen-platz"),
    fehler: el.querySelector(".fehler-platz"),
    zeiten: [],          // wann welcher Buchstabe erschienen ist (für die Animation)
    letzteZeit: 0,
  };
  ui.set(n, teile);

  teile.recherche.querySelector(".recherche-kopf").onclick = () => teile.recherche.classList.toggle("offen");
  el.querySelector(".nachricht-aktionen").onclick = (e) => {
    const aktion = e.target.closest("button")?.dataset.aktion;
    if (aktion === "kopieren") kopieren(n, e.target.closest("button"));
    if (aktion === "neu") neuGenerieren(n);
  };

  const live = laufend && laufend.nachricht === n;
  zeichneAntwort(n, !live);
  zeichneRecherche(n, live);
  zeichneQuellen(n);
  zeichneStatus(n, live);
  zeichneFehler(n);
  zeichneLaden(n);
  return el;
}

function zeichneStatus(n, live) {
  const t = ui.get(n);
  if (!t) return;
  t.status.textContent = live && !n.text ? (n.status || "Denkt nach …") : "";
  t.el.querySelector(".nachricht-aktionen").style.display = live ? "none" : "";
}

function zeichneLaden(n) {
  const t = ui.get(n);
  if (!t) return;
  const sichtbar = n.laden && n.laden.anteil < 1;
  t.laden.style.display = sichtbar ? "" : "none";
  if (!sichtbar) return;
  const prozent = Math.round(n.laden.anteil * 100);
  const ausSpeicher = /cache/i.test(n.laden.text || "") && gespeichert[modellId];
  t.laden.querySelector(".laden-text").textContent = ausSpeicher
    ? `Startet ${modell().name} … ${prozent} %`
    : `Einmaliger Download von ${modell().name} (danach offline gespeichert) · ${prozent} %`;
  t.laden.querySelector(".laden-balken div").style.width = `${Math.round(n.laden.anteil * 100)}%`;
}

function zeichneRecherche(n, live) {
  const t = ui.get(n);
  if (!t) return;
  const anzahl = (art) => n.schritte.filter((s) => s.art === art).length;
  const suchen = anzahl("suche"), seiten = anzahl("lesen"), dateien = anzahl("datei");
  t.recherche.style.display = n.schritte.length ? "" : "none";
  t.recherche.classList.toggle("laeuft", !!live);
  const teile = [];
  if (suchen) teile.push(`${suchen} ${suchen === 1 ? "Suche" : "Suchen"}`);
  if (seiten) teile.push(`${seiten} ${seiten === 1 ? "Artikel" : "Artikel"} gelesen`);
  if (dateien) teile.push(`${dateien} ${dateien === 1 ? "Datei" : "Dateien"}`);
  t.rechercheText.textContent = (live ? "Recherchiert · " : "Recherche · ") + teile.join(" · ");
  t.rechercheInhalt.innerHTML = n.schritte.map((s) => {
    const icon = s.art === "suche" ? ICON.suche : s.art === "datei" ? ICON.pdf : ICON.seite;
    const text = s.art === "lesen" ? `${s.titel || domain(s.text)}` : s.text;
    return `<div class="schritt">${icon}<span>${esc(text)}</span></div>`;
  }).join("");
}

// Welche Quellen-Nummern kommen im Text vor?
function zitierteNummern(n) {
  return new Set([...n.text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((m) => m[1].split(",").map((x) => +x.trim())));
}

function quellenKarte(q, i) {
  const kopf = q.datei
    ? `${ICON.pdf}<span class="domain">Deine Datei</span>`
    : `<img src="${favicon(q.url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span class="domain">${esc(domain(q.url))}</span>`;
  const inhalt = `<span class="quelle-oben">${kopf}<span class="nr">${q.nr}</span></span><span class="quelle-titel">${esc(q.titel)}</span>`;
  return q.url
    ? `<a class="quelle" href="${esc(q.url)}" target="_blank" rel="noopener" style="animation-delay:${i * 40}ms">${inhalt}</a>`
    : `<div class="quelle" style="animation-delay:${i * 40}ms">${inhalt}</div>`;
}

function zeichneQuellen(n) {
  const t = ui.get(n);
  if (!t) return;
  const live = laufend && laufend.nachricht === n;
  const zitiert = zitierteNummern(n);
  const genutzt = n.quellen.filter((q) => zitiert.has(q.nr));
  const weitere = n.quellen.filter((q) => !zitiert.has(q.nr));
  let html = "";
  if (genutzt.length) {
    html += `<div class="quellen-titel">Quellen</div><div class="quellen-raster">${genutzt.map(quellenKarte).join("")}</div>`;
  }
  if (weitere.length && !live) {
    html += `<details class="weitere"><summary>${weitere.length} ${weitere.length === 1 ? "weitere gelesene Quelle" : "weitere gelesene Quellen"}</summary>
      <div class="quellen-raster klein">${weitere.map(quellenKarte).join("")}</div></details>`;
  }
  t.quellen.innerHTML = html ? `<div class="quellen">${html}</div>` : "";
}

function zeichneFehler(n) {
  const t = ui.get(n);
  if (!t) return;
  t.fehler.innerHTML = n.fehler ? `<div class="fehler-box">${esc(n.fehler)}</div>` : "";
}

// ------------------------------------------------------------
// 5. MARKDOWN  (einfacher, eigener Formatierer)
// ------------------------------------------------------------
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function inline(text, quellen) {
  // Code-Stücke `so` zuerst herausnehmen, damit darin nichts formatiert wird
  return text.split(/(`[^`]*`)/g).map((teil) => {
    if (teil.startsWith("`") && teil.endsWith("`") && teil.length > 1) return `<code>${esc(teil.slice(1, -1))}</code>`;
    let h = esc(teil);
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
    h = h.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Quellen-Nummern [1] oder [1, 2] -> kleine Nummern-Knöpfe
    h = h.replace(/\s?\[(\d+(?:\s*,\s*\d+)*)\]/g, (ganz, nummern) => {
      const knoepfe = nummern.split(",").map((x) => {
        const q = quellen.find((q) => q.nr === +x.trim());
        if (!q) return "";
        return q.url
          ? `<a class="zitat" href="${esc(q.url)}" target="_blank" rel="noopener" title="${esc(q.titel)}">${q.nr}</a>`
          : `<span class="zitat" title="${esc(q.titel)}">${q.nr}</span>`;
      }).join("");
      return knoepfe || ganz;
    });
    return h;
  }).join("");
}

function markdown(text, quellen = []) {
  const zeilen = text.replace(/\r/g, "").split("\n");
  let html = "", i = 0;
  const istListe = (z) => /^\s*([-*+]|\d+[.)])\s+/.test(z);

  while (i < zeilen.length) {
    const z = zeilen[i];

    if (/^```/.test(z)) {                                   // Code-Block
      const code = [];
      i++;
      while (i < zeilen.length && !/^```/.test(zeilen[i])) code.push(zeilen[i++]);
      i++;
      html += `<pre><code>${esc(code.join("\n"))}</code></pre>`;
    } else if (/^#{1,6}\s/.test(z)) {                        // Überschrift
      const stufe = Math.min(z.match(/^#+/)[0].length, 3);
      html += `<h${stufe}>${inline(z.replace(/^#+\s*/, ""), quellen)}</h${stufe}>`;
      i++;
    } else if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(z)) {   // Linie
      html += "<hr>"; i++;
    } else if (/^>\s?/.test(z)) {                            // Zitat-Block
      const teile = [];
      while (i < zeilen.length && /^>\s?/.test(zeilen[i])) teile.push(zeilen[i++].replace(/^>\s?/, ""));
      html += `<blockquote>${inline(teile.join(" "), quellen)}</blockquote>`;
    } else if (/^\|.*\|\s*$/.test(z) && /^\|?[\s:-]+\|/.test(zeilen[i + 1] || "")) {  // Tabelle
      const zellen = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim(), quellen));
      html += "<table><thead><tr>" + zellen(z).map((c) => `<th>${c}</th>`).join("") + "</tr></thead><tbody>";
      i += 2;
      while (i < zeilen.length && /^\|/.test(zeilen[i])) {
        html += "<tr>" + zellen(zeilen[i++]).map((c) => `<td>${c}</td>`).join("") + "</tr>";
      }
      html += "</tbody></table>";
    } else if (istListe(z)) {                                // Liste
      const nummeriert = /^\s*\d/.test(z);
      html += nummeriert ? "<ol>" : "<ul>";
      while (i < zeilen.length && (istListe(zeilen[i]) || (/^\s{2,}\S/.test(zeilen[i]) && !istListe(zeilen[i])))) {
        let punkt = zeilen[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, "");
        while (i < zeilen.length && /^\s{2,}\S/.test(zeilen[i]) && !istListe(zeilen[i])) punkt += " " + zeilen[i++].trim();
        html += `<li>${inline(punkt, quellen)}</li>`;
      }
      html += nummeriert ? "</ol>" : "</ul>";
    } else if (z.trim() === "") {
      i++;
    } else {                                                 // normaler Absatz
      const absatz = [];
      while (i < zeilen.length && zeilen[i].trim() !== "" &&
        !/^(```|#{1,6}\s|>|\|)/.test(zeilen[i]) && !istListe(zeilen[i])) absatz.push(zeilen[i++]);
      html += `<p>${absatz.map((a) => inline(a, quellen)).join("<br>")}</p>`;
    }
  }
  return html;
}

// ------------------------------------------------------------
// 6. ANIMATION  –  jeder Buchstabe: Transparenz 0 -> 1, schnell
// ------------------------------------------------------------
const DAUER = 220;     // so lange dauert das Einblenden eines Buchstabens (ms)
const STAFFEL = 7;     // Abstand zwischen zwei Buchstaben (ms)
const MAX_RUECKSTAU = 180;

function zeichneAntwort(n, statisch) {
  const t = ui.get(n);
  if (!t) return;
  t.antwort.innerHTML = markdown(n.text, n.quellen);
  if (statisch) return;  // alte Nachrichten ohne Animation anzeigen

  // Alle Textstücke durchgehen und jeden Buchstaben, der gerade erst
  // erschienen ist, in ein <span class="b"> packen (= Einblend-Animation).
  const jetzt = performance.now();
  const walker = document.createTreeWalker(t.antwort, NodeFilter.SHOW_TEXT);
  const knoten = [];
  while (walker.nextNode()) knoten.push(walker.currentNode);

  let index = 0;
  for (const k of knoten) {
    const frag = document.createDocumentFragment();
    let puffer = "";
    for (const zeichen of k.nodeValue) {
      let zeit = t.zeiten[index];
      if (zeit === undefined) {
        // neuer Buchstabe: kurz nach dem vorherigen erscheinen lassen
        zeit = Math.max(jetzt, t.letzteZeit + STAFFEL);
        if (zeit - jetzt > MAX_RUECKSTAU) zeit = jetzt + MAX_RUECKSTAU;
        t.zeiten[index] = t.letzteZeit = zeit;
      }
      const alter = jetzt - zeit;
      if (alter >= DAUER) {
        puffer += zeichen;
      } else {
        if (puffer) { frag.append(puffer); puffer = ""; }
        const span = document.createElement("span");
        span.className = "b";
        span.style.animationDelay = `${-alter}ms`;
        span.textContent = zeichen;
        frag.append(span);
      }
      index++;
    }
    if (puffer) frag.append(puffer);
    k.replaceWith(frag);
  }
}

// Nicht bei jedem winzigen Textstück neu zeichnen, sondern max. 1x pro Bildschirm-Frame
let zeichnenGeplant = false;
function planeZeichnen(n) {
  if (zeichnenGeplant) return;
  zeichnenGeplant = true;
  requestAnimationFrame(() => {
    zeichnenGeplant = false;
    const unten = istUnten();
    zeichneAntwort(n, false);
    if (unten) nachUntenScrollen();
  });
}

// ------------------------------------------------------------
// 7. ANHÄNGE  (Bilder & PDFs)
// ------------------------------------------------------------
let anhaenge = [];   // [{ id, name, art, status: "liest" | "fertig" | "fehler", daten }]

$("#anhang-knopf").onclick = () => $("#datei-wahl").click();
$("#datei-wahl").onchange = (e) => {
  dateienHinzufuegen([...e.target.files]);
  e.target.value = "";
};

// Einfügen (z.B. Screenshot) und Ziehen & Ablegen
eingabeBereich().addEventListener("paste", (e) => {
  const dateien = [...e.clipboardData.files];
  if (dateien.length) { e.preventDefault(); dateienHinzufuegen(dateien); }
});
document.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("ziehen"); });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("ziehen"); });
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("ziehen");
  dateienHinzufuegen([...e.dataTransfer.files]);
});

function eingabeBereich() { return $("#eingabe-form"); }

function dateienHinzufuegen(dateien) {
  for (const datei of dateien) {
    if (!(datei.type.startsWith("image/") || datei.type === "application/pdf" || /\.pdf$/i.test(datei.name))) {
      toast(`${datei.name}: nur Bilder & PDFs`);
      continue;
    }
    const anhang = { id: neueId(), name: datei.name, art: datei.type.startsWith("image/") ? "bild" : "pdf", status: "liest", info: "Wird gelesen …" };
    anhaenge.push(anhang);
    anhaengeZeichnen();
    leseDatei(datei, (info) => { anhang.info = info; anhaengeZeichnen(); })
      .then((daten) => { anhang.daten = daten; anhang.status = "fertig"; })
      .catch((fehler) => { anhang.status = "fehler"; anhang.info = fehler.message; toast("Datei konnte nicht gelesen werden"); })
      .finally(() => { anhaengeZeichnen(); knopfAktualisieren(); });
  }
  knopfAktualisieren();
  eingabe.focus();
}

function anhaengeZeichnen() {
  $("#anhaenge").innerHTML = anhaenge.map((a) => `
    <div class="anhang-chip ${a.status}" data-id="${a.id}" title="${esc(a.info || "")}">
      ${a.daten?.vorschau ? `<img src="${a.daten.vorschau}" alt="">` : a.art === "pdf" ? ICON.pdf : ICON.bild}
      <span class="anhang-name"><strong>${esc(a.name)}</strong><small>${esc(
        a.status === "liest" ? a.info : a.status === "fehler" ? "Fehler" : a.art === "pdf" ? `PDF · ${a.daten.seitenzahl} ${a.daten.seitenzahl === 1 ? "Seite" : "Seiten"}` : a.daten.teile.length ? "Bild · Text erkannt" : "Bild")}</small></span>
      <button class="anhang-weg" title="Entfernen">${ICON.zu}</button>
    </div>`).join("");
  $("#anhaenge").style.display = anhaenge.length ? "" : "none";
}

$("#anhaenge").onclick = (e) => {
  const chip = e.target.closest(".anhang-chip");
  if (chip && e.target.closest(".anhang-weg")) {
    anhaenge = anhaenge.filter((a) => a.id !== chip.dataset.id);
    anhaengeZeichnen();
    knopfAktualisieren();
  }
};

// ------------------------------------------------------------
// 8. FRAGEN & ANTWORTEN
// ------------------------------------------------------------
const eingabe = $("#eingabe");
const sendenKnopf = $("#senden");

$("#eingabe-form").onsubmit = (e) => {
  e.preventDefault();
  if (laufend) { abbrechen(); return; }
  const text = eingabe.value.trim();
  if (!text && !anhaenge.length) return;
  if (anhaenge.some((a) => a.status === "liest")) return toast("Dateien werden noch gelesen …");
  frage(text || "Fasse die angehängte Datei zusammen.");
};

eingabe.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("#eingabe-form").requestSubmit();
  }
});
eingabe.addEventListener("input", () => { groesseAnpassen(); knopfAktualisieren(); });

function groesseAnpassen() {
  eingabe.style.height = "auto";
  eingabe.style.height = Math.min(eingabe.scrollHeight, 220) + "px";
}

function knopfAktualisieren() {
  sendenKnopf.classList.toggle("laeuft", !!laufend);
  sendenKnopf.title = laufend ? "Stoppen" : "Senden (Enter)";
  sendenKnopf.disabled = !laufend && (!geraet.ok || (!eingabe.value.trim() && !anhaenge.length) || anhaenge.some((a) => a.status === "liest"));
}

function frage(text) {
  let chat = aktiverChat();
  if (!chat) {
    chat = {
      id: neueId(),
      titel: text.length > 48 ? text.slice(0, 46).trim() + " …" : text,
      erstellt: Date.now(),
      geaendert: Date.now(),
      angepinnt: false,
      nachrichten: [],
      dateien: [],
    };
    chats.push(chat);
    aktiveId = chat.id;
    $("#start").classList.add("versteckt");
  }
  chat.dateien ||= [];

  // Fertig gelesene Anhänge an die Unterhaltung hängen
  const neu = anhaenge.filter((a) => a.status === "fertig").map((a) => a.daten);
  chat.dateien.push(...neu.map(({ name, art, seitenzahl, teile }) => ({ name, art, seitenzahl, teile })));

  const nutzer = {
    rolle: "nutzer",
    text,
    anhaenge: neu.map((d) => ({ name: d.name, art: d.art, vorschau: d.vorschau })),
  };
  chat.nachrichten.push(nutzer);
  $("#nachrichten").append(baueNachricht(nutzer));

  const bilder = neu.filter((d) => d.bild).map((d) => d.bild);
  anhaenge = [];
  anhaengeZeichnen();
  eingabe.value = "";
  groesseAnpassen();
  antwortHolen(chat, bilder);
}

function abbrechen() {
  if (!laufend) return;
  laufend.abgebrochen = true;
  ki.stoppe();
}

async function antwortHolen(chat, bilder = []) {
  const n = { rolle: "bearing", text: "", quellen: [], schritte: [], status: "", fehler: "", laden: null };
  const verlauf = chat.nachrichten
    .filter((m) => m.text.trim())
    .map((m) => ({ rolle: m.rolle, text: m.text }));

  chat.nachrichten.push(n);
  chat.geaendert = Date.now();
  speichern();
  listeZeichnen();

  laufend = { abgebrochen: false, nachricht: n };
  const lauf = laufend;
  knopfAktualisieren();
  if (aktiveId === chat.id) $("#nachrichten").append(baueNachricht(n));
  nachUntenScrollen(true);

  try {
    const ereignisse = ki.frage({ modell: modell(), verlauf, dateien: chat.dateien, bilder, websuche });
    for await (const e of ereignisse) {
      if (lauf.abgebrochen && e.typ !== "text") break;
      verarbeite(n, e);
    }
  } catch (fehler) {
    n.fehler = fehlerText(fehler);
  }

  laufend = null;
  n.laden = null;
  knopfAktualisieren();
  if (!n.text && !n.fehler) n.fehler = "Abgebrochen.";
  chat.geaendert = Date.now();
  speichern();
  speicherStatusLaden();

  const t = ui.get(n);
  if (t && t.el.isConnected) {
    const unten = istUnten();
    zeichneAntwort(n, false);
    zeichneRecherche(n, false);
    zeichneQuellen(n);
    zeichneStatus(n, false);
    zeichneFehler(n);
    zeichneLaden(n);
    if (unten) nachUntenScrollen();
  }
}

function fehlerText(fehler) {
  const text = String(fehler?.message || fehler);
  if (/memory|out of memory|allocation|device.*lost/i.test(text)) {
    return "Zu wenig Arbeitsspeicher für dieses Modell. Wähle oben ein kleineres Modell (z.B. Bearing Mini).";
  }
  if (/fetch|network|Failed to fetch|load failed/i.test(text)) {
    return "Download fehlgeschlagen. Prüfe die Internetverbindung und versuche es erneut.";
  }
  return "Fehler: " + text;
}

// Ein einzelnes Ereignis von der KI verarbeiten
function verarbeite(n, e) {
  switch (e.typ) {
    case "laden":
      n.laden = { anteil: e.anteil, text: e.text };
      n.status = e.anteil < 1 ? "Startet die KI auf deinem Gerät …" : "";
      zeichneLaden(n);
      zeichneStatus(n, true);
      break;
    case "status":
      n.status = e.text;
      zeichneStatus(n, true);
      break;
    case "schritt":
      n.schritte.push({ art: e.art, text: e.text, titel: e.titel });
      zeichneRecherche(n, true);
      break;
    case "quellen":
      n.quellen = e.liste;
      break;
    case "text":
      n.text += e.text;
      zeichneStatus(n, true);
      zeichneQuellen(n);
      planeZeichnen(n);
      break;
  }
}

function neuGenerieren(n) {
  if (laufend) return;
  const chat = aktiverChat();
  const i = chat.nachrichten.indexOf(n);
  chat.nachrichten.splice(i);   // diese Antwort (und alles danach) entfernen
  [...$("#nachrichten").children].slice(i).forEach((el) => el.remove());
  antwortHolen(chat);
}

function bearbeiten(n) {
  if (laufend) return;
  const chat = aktiverChat();
  const i = chat.nachrichten.indexOf(n);
  chat.nachrichten.splice(i);
  speichern();
  oeffneChat(chat.id);
  if (!chat.nachrichten.length) { chats = chats.filter((c) => c !== chat); speichern(); neuerChat(); }
  eingabe.value = n.text;
  groesseAnpassen(); knopfAktualisieren();
  eingabe.focus();
}

// ------------------------------------------------------------
// 9. KLEINKRAM
// ------------------------------------------------------------
function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
function favicon(url) {
  return `https://${new URL(url).hostname}/favicon.ico`;
}

function istUnten() {
  const v = $("#verlauf");
  return v.scrollHeight - v.scrollTop - v.clientHeight < 120;
}
function nachUntenScrollen(sofort) {
  const v = $("#verlauf");
  v.scrollTo({ top: v.scrollHeight, behavior: sofort ? "auto" : "smooth" });
}

function alsMarkdown(n) {
  let text = n.text;
  const zitiert = zitierteNummern(n);
  const genutzt = n.quellen.filter((q) => zitiert.has(q.nr));
  if (genutzt.length) text += "\n\nQuellen:\n" + genutzt.map((q) => `[${q.nr}] ${q.titel}${q.url ? " – " + q.url : ""}`).join("\n");
  return text;
}

async function kopieren(n, knopf) {
  await navigator.clipboard.writeText(alsMarkdown(n));
  const vorher = knopf.innerHTML;
  knopf.innerHTML = ICON.haken + "Kopiert";
  setTimeout(() => (knopf.innerHTML = vorher), 1400);
}

$("#exportieren").onclick = () => {
  const chat = aktiverChat();
  if (!chat) return toast("Keine Unterhaltung geöffnet");
  const md = `# ${chat.titel}\n\n` + chat.nachrichten.map((n) =>
    n.rolle === "nutzer" ? `**Du:** ${n.text}` : `**Bearing:**\n\n${alsMarkdown(n)}`).join("\n\n---\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  link.download = chat.titel.replace(/[^\wäöüß -]/gi, "").slice(0, 40) + ".md";
  link.click();
  toast("Exportiert");
};

$("#alles-loeschen").onclick = () => {
  if (!chats.length || !confirm("Wirklich alle Unterhaltungen löschen?")) return;
  abbrechen();
  chats = [];
  speichern();
  neuerChat();
  toast("Verlauf geleert");
};

// Hell / Dunkel
const thema = localStorage.getItem("bearing.thema") || "dunkel";
document.documentElement.dataset.theme = thema;
$("#thema-wechsel").onclick = () => {
  const neu = document.documentElement.dataset.theme === "dunkel" ? "hell" : "dunkel";
  document.documentElement.dataset.theme = neu;
  localStorage.setItem("bearing.thema", neu);
};

// Tastenkürzel
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); neuerChat(); }
  if (e.key === "Escape") {
    $("#modell-wahl").classList.remove("offen");
    seitenleiste(false);
    if (laufend && document.activeElement === eingabe) abbrechen();
  }
});

let toastTimer;
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("sichtbar");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("sichtbar"), 1800);
}

// Vorschläge auf dem Startbildschirm
const VORSCHLAEGE = [
  ["Erkläre mir", "Wie funktioniert eine Wärmepumpe?"],
  ["Finde heraus", "Wer hat das Penicillin entdeckt?"],
  ["Vergleiche", "Unterschied zwischen Virus und Bakterium"],
  ["Geschichte", "Was geschah beim Fall der Berliner Mauer?"],
];
$("#vorschlaege").innerHTML = VORSCHLAEGE.map(([titel, text], i) =>
  `<button class="vorschlag" style="animation-delay:${120 + i * 60}ms"><strong>${titel}</strong>${text}</button>`).join("");
$("#vorschlaege").onclick = (e) => {
  const v = e.target.closest(".vorschlag");
  if (v && !laufend && geraet.ok) frage(v.lastChild.textContent);
};

// Los geht's
async function start() {
  modelleZeichnen();
  listeZeichnen();
  anhaengeZeichnen();
  knopfAktualisieren();
  eingabe.focus();

  geraet = await ki.pruefeGeraet();
  if (!geraet.ok) {
    $("#geraet-hinweis").textContent = geraet.grund;
    $("#geraet-hinweis").style.display = "";
  }
  knopfAktualisieren();
  speicherStatusLaden();
}
start();
