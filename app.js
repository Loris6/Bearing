// ============================================================
//  app.js  –  Alles, was auf dem Bildschirm passiert
// ============================================================
//
//  Aufbau dieser Datei:
//    1. Zustand        – Unterhaltungen (gespeichert im Browser)
//    2. Gerät & Modell – welche KI läuft hier, Auswahl
//    3. Seitenleiste   – Liste der Unterhaltungen
//    4. Startseite     – Reiter & Vorschlagskarten
//    5. Nachrichten    – Fragen & Antworten anzeigen
//    6. Markdown       – Text formatieren
//    7. Animation      – jeder Buchstabe blendet schnell ein
//    8. Anhänge        – Bilder & PDFs
//    9. Fragen         – Frage an die KI geben, Antwort anzeigen
//   10. Quellen-Panel, Einstellungen, Kleinkram

import { MODELLE, STANDARD } from "./einstellungen.js";
import * as ki from "./ki.js";
import * as motor from "./motor.js";
import { brueckenAdresse, testeBruecke } from "./netz.js";
import { leseDatei } from "./dateien.js";

const $ = (s) => document.querySelector(s);
const app = $("#app");

// ------------------------------------------------------------
// 1. ZUSTAND
// ------------------------------------------------------------
const SPEICHER = "bearing.chats.v3";
let chats = JSON.parse(localStorage.getItem(SPEICHER) || "[]");
let aktiveId = null;
let laufend = null;              // { abgebrochen, nachricht }
const ui = new WeakMap();        // Nachricht -> ihre HTML-Elemente

function speichern() {
  try { localStorage.setItem(SPEICHER, JSON.stringify(chats)); }
  catch { toast("Speicher voll – lösche alte Unterhaltungen"); }
}
const aktiverChat = () => chats.find((c) => c.id === aktiveId) || null;
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ------------------------------------------------------------
// 2. GERÄT & MODELL
// ------------------------------------------------------------
let geraet = { gpu: false };
let modellId = localStorage.getItem("bearing.modell");
let ladeAnteil = null;            // null = nicht am Laden, sonst 0..1
const modell = () => MODELLE.find((m) => m.id === modellId);
const verfuegbar = () => MODELLE.filter((m) => m.motor === (geraet.gpu ? "gpu" : "cpu"));
const gb = (x) => String(x).replace(".", ",") + " GB";

function modellAnzeigen() {
  const m = modell();
  $("#modell-name").textContent = m.name;
  $("#unter-motor").textContent = geraet.gpu ? "Grafikeinheit" : "Prozessor";

  // Karte unten in der Seitenleiste
  $("#geraet-modell").textContent = m.name;
  const punkt = $("#geraet-punkt");
  punkt.className = "geraet-punkt" + (ladeAnteil !== null ? " laedt" : motor.istGespeichert(m) ? " bereit" : "");
  $("#geraet-info").textContent = ladeAnteil !== null
    ? `Lädt … ${Math.round(ladeAnteil * 100)} %`
    : motor.istGespeichert(m) ? `Bereit · ${geraet.gpu ? "Grafikeinheit" : "Prozessor"}` : `Lädt beim ersten Mal (${gb(m.groesseGB)})`;

  // kleines Menü am Eingabefeld
  $("#modell-menue").innerHTML = verfuegbar().map((x) => `
    <button type="button" class="pop-option ${x.id === modellId ? "gewaehlt" : ""}" data-id="${x.id}">
      <span><strong>${esc(x.name)}</strong><small>${esc(x.beschreibung)} · ${gb(x.groesseGB)}</small></span>
      <svg class="haken" viewBox="0 0 24 24"><path d="M5 12l5 5 9-11"/></svg>
    </button>`).join("") +
    `<div class="pop-fuss">Läuft komplett auf deinem Gerät · <button type="button" data-oeffne="modelle">Verwalten</button></div>`;

  // Liste in den Einstellungen
  $("#motor-text").innerHTML = geraet.gpu
    ? "Dein Gerät hat eine <b>Grafikeinheit mit WebGPU</b> – die KI läuft schnell. Jedes Modell wird beim ersten Benutzen einmal geladen und dann auf dem Gerät gespeichert."
    : `Dein Browser hat kein WebGPU (${esc(geraet.grund || "")}). Bearing nutzt deshalb den <b>Prozessor</b> – das funktioniert überall, ist aber langsamer. Mit iOS 26 bzw. aktuellem Chrome geht es schneller.`;
  $("#modell-liste").innerHTML = verfuegbar().map((x) => `
    <div class="modell-zeile ${x.id === modellId ? "gewaehlt" : ""}" data-id="${x.id}">
      <span class="modell-radio"></span>
      <span class="modell-daten"><strong>${esc(x.name)}${x.sehen ? " · sieht Bilder" : ""}</strong><small>${esc(x.beschreibung)} · ${gb(x.groesseGB)}</small></span>
      ${motor.istGespeichert(x)
        ? `<span class="marke-klein ok">Gespeichert</span><button class="modell-loeschen" data-loeschen="${x.id}" title="Vom Gerät löschen">${ICON.muell}</button>`
        : `<span class="marke-klein">Nicht geladen</span>`}
    </div>`).join("");
}

function waehleModell(id) {
  if (laufend) return toast("Bitte warten, bis die Antwort fertig ist");
  modellId = id;
  localStorage.setItem("bearing.modell", id);
  modellAnzeigen();
}

$("#modell-knopf").onclick = (e) => { e.stopPropagation(); $("#modell-wahl").classList.toggle("offen"); };
$("#modell-menue").onclick = (e) => {
  e.stopPropagation();
  if (e.target.closest("[data-oeffne]")) { $("#modell-wahl").classList.remove("offen"); return oeffneEinstellungen("modelle"); }
  const o = e.target.closest(".pop-option");
  if (!o) return;
  waehleModell(o.dataset.id);
  $("#modell-wahl").classList.remove("offen");
  toast(`${modell().name} gewählt`);
};
document.addEventListener("click", () => $("#modell-wahl").classList.remove("offen"));

$("#modell-liste").onclick = async (e) => {
  const loeschen = e.target.closest("[data-loeschen]");
  if (loeschen) {
    e.stopPropagation();
    const m = MODELLE.find((x) => x.id === loeschen.dataset.loeschen);
    if (laufend || !confirm(`${m.name} vom Gerät löschen? (${gb(m.groesseGB)} werden frei)`)) return;
    await motor.loesche(m).catch(() => {});
    modellAnzeigen();
    return toast(`${m.name} gelöscht`);
  }
  const zeile = e.target.closest(".modell-zeile");
  if (zeile) waehleModell(zeile.dataset.id);
};

// Internet an/aus
let websuche = localStorage.getItem("bearing.websuche") !== "aus";
function websucheAnzeigen() {
  $("#websuche").classList.toggle("aktiv", websuche);
  $("#websuche").title = websuche ? "Internet an – Bearing sucht und liest Webseiten" : "Internet aus";
}
$("#websuche").onclick = () => {
  websuche = !websuche;
  localStorage.setItem("bearing.websuche", websuche ? "an" : "aus");
  websucheAnzeigen();
  toast(websuche ? "Internet an" : "Internet aus");
};

// ------------------------------------------------------------
// 3. SEITENLEISTE
// ------------------------------------------------------------
const ICON = {
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/></svg>',
  stift: '<svg viewBox="0 0 24 24"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  muell: '<svg viewBox="0 0 24 24"><path d="M4 7h16M5.5 7l1 12.5h11l1-12.5M9 7V4h6v3"/></svg>',
  kopie: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  neu: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  haken: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-11"/></svg>',
  suche: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
  seite: '<svg viewBox="0 0 24 24"><path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9.5 12.5h5M9.5 16h3.5"/></svg>',
  welt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/></svg>',
  quellen: '<svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10l2 2v13.5L10 18H5.5A1.5 1.5 0 0 1 4 16.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H14l-2 2v13.5l2-1.5h4.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg>',
  zu: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function listeZeichnen() {
  const filter = $("#chat-suche").value.trim().toLowerCase();
  const liste = chats
    .filter((c) => !filter || c.titel.toLowerCase().includes(filter) || c.nachrichten.some((n) => n.text.toLowerCase().includes(filter)))
    .sort((a, b) => (b.angepinnt - a.angepinnt) || (b.geaendert - a.geaendert));

  $("#chat-liste").innerHTML = liste.length ? liste.map((c) => `
    <div class="chat-eintrag ${c.id === aktiveId ? "aktiv" : ""}" data-id="${c.id}">
      ${c.angepinnt ? ICON.pin.replace("<svg", '<svg class="pin"') : ""}
      <span class="titel">${esc(c.titel)}</span>
      <span class="aktionen">
        <button data-aktion="pin" title="${c.angepinnt ? "Lösen" : "Anpinnen"}">${ICON.pin}</button>
        <button data-aktion="umbenennen" title="Umbenennen">${ICON.stift}</button>
        <button data-aktion="loeschen" title="Löschen">${ICON.muell}</button>
      </span>
    </div>`).join("") : `<div class="leer-liste">${filter ? "Nichts gefunden." : "Noch keine Unterhaltungen."}</div>`;
}

$("#chat-liste").onclick = (e) => {
  const eintrag = e.target.closest(".chat-eintrag");
  if (!eintrag) return;
  const chat = chats.find((c) => c.id === eintrag.dataset.id);
  const aktion = e.target.closest("button")?.dataset.aktion;
  if (aktion === "pin") { chat.angepinnt = !chat.angepinnt; speichern(); listeZeichnen(); }
  else if (aktion === "umbenennen") umbenennen(eintrag, chat);
  else if (aktion === "loeschen") {
    if (laufend && chat.nachrichten.includes(laufend.nachricht)) abbrechen();
    chats = chats.filter((c) => c !== chat);
    speichern();
    if (aktiveId === chat.id) neuerChat(); else listeZeichnen();
    toast("Unterhaltung gelöscht");
  } else if (!eintrag.querySelector("input")) { oeffneChat(chat.id); leisteMobil(false); }
};
$("#chat-liste").ondblclick = (e) => {
  const eintrag = e.target.closest(".chat-eintrag");
  if (eintrag) umbenennen(eintrag, chats.find((c) => c.id === eintrag.dataset.id));
};

function umbenennen(eintrag, chat) {
  const feld = document.createElement("input");
  feld.className = "titel-input";
  feld.value = chat.titel;
  eintrag.querySelector(".titel").replaceWith(feld);
  feld.focus(); feld.select();
  feld.onblur = () => { chat.titel = feld.value.trim() || chat.titel; speichern(); listeZeichnen(); kopfZeichnen(); };
  feld.onkeydown = (e) => { if (e.key === "Enter") feld.blur(); if (e.key === "Escape") { feld.value = chat.titel; feld.blur(); } };
}

$("#chat-suche").oninput = listeZeichnen;
$("#suchfeld").hidden = true;
$("#menue-suche").onclick = () => {
  $("#suchfeld").hidden = !$("#suchfeld").hidden;
  $("#menue-suche").classList.toggle("aktiv", !$("#suchfeld").hidden);
  if (!$("#suchfeld").hidden) $("#chat-suche").focus(); else { $("#chat-suche").value = ""; listeZeichnen(); }
};
$("#menue-dateien").onclick = () => { leisteMobil(false); $("#datei-wahl").click(); };
$("#menue-modelle").onclick = () => oeffneEinstellungen("modelle");
$("#menue-einstellungen").onclick = () => oeffneEinstellungen("internet");
$("#geraet-karte").onclick = () => oeffneEinstellungen("modelle");

function ansicht() {
  const imChat = !!aktiverChat();
  app.classList.toggle("im-chat", imChat);
  (imChat ? $("#platz-unten") : $("#platz-start")).append($("#eingabe-form"));
  kopfZeichnen();
}
function kopfZeichnen() { $("#kopf-titel").textContent = aktiverChat()?.titel || ""; }

function neuerChat() {
  aktiveId = null;
  anhaenge = [];
  anhaengeZeichnen();
  schliessePanel();
  $("#nachrichten").innerHTML = "";
  ansicht();
  listeZeichnen();
  eingabe.focus();
}

function oeffneChat(id) {
  aktiveId = id;
  schliessePanel();
  $("#nachrichten").innerHTML = "";
  aktiverChat().nachrichten.forEach((n) => $("#nachrichten").append(baueNachricht(n)));
  ansicht();
  listeZeichnen();
  nachUntenScrollen(true);
}

$("#neu").onclick = () => { neuerChat(); leisteMobil(false); };
$("#neu-oben").onclick = neuerChat;
$("#logo").onclick = neuerChat;

const istMobil = () => matchMedia("(max-width: 900px)").matches;
function leisteMobil(auf) { $("#leiste").classList.toggle("offen", auf); }
$("#leiste-umschalten").onclick = () => {
  app.classList.toggle("leiste-zu");
  localStorage.setItem("bearing.leiste", app.classList.contains("leiste-zu") ? "zu" : "auf");
};
$("#leiste-auf").onclick = () => (istMobil() ? leisteMobil(true) : app.classList.remove("leiste-zu"));
$("#abdunkler").onclick = () => leisteMobil(false);
if (localStorage.getItem("bearing.leiste") === "zu") app.classList.add("leiste-zu");

// ------------------------------------------------------------
// 4. STARTSEITE – Reiter & Vorschläge
// ------------------------------------------------------------
const SYMBOLE = {
  wissen: '<svg viewBox="0 0 24 24"><path d="M12 3.5l9 4.5-9 4.5-9-4.5z"/><path d="M7 10.5v4.5c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5"/></svg>',
  aktuell: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/></svg>',
  vergleich: '<svg viewBox="0 0 24 24"><path d="M7 4v16M17 4v16M3.5 8h7M13.5 16h7"/></svg>',
  alltag: '<svg viewBox="0 0 24 24"><path d="M4 11.5L12 5l8 6.5V20H4z"/><path d="M9.5 20v-5h5v5"/></svg>',
  web: ICON.welt,
  datei: '<svg viewBox="0 0 24 24"><path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4"/></svg>',
};
const VORSCHLAEGE = [
  { reiter: "Wissen", symbol: "wissen", titel: "Wie funktioniert eine Wärmepumpe?", text: "Einfach erklärt – mit Quellen" },
  { reiter: "Aktuelles", symbol: "aktuell", titel: "Was sind die wichtigsten Nachrichten heute?", text: "Bearing liest aktuelle Nachrichtenseiten" },
  { reiter: "Vergleichen", symbol: "vergleich", titel: "E-Auto oder Hybrid – was lohnt sich mehr?", text: "Vor- und Nachteile im Vergleich" },
  { reiter: "Alltag", symbol: "alltag", titel: "Wie entkalke ich eine Kaffeemaschine richtig?", text: "Schritt für Schritt" },
  { reiter: "Webseiten", symbol: "web", titel: "Fasse eine Webseite für mich zusammen", eingabe: "Fasse diese Seite zusammen: https://de.wikipedia.org/wiki/Internet", text: "Füge einen Link ein – Bearing liest die Seite" },
  { reiter: "Dateien", symbol: "datei", titel: "Fasse mein PDF zusammen", text: "PDF oder Foto anhängen – alles bleibt auf dem Gerät", datei: true },
  { reiter: "Wissen", symbol: "wissen", titel: "Wer hat das Penicillin entdeckt?", text: "Geschichte & Hintergründe" },
  { reiter: "Aktuelles", symbol: "aktuell", titel: "Wie wird das Wetter morgen in Berlin?", text: "Sucht aktuelle Vorhersagen" },
  { reiter: "Vergleichen", symbol: "vergleich", titel: "Unterschied zwischen Virus und Bakterium", text: "Klar gegenübergestellt" },
];
const REITER = ["Alle", ...new Set(VORSCHLAEGE.map((v) => v.reiter))];
let reiter = "Alle";

function startZeichnen() {
  $("#reiter").innerHTML = REITER.map((r) => `<button class="${r === reiter ? "aktiv" : ""}" data-reiter="${r}">${r}</button>`).join("");
  $("#karten").innerHTML = VORSCHLAEGE.filter((v) => reiter === "Alle" || v.reiter === reiter).slice(0, 6).map((v, i) => `
    <button class="karte" data-i="${VORSCHLAEGE.indexOf(v)}" style="animation-delay:${i * 40}ms">
      <span class="karte-symbol">${SYMBOLE[v.symbol]}</span>
      <span class="karte-text"><strong>${esc(v.titel)}</strong><small>${esc(v.text)}</small></span>
    </button>`).join("");
}
$("#reiter").onclick = (e) => { const b = e.target.closest("[data-reiter]"); if (b) { reiter = b.dataset.reiter; startZeichnen(); } };
$("#karten").onclick = (e) => {
  const k = e.target.closest(".karte");
  if (!k) return;
  const v = VORSCHLAEGE[k.dataset.i];
  if (v.datei) { eingabe.value = v.titel; groesseAnpassen(); knopfAktualisieren(); $("#datei-wahl").click(); return; }
  if (!laufend) frage(v.eingabe || v.titel);
};
$("#unterleiste").onclick = (e) => {
  const a = e.target.closest("[data-aktion]")?.dataset.aktion;
  if (a === "datei") $("#datei-wahl").click();
  if (a === "modelle") oeffneEinstellungen("modelle");
};

// ------------------------------------------------------------
// 5. NACHRICHTEN ANZEIGEN
// ------------------------------------------------------------
const dateiSymbol = (art) => `<span class="datei-symbol">${art === "pdf" ? "PDF" : "BILD"}</span>`;

function baueNachricht(n) {
  const el = document.createElement("div");
  el.className = `nachricht ${n.rolle}`;

  if (n.rolle === "nutzer") {
    const anh = (n.anhaenge || []).map((a) => a.vorschau
      ? `<span class="anhang-bild" title="${esc(a.name)}"><img src="${a.vorschau}" alt=""></span>`
      : `<span class="anhang-karte">${dateiSymbol(a.art)}<span>${esc(a.name)}</span></span>`).join("");
    el.innerHTML = `${anh ? `<div class="anhaenge-zeile">${anh}</div>` : ""}${n.text ? '<div class="nutzer-blase"></div>' : ""}`;
    const blase = el.querySelector(".nutzer-blase");
    if (blase) { blase.textContent = n.text; blase.ondblclick = () => bearbeiten(n); }
    return el;
  }

  el.innerHTML = `
    <div class="antwort-kopf"><img src="icon.svg" alt=""><span class="status"></span></div>
    <div class="laden" hidden><div class="laden-zeile"><span class="laden-text"></span><b class="laden-prozent"></b></div><div class="laden-balken"><div></div></div><small>Nur beim ersten Mal – danach ist die KI auf deinem Gerät gespeichert.</small></div>
    <div class="schritte"></div>
    <div class="antwort"></div>
    <div class="quellen"></div>
    <div class="fehler-platz"></div>
    <div class="nachricht-aktionen">
      <button data-aktion="kopieren" title="Kopieren">${ICON.kopie}</button>
      <button data-aktion="neu" title="Neu generieren">${ICON.neu}</button>
      <button data-aktion="quellen" title="Quellen ansehen">${ICON.quellen}</button>
    </div>`;

  const t = {
    el, status: el.querySelector(".status"), laden: el.querySelector(".laden"), schritte: el.querySelector(".schritte"),
    antwort: el.querySelector(".antwort"), quellen: el.querySelector(".quellen"), fehler: el.querySelector(".fehler-platz"),
    aktionen: el.querySelector(".nachricht-aktionen"), zeiten: [], letzteZeit: 0, schritteOffen: false,
  };
  ui.set(n, t);

  el.onclick = (e) => {
    const quelle = e.target.closest("[data-quelle]");
    if (quelle) { e.preventDefault(); return oeffnePanel(n, +quelle.dataset.quelle); }
    if (e.target.closest(".schritte-mehr")) { t.schritteOffen = !t.schritteOffen; return zeichneSchritte(n); }
    const aktion = e.target.closest("[data-aktion]")?.dataset.aktion;
    if (aktion === "kopieren") kopieren(n, e.target.closest("button"));
    if (aktion === "neu") neuGenerieren(n);
    if (aktion === "quellen") n.quellen.length ? oeffnePanel(n, n.quellen[0].nr) : toast("Keine Quellen");
  };

  const live = laufend?.nachricht === n;
  zeichneAntwort(n, !live);
  zeichneAlles(n);
  return el;
}

function zeichneAlles(n) {
  zeichneStatus(n); zeichneLaden(n); zeichneSchritte(n); zeichneQuellen(n); zeichneFehler(n);
}

function zeichneStatus(n) {
  const t = ui.get(n);
  if (!t) return;
  const live = laufend?.nachricht === n;
  t.status.textContent = live && !n.text ? (n.status || "Denkt nach …") : "";
  t.status.classList.toggle("lebt", live && !n.text);
  t.aktionen.hidden = live;
  t.aktionen.querySelector('[data-aktion="quellen"]').hidden = !n.quellen.length;
}

function zeichneLaden(n) {
  const t = ui.get(n);
  if (!t) return;
  const sichtbar = n.laden !== null && n.laden !== undefined && n.laden < 1;
  t.laden.hidden = !sichtbar;
  if (!sichtbar) return;
  const m = modell();
  t.laden.querySelector(".laden-text").textContent = motor.istGespeichert(m) ? `Startet ${m.name} …` : `${m.name} wird auf dein Gerät geladen (${gb(m.groesseGB)})`;
  t.laden.querySelector(".laden-prozent").textContent = `${Math.round(n.laden * 100)} %`;
  t.laden.querySelector(".laden-balken div").style.width = `${n.laden * 100}%`;
  t.laden.querySelector("small").hidden = motor.istGespeichert(m);
}

function zeichneSchritte(n) {
  const t = ui.get(n);
  if (!t) return;
  const live = laufend?.nachricht === n;
  const alle = n.schritte;
  const zeigen = live || t.schritteOffen ? alle : alle.slice(0, 0);
  let html = zeigen.map((s) => {
    if (s.art === "suche") return `<div class="schritt">${ICON.suche}<span>Sucht nach <b>${esc(s.text)}</b></span></div>`;
    if (s.art === "datei") return `<div class="schritt">${ICON.seite}<span>Liest <b>${esc(s.text)}</b></span></div>`;
    return `<div class="schritt"><img src="${favicon(s.url)}" alt="" onerror="this.src='icon.svg'"><span>Liest <b>${esc(s.text)}</b></span></div>`;
  }).join("");
  if (!live && alle.length) {
    const suchen = alle.filter((s) => s.art === "suche").length;
    const seiten = alle.filter((s) => s.art !== "suche").length;
    const teile = [suchen && `${suchen} ${suchen === 1 ? "Suche" : "Suchen"}`, seiten && `${seiten} ${seiten === 1 ? "Quelle" : "Quellen"} gelesen`].filter(Boolean);
    html = `<button class="schritte-mehr">${t.schritteOffen ? "▾" : "▸"} ${teile.join(" · ")}</button>` + html;
  }
  t.schritte.innerHTML = html;
}

// Welche Quellen-Nummern kommen im Text vor?
function zitierteNummern(n) {
  return new Set([...n.text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((m) => m[1].split(",").map((x) => +x.trim())));
}

function zeichneQuellen(n) {
  const t = ui.get(n);
  if (!t) return;
  const zitiert = zitierteNummern(n);
  const live = laufend?.nachricht === n;
  const liste = live ? n.quellen.filter((q) => zitiert.has(q.nr)) : [...n.quellen].sort((a, b) => zitiert.has(b.nr) - zitiert.has(a.nr));
  t.quellen.innerHTML = liste.map((q, i) => `
    <button class="quelle ${zitiert.has(q.nr) ? "" : "nicht-zitiert"}" data-quelle="${q.nr}" style="animation-delay:${i * 30}ms">
      <span class="quelle-oben">${q.datei ? dateiSymbol("pdf") : `<img src="${favicon(q.url)}" alt="" onerror="this.src='icon.svg'">`}
        <span class="domain">${esc(q.datei ? "Deine Datei" : domain(q.url))}</span><span class="nr">${q.nr}</span></span>
      <span class="quelle-titel">${esc(q.titel)}</span>
    </button>`).join("");
  t.quellen.hidden = !liste.length;
}

function zeichneFehler(n) {
  const t = ui.get(n);
  if (t) t.fehler.innerHTML = n.fehler ? `<div class="fehler-box">${esc(n.fehler)}</div>` : "";
}

// ------------------------------------------------------------
// 6. MARKDOWN
// ------------------------------------------------------------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function inline(text, quellen) {
  return text.split(/(`[^`]*`)/g).map((teil) => {
    if (teil.length > 1 && teil.startsWith("`") && teil.endsWith("`")) return `<code>${esc(teil.slice(1, -1))}</code>`;
    let h = esc(teil);
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
    h = h.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    h = h.replace(/\s?\[(\d+(?:\s*,\s*\d+)*)\]/g, (ganz, nummern) => {
      const knoepfe = nummern.split(",").map((x) => {
        const q = quellen.find((q) => q.nr === +x.trim());
        return q ? `<a class="zitat" href="${esc(q.url || "#")}" data-quelle="${q.nr}" title="${esc(q.titel)}">${q.nr}</a>` : "";
      }).join("");
      return knoepfe || ganz;
    });
    return h;
  }).join("");
}

function markdown(text, quellen = []) {
  const zeilen = text.replace(/\r/g, "").split("\n");
  let html = "", i = 0;
  const istListe = (z) => /^\s*([-*+•]|\d+[.)])\s+/.test(z);
  while (i < zeilen.length) {
    const z = zeilen[i];
    if (/^```/.test(z)) {
      const code = [];
      i++;
      while (i < zeilen.length && !/^```/.test(zeilen[i])) code.push(zeilen[i++]);
      i++;
      html += `<pre><code>${esc(code.join("\n"))}</code></pre>`;
    } else if (/^#{1,6}\s/.test(z)) {
      const stufe = Math.min(z.match(/^#+/)[0].length, 3);
      html += `<h${stufe}>${inline(z.replace(/^#+\s*/, ""), quellen)}</h${stufe}>`;
      i++;
    } else if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(z)) { html += "<hr>"; i++; }
    else if (/^>\s?/.test(z)) {
      const teile = [];
      while (i < zeilen.length && /^>\s?/.test(zeilen[i])) teile.push(zeilen[i++].replace(/^>\s?/, ""));
      html += `<blockquote>${inline(teile.join(" "), quellen)}</blockquote>`;
    } else if (/^\|.*\|\s*$/.test(z) && /^\|?[\s:-]+\|/.test(zeilen[i + 1] || "")) {
      const zellen = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim(), quellen));
      html += "<table><thead><tr>" + zellen(z).map((c) => `<th>${c}</th>`).join("") + "</tr></thead><tbody>";
      i += 2;
      while (i < zeilen.length && /^\|/.test(zeilen[i])) html += "<tr>" + zellen(zeilen[i++]).map((c) => `<td>${c}</td>`).join("") + "</tr>";
      html += "</tbody></table>";
    } else if (istListe(z)) {
      const nummeriert = /^\s*\d/.test(z);
      html += nummeriert ? "<ol>" : "<ul>";
      while (i < zeilen.length && (istListe(zeilen[i]) || (/^\s{2,}\S/.test(zeilen[i]) && !istListe(zeilen[i])))) {
        let punkt = zeilen[i++].replace(/^\s*([-*+•]|\d+[.)])\s+/, "");
        while (i < zeilen.length && /^\s{2,}\S/.test(zeilen[i]) && !istListe(zeilen[i])) punkt += " " + zeilen[i++].trim();
        html += `<li>${inline(punkt, quellen)}</li>`;
      }
      html += nummeriert ? "</ol>" : "</ul>";
    } else if (!z.trim()) i++;
    else {
      const absatz = [zeilen[i++]];
      while (i < zeilen.length && zeilen[i].trim() && !/^(```|#{1,6}\s|>|\|)/.test(zeilen[i]) && !istListe(zeilen[i])) absatz.push(zeilen[i++]);
      html += `<p>${absatz.map((a) => inline(a, quellen)).join("<br>")}</p>`;
    }
  }
  return html;
}

// ------------------------------------------------------------
// 7. ANIMATION – jeder Buchstabe: Transparenz 0 -> 1, schnell
// ------------------------------------------------------------
const DAUER = 220;     // so lange dauert das Einblenden eines Buchstabens (ms)
const STAFFEL = 7;     // Abstand zwischen zwei Buchstaben (ms)
const MAX_RUECKSTAU = 180;

function zeichneAntwort(n, statisch) {
  const t = ui.get(n);
  if (!t) return;
  t.antwort.innerHTML = markdown(n.text, n.quellen);
  if (statisch) return;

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
        zeit = Math.max(jetzt, t.letzteZeit + STAFFEL);
        if (zeit - jetzt > MAX_RUECKSTAU) zeit = jetzt + MAX_RUECKSTAU;
        t.zeiten[index] = t.letzteZeit = zeit;
      }
      const alter = jetzt - zeit;
      if (alter >= DAUER) puffer += zeichen;
      else {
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

let zeichnenGeplant = false;
function planeZeichnen(n) {
  if (zeichnenGeplant) return;
  zeichnenGeplant = true;
  requestAnimationFrame(() => {
    zeichnenGeplant = false;
    const unten = istUnten();
    zeichneAntwort(n, false);
    zeichneQuellen(n);
    if (unten) nachUntenScrollen();
  });
}

// ------------------------------------------------------------
// 8. ANHÄNGE (Bilder & PDFs)
// ------------------------------------------------------------
let anhaenge = [];

$("#anhang-knopf").onclick = () => $("#datei-wahl").click();
$("#datei-wahl").onchange = (e) => { dateienHinzufuegen([...e.target.files]); e.target.value = ""; };
$("#eingabe-form").addEventListener("paste", (e) => {
  const dateien = [...(e.clipboardData?.files || [])];
  if (dateien.length) { e.preventDefault(); dateienHinzufuegen(dateien); }
});
document.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); document.body.classList.add("ziehen"); } });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("ziehen"); });
document.addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  document.body.classList.remove("ziehen");
  dateienHinzufuegen([...e.dataTransfer.files]);
});

function dateienHinzufuegen(dateien) {
  for (const datei of dateien) {
    const istBild = datei.type.startsWith("image/");
    if (!istBild && datei.type !== "application/pdf" && !/\.pdf$/i.test(datei.name)) { toast(`${datei.name}: nur Bilder & PDFs`); continue; }
    const a = { id: neueId(), name: datei.name, art: istBild ? "bild" : "pdf", status: "liest", info: "Wird gelesen …" };
    anhaenge.push(a);
    leseDatei(datei, (info) => { a.info = info; anhaengeZeichnen(); })
      .then((daten) => { a.daten = daten; a.status = "fertig"; })
      .catch((f) => { a.status = "fehler"; a.info = f.message; toast("Datei konnte nicht gelesen werden"); })
      .finally(() => { anhaengeZeichnen(); knopfAktualisieren(); });
  }
  anhaengeZeichnen();
  knopfAktualisieren();
  eingabe.focus();
}

function anhaengeZeichnen() {
  $("#anhaenge").hidden = !anhaenge.length;
  $("#anhaenge").innerHTML = anhaenge.map((a) => {
    const info = a.status === "liest" ? a.info : a.status === "fehler" ? "Fehler" :
      a.art === "pdf" ? `PDF · ${a.daten.seitenzahl} ${a.daten.seitenzahl === 1 ? "Seite" : "Seiten"}` : a.daten.teile.length ? "Bild · Text erkannt" : "Bild";
    return `<div class="anhang-chip ${a.status}" data-id="${a.id}" title="${esc(a.info)}">
      ${a.daten?.vorschau ? `<img src="${a.daten.vorschau}" alt="">` : dateiSymbol(a.art)}
      <span class="anhang-name"><strong>${esc(a.name)}</strong><small>${esc(info)}</small></span>
      <button type="button" class="anhang-weg" title="Entfernen">${ICON.zu}</button>
    </div>`;
  }).join("");
}
$("#anhaenge").onclick = (e) => {
  const chip = e.target.closest(".anhang-chip");
  if (chip && e.target.closest(".anhang-weg")) {
    anhaenge = anhaenge.filter((a) => a.id !== chip.dataset.id);
    anhaengeZeichnen(); knopfAktualisieren();
  }
};

// ------------------------------------------------------------
// 9. FRAGEN & ANTWORTEN
// ------------------------------------------------------------
const eingabe = $("#eingabe");
const sendenKnopf = $("#senden");

$("#eingabe-form").onsubmit = (e) => {
  e.preventDefault();
  if (laufend) return abbrechen();
  const text = eingabe.value.trim();
  if (!text && !anhaenge.length) return;
  if (anhaenge.some((a) => a.status === "liest")) return toast("Dateien werden noch gelesen …");
  frage(text || "Fasse die angehängte Datei zusammen.");
};
eingabe.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !istMobil()) { e.preventDefault(); $("#eingabe-form").requestSubmit(); }
});
eingabe.addEventListener("input", () => { groesseAnpassen(); knopfAktualisieren(); });

function groesseAnpassen() {
  eingabe.style.height = "auto";
  eingabe.style.height = Math.min(eingabe.scrollHeight, 240) + "px";
}
function knopfAktualisieren() {
  sendenKnopf.classList.toggle("laeuft", !!laufend);
  sendenKnopf.title = laufend ? "Stoppen" : "Senden";
  sendenKnopf.disabled = !laufend && ((!eingabe.value.trim() && !anhaenge.length) || anhaenge.some((a) => a.status === "liest"));
}

function frage(text) {
  let chat = aktiverChat();
  if (!chat) {
    chat = { id: neueId(), titel: text.length > 48 ? text.slice(0, 46).trim() + " …" : text, erstellt: Date.now(), geaendert: Date.now(), angepinnt: false, nachrichten: [], dateien: [] };
    chats.push(chat);
    aktiveId = chat.id;
    ansicht();
  }
  const neu = anhaenge.filter((a) => a.status === "fertig").map((a) => a.daten);
  chat.dateien.push(...neu.map(({ name, art, seitenzahl, teile }) => ({ name, art, seitenzahl, teile })));

  const nutzer = { rolle: "nutzer", text, anhaenge: neu.map((d) => ({ name: d.name, art: d.art, vorschau: d.vorschau })) };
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
  const verlauf = chat.nachrichten.filter((m) => m.text.trim()).map((m) => ({ rolle: m.rolle, text: m.text }));
  chat.nachrichten.push(n);
  chat.geaendert = Date.now();
  speichern();
  listeZeichnen();

  const lauf = laufend = { abgebrochen: false, nachricht: n };
  knopfAktualisieren();
  if (aktiveId === chat.id) $("#nachrichten").append(baueNachricht(n));
  nachUntenScrollen(true);

  try {
    for await (const e of ki.frage({ modell: modell(), verlauf, dateien: chat.dateien, bilder, websuche })) {
      if (lauf.abgebrochen && e.typ !== "text") break;
      verarbeite(n, e);
    }
  } catch (fehler) {
    n.fehler = fehlerText(fehler);
  }

  laufend = null;
  n.laden = null;
  ladeAnteil = null;
  if (!n.text && !n.fehler) n.fehler = "Abgebrochen.";
  chat.geaendert = Date.now();
  speichern();
  knopfAktualisieren();
  modellAnzeigen();

  const t = ui.get(n);
  if (t?.el.isConnected) {
    const unten = istUnten();
    zeichneAntwort(n, false);
    zeichneAlles(n);
    if (unten) nachUntenScrollen();
  }
}

function fehlerText(fehler) {
  const text = String(fehler?.message || fehler);
  if (/memory|allocation|device.*lost|OOM/i.test(text)) return "Zu wenig Arbeitsspeicher für dieses Modell. Wähle unten rechts ein kleineres Modell (z.B. Bearing Mini).";
  if (/fetch|network|load failed|Failed to/i.test(text)) return "Download fehlgeschlagen. Prüfe die Internetverbindung und versuche es erneut.";
  return "Fehler: " + text;
}

function verarbeite(n, e) {
  switch (e.typ) {
    case "laden":
      n.laden = e.anteil;
      ladeAnteil = e.anteil < 1 ? e.anteil : null;
      n.status = e.anteil < 1 ? "Startet die KI …" : "";
      zeichneLaden(n); zeichneStatus(n); modellAnzeigen();
      break;
    case "status": n.status = e.text; zeichneStatus(n); break;
    case "schritt": n.schritte.push({ art: e.art, text: e.text, url: e.url }); zeichneSchritte(n); break;
    case "quellen": n.quellen = e.liste; break;
    case "text": n.text += e.text; zeichneStatus(n); planeZeichnen(n); break;
  }
}

function neuGenerieren(n) {
  if (laufend) return;
  const chat = aktiverChat();
  const i = chat.nachrichten.indexOf(n);
  chat.nachrichten.splice(i);
  [...$("#nachrichten").children].slice(i).forEach((el) => el.remove());
  antwortHolen(chat);
}

function bearbeiten(n) {
  if (laufend) return;
  const chat = aktiverChat();
  chat.nachrichten.splice(chat.nachrichten.indexOf(n));
  if (!chat.nachrichten.length) { chats = chats.filter((c) => c !== chat); speichern(); neuerChat(); }
  else { speichern(); oeffneChat(chat.id); }
  eingabe.value = n.text;
  groesseAnpassen(); knopfAktualisieren(); eingabe.focus();
}

// ------------------------------------------------------------
// 10. QUELLEN-PANEL, EINSTELLUNGEN, KLEINKRAM
// ------------------------------------------------------------
function oeffnePanel(n, nr) {
  const q = n.quellen.find((x) => x.nr === nr);
  if (!q) return;
  $("#panel-titel").textContent = `${q.nr} · ${q.titel}`;
  $("#panel-domain").textContent = q.datei ? "Deine Datei" : domain(q.url);
  $("#panel-icon").onerror = () => ($("#panel-icon").src = "icon.svg");
  $("#panel-icon").src = q.datei ? "icon.svg" : favicon(q.url);
  $("#panel-oeffnen").hidden = !q.url;
  if (q.url) $("#panel-oeffnen").href = q.url;
  const inhalt = $("#panel-inhalt");
  inhalt.innerHTML = "";
  for (const stelle of q.stellen || []) {
    const p = document.createElement("p");
    p.textContent = stelle;
    inhalt.append(p);
  }
  inhalt.scrollTop = 0;
  app.classList.add("panel-offen");
  $("#panel").setAttribute("aria-hidden", "false");
}
function schliessePanel() { app.classList.remove("panel-offen"); $("#panel").setAttribute("aria-hidden", "true"); }
$("#panel-zu").onclick = schliessePanel;

function oeffneEinstellungen(seite = "modelle") {
  leisteMobil(false);
  zeigeSeite(seite);
  $("#bruecke").value = brueckenAdresse();
  modellAnzeigen();
  $("#dialog").showModal();
}
function zeigeSeite(seite) {
  document.querySelectorAll("#dialog-reiter button").forEach((b) => b.classList.toggle("aktiv", b.dataset.seite === seite));
  document.querySelectorAll(".dialog-inhalt section").forEach((s) => (s.hidden = s.dataset.seite !== seite));
}
$("#dialog-reiter").onclick = (e) => { const b = e.target.closest("[data-seite]"); if (b) zeigeSeite(b.dataset.seite); };
$("#dialog-zu").onclick = () => $("#dialog").close();
$("#dialog").onclick = (e) => { if (e.target === $("#dialog")) $("#dialog").close(); };

$("#bruecke").onchange = () => {
  const wert = $("#bruecke").value.trim();
  if (wert) localStorage.setItem("bearing.bruecke", wert); else localStorage.removeItem("bearing.bruecke");
  toast(wert ? "Eigene Brücke gespeichert" : "Kostenloser Leser wird benutzt");
};
$("#bruecke-test").onclick = async () => {
  const status = $("#bruecke-status");
  const adresse = $("#bruecke").value.trim();
  if (!adresse) { status.className = "feld-hilfe"; status.textContent = "Keine Adresse eingetragen – Bearing nutzt den kostenlosen Jina-Leser."; return; }
  status.className = "feld-hilfe"; status.textContent = "Teste …";
  try {
    await testeBruecke(adresse);
    status.className = "feld-hilfe ok"; status.textContent = "✓ Brücke funktioniert";
    localStorage.setItem("bearing.bruecke", adresse);
  } catch (f) {
    status.className = "feld-hilfe fehler"; status.textContent = "Nicht erreichbar: " + f.message;
  }
};
$("#alles-loeschen").onclick = () => {
  if (!chats.length || !confirm("Wirklich alle Unterhaltungen löschen?")) return;
  abbrechen();
  chats = [];
  speichern();
  $("#dialog").close();
  neuerChat();
  toast("Verlauf geleert");
};

function domain(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url || ""; } }
function favicon(url) { try { return `${new URL(url).origin}/favicon.ico`; } catch { return "icon.svg"; } }
function istUnten() { const v = $("#verlauf"); return v.scrollHeight - v.scrollTop - v.clientHeight < 140; }
function nachUntenScrollen(sofort) { const v = $("#verlauf"); v.scrollTo({ top: v.scrollHeight, behavior: sofort ? "auto" : "smooth" }); }

function alsMarkdown(n) {
  const zitiert = zitierteNummern(n);
  const genutzt = n.quellen.filter((q) => zitiert.has(q.nr));
  return n.text + (genutzt.length ? "\n\nQuellen:\n" + genutzt.map((q) => `[${q.nr}] ${q.titel}${q.url ? " – " + q.url : ""}`).join("\n") : "");
}
async function kopieren(n, knopf) {
  try { await navigator.clipboard.writeText(alsMarkdown(n)); } catch { return toast("Kopieren nicht möglich"); }
  const vorher = knopf.innerHTML;
  knopf.innerHTML = ICON.haken;
  setTimeout(() => (knopf.innerHTML = vorher), 1400);
}
$("#exportieren").onclick = () => {
  const chat = aktiverChat();
  if (!chat) return;
  const md = `# ${chat.titel}\n\n` + chat.nachrichten.map((n) => n.rolle === "nutzer" ? `**Du:** ${n.text}` : `**Bearing:**\n\n${alsMarkdown(n)}`).join("\n\n---\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  link.download = chat.titel.replace(/[^\wäöüß -]/gi, "").slice(0, 40) + ".md";
  link.click();
  toast("Exportiert");
};

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); neuerChat(); }
  if (e.key === "Escape") {
    $("#modell-wahl").classList.remove("offen");
    leisteMobil(false);
    if (app.classList.contains("panel-offen")) schliessePanel();
    else if (laufend && document.activeElement === eingabe) abbrechen();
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

// ------------------------------------------------------------
// LOS GEHT'S
// ------------------------------------------------------------
async function start() {
  startZeichnen();
  listeZeichnen();
  anhaengeZeichnen();
  websucheAnzeigen();
  ansicht();
  knopfAktualisieren();

  geraet = await motor.pruefeGeraet();
  if (!verfuegbar().some((m) => m.id === modellId)) modellId = STANDARD[geraet.gpu ? "gpu" : "cpu"];
  modellAnzeigen();
  if (!geraet.gpu) {
    $("#geraet-hinweis").innerHTML = "<b>Langsamer Modus:</b> Dein Browser hat kein WebGPU, deshalb rechnet die KI mit dem Prozessor. Das funktioniert, dauert aber länger. Schneller geht es mit iOS 26 oder einem aktuellen Chrome.";
    $("#geraet-hinweis").hidden = false;
  }
  if (!istMobil()) eingabe.focus();
}
start();
