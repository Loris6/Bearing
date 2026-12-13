// ============================================================
//  app.js  –  Alles, was im Browser passiert
// ============================================================
//
//  Aufbau dieser Datei:
//    1. Zustand        – welche Unterhaltungen es gibt (gespeichert im Browser)
//    2. Modelle        – Auswahl oben links
//    3. Seitenleiste   – Liste der Unterhaltungen
//    4. Nachrichten    – Anzeigen von Fragen & Antworten
//    5. Markdown       – Text hübsch formatieren
//    6. Animation      – jeder Buchstabe blendet schnell ein
//    7. Senden         – Frage an den Server schicken & Antwort empfangen
//    8. Kleinkram      – Tastenkürzel, Design, Export …

const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------
// 1. ZUSTAND
// ------------------------------------------------------------
const SPEICHER = "bearing.chats.v1";
let chats = JSON.parse(localStorage.getItem(SPEICHER) || "[]");
let aktiveId = null;
let laufend = null;              // { controller, nachricht }
const ui = new WeakMap();        // Nachricht -> ihre HTML-Elemente

function speichern() {
  localStorage.setItem(SPEICHER, JSON.stringify(chats));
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
let modelle = [];
let modell = localStorage.getItem("bearing.modell");

async function modelleLaden() {
  try {
    const antwort = await fetch("/api/modelle");
    const daten = await antwort.json();
    modelle = daten.modelle;
    if (!modelle.some((m) => m.id === modell)) modell = daten.standard;
  } catch {
    modelle = [{ id: "demo", name: "Demo", beschreibung: "Server nicht erreichbar" }];
    modell = "demo";
  }
  modellMenueZeichnen();
}

function modellMenueZeichnen() {
  const aktuell = modelle.find((m) => m.id === modell);
  $("#modell-name").textContent = aktuell ? aktuell.name : "Bearing";
  $("#websuche-text").textContent = modell === "demo" ? "Demo · ohne Websuche" : "Websuche aktiv";
  $("#modell-menue").innerHTML = modelle.map((m) => `
    <button class="modell-option ${m.id === modell ? "gewaehlt" : ""}" data-id="${m.id}">
      <span><strong>${esc(m.name)}</strong><small>${esc(m.beschreibung)}</small></span>
      <svg class="haken" viewBox="0 0 24 24"><path d="M5 12l5 5 9-11"/></svg>
    </button>`).join("");
}

$("#modell-knopf").onclick = (e) => {
  e.stopPropagation();
  $("#modell-wahl").classList.toggle("offen");
};
$("#modell-menue").onclick = (e) => {
  const knopf = e.target.closest(".modell-option");
  if (!knopf) return;
  modell = knopf.dataset.id;
  localStorage.setItem("bearing.modell", modell);
  modellMenueZeichnen();
  $("#modell-wahl").classList.remove("offen");
  toast(`Modell: ${modelle.find((m) => m.id === modell).name}`);
};
document.addEventListener("click", () => $("#modell-wahl").classList.remove("offen"));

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
  runter: '<svg viewBox="0 0 24 24" class="pfeil"><path d="M7 10l5 5 5-5"/></svg>',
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
    if (laufend && chat.nachrichten.includes(laufend.nachricht)) laufend.controller.abort();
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
  $("#nachrichten").innerHTML = "";
  $("#start").classList.remove("versteckt");
  listeZeichnen();
  $("#eingabe").focus();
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
function baueNachricht(n) {
  const el = document.createElement("div");
  el.className = `nachricht ${n.rolle}`;

  if (n.rolle === "nutzer") {
    el.innerHTML = `<div class="nutzer-blase"></div>`;
    el.firstChild.textContent = n.text;
    el.ondblclick = () => bearbeiten(n);
    return el;
  }

  el.innerHTML = `
    <div class="bearing-kopf"><img src="icon.svg" alt=""><span class="name">Bearing</span><span class="status"></span></div>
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
  return el;
}

function zeichneStatus(n, live) {
  const t = ui.get(n);
  if (!t) return;
  t.status.textContent = live && !n.text ? (n.status || "Denkt nach …") : "";
  t.el.querySelector(".nachricht-aktionen").style.display = live ? "none" : "";
}

function zeichneRecherche(n, live) {
  const t = ui.get(n);
  if (!t) return;
  const suchen = n.schritte.filter((s) => s.art === "suche").length;
  const seiten = n.schritte.filter((s) => s.art === "lesen").length;
  t.recherche.style.display = n.schritte.length ? "" : "none";
  t.recherche.classList.toggle("laeuft", !!live);
  const teile = [];
  if (suchen) teile.push(`${suchen} ${suchen === 1 ? "Suche" : "Suchen"}`);
  if (seiten) teile.push(`${seiten} ${seiten === 1 ? "Seite" : "Seiten"} gelesen`);
  if (n.gefunden.length) teile.push(`${n.gefunden.length} Treffer`);
  t.rechercheText.textContent = (live ? "Recherchiert · " : "Recherche · ") + teile.join(" · ");
  t.rechercheInhalt.innerHTML = n.schritte.map((s) =>
    `<div class="schritt">${s.art === "suche" ? ICON.suche : ICON.seite}<span>${esc(s.art === "suche" ? s.text : domain(s.text) + " – " + s.text)}</span></div>`
  ).join("");
}

function zeichneQuellen(n) {
  const t = ui.get(n);
  if (!t) return;
  let html = "";
  if (n.quellen.length) {
    html += `<div class="quellen"><div class="quellen-titel">Quellen</div><div class="quellen-raster">` +
      n.quellen.map((q, i) => `
        <a class="quelle" href="${esc(q.url)}" target="_blank" rel="noopener" style="animation-delay:${i * 40}ms">
          <span class="quelle-oben"><img src="${favicon(q.url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span class="domain">${esc(domain(q.url))}</span><span class="nr">${i + 1}</span></span>
          <span class="quelle-titel">${esc(q.titel)}</span>
        </a>`).join("") + `</div>`;
  }
  const weitere = n.gefunden.filter((g) => !n.quellen.some((q) => q.url === g.url));
  if (weitere.length && !(laufend && laufend.nachricht === n)) {
    html += `${n.quellen.length ? "" : '<div class="quellen">'}<details class="weitere"><summary>${weitere.length} ${weitere.length === 1 ? "weitere durchsuchte Seite" : "weitere durchsuchte Seiten"}</summary><div class="weitere-liste">` +
      weitere.map((g) => `<a href="${esc(g.url)}" target="_blank" rel="noopener" title="${esc(g.titel)}"><img src="${favicon(g.url)}" alt="" loading="lazy" onerror="this.style.display='none'"><span>${esc(domain(g.url))}</span></a>`).join("") +
      `</div></details>${n.quellen.length ? "" : "</div>"}`;
  }
  if (n.quellen.length) html += "</div>";
  t.quellen.innerHTML = html;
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
    // Zitat-Marker ⟦1,2⟧ -> kleine Nummern-Knöpfe
    h = h.replace(/⟦([\d,]+)⟧/g, (_, nummern) => nummern.split(",").map((nr) => {
      const q = quellen[nr - 1];
      return q ? `<a class="zitat" href="${esc(q.url)}" target="_blank" rel="noopener" title="${esc(q.titel)}">${nr}</a>` : "";
    }).join(""));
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
// 7. SENDEN & EMPFANGEN
// ------------------------------------------------------------
const eingabe = $("#eingabe");
const sendenKnopf = $("#senden");

$("#eingabe-form").onsubmit = (e) => {
  e.preventDefault();
  if (laufend) { laufend.controller.abort(); return; }
  const text = eingabe.value.trim();
  if (text) frage(text);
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
  sendenKnopf.disabled = !laufend && !eingabe.value.trim();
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
    };
    chats.push(chat);
    aktiveId = chat.id;
    $("#start").classList.add("versteckt");
  }

  const nutzer = { rolle: "nutzer", text };
  chat.nachrichten.push(nutzer);
  $("#nachrichten").append(baueNachricht(nutzer));

  eingabe.value = "";
  groesseAnpassen();
  antwortHolen(chat);
}

async function antwortHolen(chat) {
  const n = { rolle: "bearing", text: "", quellen: [], gefunden: [], schritte: [], status: "", fehler: "" };
  const verlauf = chat.nachrichten
    .filter((m) => m.text.trim())
    .map((m) => ({ rolle: m.rolle, text: m.text.replace(/⟦[\d,]+⟧/g, "") }));

  chat.nachrichten.push(n);
  chat.geaendert = Date.now();
  speichern();
  listeZeichnen();

  const controller = new AbortController();
  laufend = { controller, nachricht: n };
  knopfAktualisieren();
  if (aktiveId === chat.id) $("#nachrichten").append(baueNachricht(n));
  nachUntenScrollen(true);

  try {
    const antwort = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verlauf, modell }),
      signal: controller.signal,
    });
    if (!antwort.ok) throw new Error(`Server-Fehler ${antwort.status}`);

    // Antwort Stück für Stück lesen (Server-Sent Events)
    const leser = antwort.body.getReader();
    const decoder = new TextDecoder();
    let puffer = "";
    while (true) {
      const { value, done } = await leser.read();
      if (done) break;
      puffer += decoder.decode(value, { stream: true });
      const pakete = puffer.split("\n\n");
      puffer = pakete.pop();
      for (const paket of pakete) {
        if (paket.startsWith("data: ")) verarbeite(n, JSON.parse(paket.slice(6)));
      }
    }
  } catch (fehler) {
    if (fehler.name !== "AbortError") n.fehler = "Verbindung fehlgeschlagen. Läuft der Server? (" + fehler.message + ")";
  }

  laufend = null;
  knopfAktualisieren();
  if (!n.text && !n.fehler) n.fehler = "Abgebrochen.";
  chat.geaendert = Date.now();
  speichern();

  const t = ui.get(n);
  if (t && t.el.isConnected) {
    const unten = istUnten();
    zeichneAntwort(n, false);
    zeichneRecherche(n, false);
    zeichneQuellen(n);
    zeichneStatus(n, false);
    zeichneFehler(n);
    if (unten) nachUntenScrollen();
  }
}

// Ein einzelnes Ereignis vom Server verarbeiten
function verarbeite(n, e) {
  switch (e.typ) {
    case "status":
      n.status = e.text;
      zeichneStatus(n, true);
      break;
    case "schritt":
      n.schritte.push({ art: e.art, text: e.text });
      zeichneRecherche(n, true);
      break;
    case "gefunden":
      if (!n.gefunden.some((g) => g.url === e.url)) n.gefunden.push({ url: e.url, titel: e.titel });
      zeichneRecherche(n, true);
      break;
    case "text":
      n.text += e.text;
      zeichneStatus(n, true);
      planeZeichnen(n);
      break;
    case "zitate": {
      // Quellen nummerieren und einen Marker ⟦1,2⟧ ans Ende des Absatzes setzen
      const nummern = e.quellen.map((q) => {
        let i = n.quellen.findIndex((x) => x.url === q.url);
        if (i < 0) { n.quellen.push({ url: q.url, titel: q.titel }); i = n.quellen.length - 1; }
        return i + 1;
      });
      const marker = `⟦${[...new Set(nummern)].join(",")}⟧`;
      n.text = n.text.replace(/\s*$/, (rest) => marker + rest);
      zeichneQuellen(n);
      planeZeichnen(n);
      break;
    }
    case "fehler":
      n.fehler = e.text;
      zeichneFehler(n);
      break;
  }
}

function neuGenerieren(n) {
  if (laufend) return;
  const chat = aktiverChat();
  const i = chat.nachrichten.indexOf(n);
  chat.nachrichten.splice(i);   // diese Antwort (und alles danach) entfernen
  ui.get(n)?.el.remove();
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
// 8. KLEINKRAM
// ------------------------------------------------------------
function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
function favicon(url) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain(url))}&sz=64`;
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
  let text = n.text.replace(/⟦([\d,]+)⟧/g, (_, nr) => nr.split(",").map((x) => `[${x}]`).join(""));
  if (n.quellen.length) text += "\n\nQuellen:\n" + n.quellen.map((q, i) => `[${i + 1}] ${q.titel} – ${q.url}`).join("\n");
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
  if (laufend) laufend.controller.abort();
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
    if (laufend && document.activeElement === eingabe) laufend.controller.abort();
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
  ["Was gibt es Neues?", "Die wichtigsten Nachrichten von heute"],
  ["Vergleiche", "iPhone vs. Pixel – welches ist aktuell besser?"],
  ["Erkläre mir", "Wie funktioniert eine Wärmepumpe?"],
  ["Finde heraus", "Was kostet ein Deutschlandticket gerade?"],
];
$("#vorschlaege").innerHTML = VORSCHLAEGE.map(([titel, text], i) =>
  `<button class="vorschlag" style="animation-delay:${120 + i * 60}ms"><strong>${titel}</strong>${text}</button>`).join("");
$("#vorschlaege").onclick = (e) => {
  const v = e.target.closest(".vorschlag");
  if (v) frage(v.lastChild.textContent);
};

// Los geht's
modelleLaden();
listeZeichnen();
knopfAktualisieren();
eingabe.focus();
