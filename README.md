# Bearing

**Zum Testen einfach öffnen:** https://loris6.github.io/Bearing/

Bearing ist eine Recherche-KI, die **komplett auf deinem Gerät läuft**, ohne KI-Dienst und ohne API-Schlüssel.
Sie sucht im Internet, öffnet die passenden Webseiten, liest sie durch und antwortet mit Quellen [1] [2].

- Läuft auf iPhone, iPad, Android, Mac und Windows, direkt im Browser. Es gibt nichts zu installieren.
- Beim ersten Mal wird die KI einmalig aufs Gerät geladen (0,4–4,5 GB). Danach startet sie direkt.
- Du kannst Bilder und PDFs anhängen. Sie werden auf dem Gerät gelesen.
- Tipp: In Safari „Teilen → Zum Home-Bildschirm“ wählen, dann sieht Bearing aus wie eine App.

---

## So funktioniert es

```
Frage ─► KI überlegt Suchbegriffe ─► Suche im Internet ─► beste Seiten lesen
      ─► passende Textstellen auswählen ─► KI schreibt Antwort mit [1] [2] …
```

| Datei | Aufgabe |
|---|---|
| `index.html` | Aufbau der Seite |
| `style.css` | Aussehen (Farben ganz oben als Variablen) |
| `app.js` | Alles, was du siehst: Chats, Animation, Anhänge, Quellen-Panel |
| `ki.js` | Das „Gehirn“: plant die Suche, liest Seiten, wählt Textstellen aus |
| `motor.js` | Startet das Modell: **Grafikeinheit** (WebGPU, schnell) oder **Prozessor** (überall) |
| `netz.js` | Suchen und Webseiten lesen |
| `dateien.js` | PDFs und Bilder lesen (Texterkennung) |
| `einstellungen.js` | **Hier änderst du am meisten:** Modelle, Anweisungen an die KI, Grenzen |
| `bruecke/worker.js` | Optional: deine eigene Internet-Brücke |
| `lib/` | Fertige Bausteine: WebLLM, wllama, pdf.js, Tesseract |

**Zwei Motoren:** Hat der Browser WebGPU (Chrome, Edge, Safari ab iOS 26), rechnet die Grafikeinheit, und das geht schnell.
Sonst rechnet der Prozessor. Das funktioniert auf jedem Gerät, ist aber langsamer. Bearing wählt das automatisch.

**Internet:** Browser dürfen fremde Webseiten nicht direkt auslesen. Deshalb holt ein „Leser“ die Seite ab:

1. Standard ist der kostenlose Leser `r.jina.ai`. Er braucht keine Anmeldung.
2. Wikipedia wird direkt abgefragt.
3. Optional kannst du eine eigene Brücke einrichten (siehe unten). Dann läuft alles über dich.

Die KI selbst läuft immer auf deinem Gerät. Ins Internet gehen nur die Suchbegriffe und die Adressen der Seiten, die gelesen werden.

---

## Eigene Brücke (optional, kostenlos)

1. Konto auf https://dash.cloudflare.com anlegen.
2. Gehe zu **Workers & Pages**, dann **Create**, dann **Worker**, und klicke auf **Deploy**.
3. Klicke **Edit code**, füge den Inhalt von `bruecke/worker.js` ein und klicke wieder **Deploy**.
4. Kopiere die Adresse, zum Beispiel `https://bearing.dein-name.workers.dev`.
5. In Bearing: **Einstellungen**, dann **Internet**, Adresse einfügen, dann **Testen**.

---

## Erweitern

**Anderes Modell hinzufügen:** in `einstellungen.js` einen Eintrag zu `MODELLE` hinzufügen.

```js
// Grafikeinheit (Liste: https://github.com/mlc-ai/web-llm → prebuiltAppConfig)
{ id: "llama", motor: "gpu", name: "Bearing Llama", beschreibung: "…", groesseGB: 2.3,
  webllm: "Llama-3.2-3B-Instruct-{q}-MLC" },

// Prozessor (jede GGUF-Datei von Hugging Face)
{ id: "cpu-gemma", motor: "cpu", name: "Bearing Gemma", beschreibung: "…", groesseGB: 0.8,
  gguf: { repo: "…/…-GGUF", file: "….gguf" } },
```

**Verhalten der KI ändern:** In `einstellungen.js` gibt es `systemPrompt()`. Das sind normale Sätze, die du einfach umschreiben kannst.

**Mehr Seiten lesen:** `MAX_SEITEN` und `MAX_QUELLENTEXT` in `einstellungen.js` erhöhen.

**Neue Vorschlagskarte:** In `app.js` gibt es die Liste `VORSCHLAEGE`. Kopiere dort eine Zeile und ändere den Text.

**Farben:** Ganz oben in `style.css` stehen `--hintergrund`, `--akzent` usw.

---

## Lizenzen

Die Bausteine in `lib/` stehen unter ihren eigenen Lizenzen (Apache-2.0 bzw. MIT, siehe `lib/LICENSE-*`).
