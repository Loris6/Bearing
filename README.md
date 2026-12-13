<p align="center">
  <img src="icon.svg" width="96" alt="Bearing">
</p>

<h1 align="center">Bearing</h1>
<p align="center">Eine Recherche-KI, die <b>komplett auf deinem Gerät</b> läuft: ohne Server, ohne KI-Dienst, ohne API-Schlüssel.</p>

---

## Was Bearing kann

- **Eigene KI auf dem Gerät:** Ein offenes KI-Modell (Qwen 3.5 bzw. Phi 3.5) wird einmal heruntergeladen und läuft dann direkt im Browser, auf der Grafikeinheit deines iPads. Es gibt keine Verbindung zu ChatGPT, Claude oder einem anderen KI-Dienst.
- **Sucht selbst nach Quellen:** Die KI überlegt sich Suchbegriffe, durchsucht Wikipedia (Deutsch und Englisch), liest die Artikel und wählt die passendsten Textstellen aus.
- **Gibt immer Quellen an:** kleine Nummern im Text ① ② und darunter Karten mit den Quellen. Weitere gelesene Quellen lassen sich aufklappen.
- **Bilder und PDFs hochladen:** über die Büroklammer, per Einfügen oder per Drag & Drop.
  - PDFs werden auf dem Gerät gelesen. Gescannte PDFs laufen durch eine Texterkennung.
  - Text in Bildern wird erkannt (OCR).
  - Das Modell **Bearing Vision** kann Bilder zusätzlich direkt *ansehen*.
- **Jeder Buchstabe blendet ein:** Transparenz geht schnell von 0 auf 1.
- **Unterhaltungen:** neue Unterhaltung, durchsuchen, umbenennen (Doppelklick), anpinnen, löschen, als Markdown exportieren.
- **Antworten:** kopieren (mit Quellen), neu generieren. Doppelklick auf deine Frage = bearbeiten.
- **Hell/Dunkel**, als App auf dem Home-Bildschirm nutzbar.

---

## Auf dem iPad benutzen (ohne Python, ohne Installation)

Bearing ist eine normale Website. Sie wird kostenlos über **GitHub Pages** veröffentlicht.

### 1. GitHub Pages einschalten (einmalig, geht im iPad-Safari)

1. Öffne **github.com/Loris6/Bearing** → **Settings** → links **Pages**
2. Unter *Build and deployment* → *Source*: **Deploy from a branch**
3. *Branch*: **main**, Ordner: **/ (root)** → **Save**
4. Nach 1–2 Minuten ist Bearing hier erreichbar:
   **https://loris6.github.io/Bearing/**

### 2. Als App auf den Home-Bildschirm

In Safari auf **Teilen** tippen, dann **Zum Home-Bildschirm**. Bearing startet danach wie eine eigene App, mit Icon.

### 3. Erste Frage stellen

Beim ersten Mal lädt Bearing das KI-Modell herunter und zeigt dabei einen Fortschrittsbalken. Danach ist es auf dem iPad gespeichert und startet in Sekunden.

### Voraussetzungen

| | |
|---|---|
| **iPadOS / Safari** | **26 oder neuer** (dort gibt es „WebGPU“, das braucht die KI) |
| **Bearing Mini** | jedes neuere iPad · ~1,6 GB Speicher |
| **Bearing** (Standard) | iPad Air / Pro / mini ab ca. 2021 · ~2,2 GB |
| **Bearing Pro** und **Vision** | iPad mit M-Chip · ~4 GB |

Wenn Safari die Seite neu lädt oder „Zu wenig Speicher“ meldet: oben ein kleineres Modell wählen. Heruntergeladene Modelle kannst du im Modell-Menü über den Papierkorb wieder löschen.

---

## Ehrlich gesagt: Was eine KI auf dem Gerät kann und was nicht

- **Kleiner als ChatGPT & Co.:** Modelle, die auf ein iPad passen, haben 1–4 Milliarden Parameter. Große Cloud-KIs haben ein Vielfaches davon. Bearing ist deshalb gut für Erklärungen, Zusammenfassungen und Fragen zu deinen PDFs. Bei komplizierten Fragen macht es aber eher Fehler. Darum zeigt es immer die Quellen.
- **Keine Google-Suche:** Google lässt sich ohne Google-Schlüssel nicht aus einer Website abfragen. Bearing sucht deshalb in **Wikipedia**, kostenlos und ohne Schlüssel. Weitere freie Quellen kannst du selbst hinzufügen (siehe unten).
- **Internet wird nur gebraucht für:** den einmaligen Download des Modells, die Wikipedia-Suche und beim ersten Bild-Upload die Daten der Texterkennung. Deine Fragen, PDFs und Bilder verlassen das Gerät nie. Nur die kurzen Suchbegriffe gehen an Wikipedia.

---

## Wie Bearing funktioniert

Die Website ist in **JavaScript** geschrieben, der Sprache, die jeder Browser versteht. Ein Server oder eine Installation ist nicht nötig.

```
Bearing/
├── index.html         ← Aufbau der Seite
├── style.css          ← Aussehen (Farben, Abstände, Animationen)
├── app.js             ← alles, was auf dem Bildschirm passiert
├── einstellungen.js   ← ALLE Einstellungen: Modelle, Verhalten, Suche
├── ki.js              ← das „Gehirn“: Modell laden, suchen, antworten
├── ki-worker.js       ← lässt die KI im Hintergrund rechnen
├── suche.js           ← Wikipedia-Suche
├── dateien.js         ← PDFs & Bilder lesen
├── icon.svg           ← das Logo
└── lib/               ← fertige Bausteine (nicht anfassen):
    ├── web-llm.js        KI im Browser ausführen (WebLLM)
    ├── pdf.min.mjs       PDFs lesen (pdf.js)
    └── tesseract…        Texterkennung in Bildern
```

### Was bei einer Frage passiert

```
 Du fragst: „Wie funktioniert eine Wärmepumpe?“  (+ evtl. ein PDF)
        │
        ▼
 1. Modell laden ─────────── beim 1. Mal Download, danach aus dem Speicher
        │
        ▼
 2. Die KI überlegt Suchbegriffe ─── z.B. „Wärmepumpe Funktionsweise“
        │
        ▼
 3. Wikipedia durchsuchen ─── die besten Artikel werden komplett gelesen
        │
        ▼
 4. Passende Textstellen auswählen ─── aus Wikipedia UND deinen Dateien,
        │                              nummeriert als [1], [2], [3] …
        ▼
 5. Die KI schreibt die Antwort und zitiert mit [1], [2] …
        │
        ▼
 Jeder neue Buchstabe blendet in 0,22 s von 0 auf 1 ein.
 Die Nummern werden zu klickbaren Quellen.
```

**Unterhaltungen** werden im Browser gespeichert (`localStorage`), das KI-Modell im Browser-Speicher (Cache). Beides bleibt auf dem Gerät.

**Die Buchstaben-Animation** steht in `app.js`, Abschnitt 6: Bearing merkt sich für jeden Buchstaben, wann er erschienen ist. Neue Buchstaben bekommen ein `<span class="b">`, und die CSS-Animation `einblenden` in `style.css` blendet sie ein.

---

## Anpassen und erweitern

> **Tipp fürs iPad:** Du kannst jede Datei direkt auf github.com bearbeiten (Datei öffnen → Stift-Symbol → *Commit changes*). Nach ca. 1 Minute ist die Änderung auf deiner Bearing-Seite live.

### Einstellungen → `einstellungen.js`

```js
export const STANDARD_MODELL = "standard";   // welches Modell beim Start ausgewählt ist
export const MAX_ANTWORT = 1200;              // maximale Länge einer Antwort
export const MAX_QUELLENTEXT = 6000;          // wie viel Quellentext die KI pro Frage liest
export const WIKIPEDIA_SPRACHEN = ["de", "en"];
export const SYSTEM_PROMPT = `...`;           // wie sich Bearing verhalten soll
```

### Ein anderes KI-Modell hinzufügen

In `einstellungen.js` einen Eintrag in `MODELLE` kopieren:

```js
{
  id: "llama",                              // frei wählbar
  name: "Bearing Llama",                    // Name im Menü
  beschreibung: "Llama 3.2 · 3 B",
  webllm: "Llama-3.2-3B-Instruct-{q}-MLC",  // Name des Modells bei WebLLM
  speicherGB: 2.3,
},
```

Welche Modelle es gibt, steht in der Liste von WebLLM: https://github.com/mlc-ai/web-llm/blob/main/src/config.ts (nach `model_id` suchen). Das `{q}` setzt Bearing automatisch passend zu deinem Gerät ein. Ein paar Beispiele:

| Modell | `webllm` |
|---|---|
| Llama 3.2 1B (sehr klein) | `Llama-3.2-1B-Instruct-{q}-MLC` |
| Qwen 3.5 9B (sehr groß) | `Qwen3.5-9B-{q}-MLC` |
| Gemma 2 2B | `gemma-2-2b-it-{q}-MLC` |
| Phi 3.5 mini | `Phi-3.5-mini-instruct-{q}-MLC` |

Bei Qwen-Modellen `denkenAus: true` setzen. Bei Modellen, die Bilder verstehen, `sehen: true` setzen.

### Eine weitere Suchquelle hinzufügen → `suche.js`

Jede Quelle ist eine Funktion, die eine Liste von Treffern zurückgibt:

```js
async function meineQuelle(anfrage) {
  const daten = await fetch("https://…?q=" + encodeURIComponent(anfrage)).then((r) => r.json());
  return daten.ergebnisse.map((e) => ({ titel: e.title, url: e.url, text: e.text }));
}
```

Danach unten in die Liste `QUELLEN` eintragen. Wichtig: Die Seite muss Abfragen aus dem Browser erlauben („CORS“). Gut geeignet sind zum Beispiel:

- **Wikinews / Wiktionary / Wikivoyage**: gleiche Schnittstelle wie Wikipedia, nur andere Adresse
- **OpenAlex**: wissenschaftliche Artikel
- **Open Library**: Bücher

### Design ändern → `style.css`

```css
--akzent-1: #8b6bff;   /* Violett */
--akzent-2: #4ef0d2;   /* Türkis  */
```

Geschwindigkeit der Buchstaben-Animation in `app.js`:

```js
const DAUER = 220;   // Dauer des Einblendens pro Buchstabe (ms)
const STAFFEL = 7;   // Abstand zwischen zwei Buchstaben (ms)
```

### Startvorschläge → `app.js`

Nach `VORSCHLAEGE` suchen und eigene Beispiel-Fragen eintragen.

---

## Am Computer testen (optional)

Die Seite muss über einen kleinen Webserver geöffnet werden, ein Doppelklick auf `index.html` reicht nicht. Zum Beispiel mit:

```bash
npx serve .
```

Dann `http://localhost:3000` in Chrome, Edge oder Safari öffnen.

---

## Bausteine & Lizenzen

- [WebLLM](https://github.com/mlc-ai/web-llm): führt KI-Modelle im Browser aus (Apache 2.0)
- [pdf.js](https://github.com/mozilla/pdf.js): liest PDFs (Apache 2.0)
- [Tesseract.js](https://github.com/naptha/tesseract.js): erkennt Text in Bildern (Apache 2.0)
- KI-Modelle: Qwen 3.5 (Alibaba) und Phi 3.5 Vision (Microsoft). Ihre Lizenzen stehen auf den jeweiligen Modellseiten bei Hugging Face (huggingface.co/mlc-ai)

Die Lizenztexte liegen im Ordner `lib/`.
