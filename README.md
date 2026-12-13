<p align="center">
  <img src="static/icon.svg" width="96" alt="Bearing">
</p>

<h1 align="center">Bearing</h1>
<p align="center">Ein Recherche-Assistent, der das Web durchsucht, die Seiten liest und jede Antwort mit Quellen belegt.</p>

---

## Was Bearing kann

- **Durchsucht das Web**, statt aus dem Gedächtnis zu raten: bis zu 15 Suchanfragen pro Frage (mit unterschiedlichen Formulierungen) und bis zu 10 Seiten, die vollständig gelesen werden.
- **Gibt immer Quellen an**: kleine Nummern direkt im Text ① ② und darunter Karten mit allen Quellen. Weitere durchsuchte Seiten lassen sich aufklappen.
- **Zeigt die Recherche live**: welche Suchanfragen laufen und welche Seiten gerade gelesen werden.
- **Blendet jeden Buchstaben ein**: Transparenz geht schnell von 0 auf 1.
- **Unterhaltungen**: neue Unterhaltung, durchsuchen, umbenennen (Doppelklick), anpinnen, löschen, alles löschen.
- **Antworten**: kopieren (mit Quellen), neu generieren. Doppelklick auf deine eigene Frage = bearbeiten.
- **Modellwahl** oben links: Bearing Pro, Bearing, Bearing Flash und ein Demo-Modus ohne API-Schlüssel.
- **Export** einer Unterhaltung als Markdown-Datei.
- **Helles und dunkles Design**, funktioniert auch auf dem Handy.
- **Tastenkürzel**: `Enter` sendet, `Shift + Enter` macht eine neue Zeile, `Strg/⌘ + K` öffnet eine neue Unterhaltung, `Esc` stoppt.

---

## Starten (in 3 Schritten)

Du brauchst **Python 3.10 oder neuer** ([python.org](https://www.python.org/downloads/)).

**1. Herunterladen**

```bash
git clone https://github.com/Loris6/Bearing.git
cd Bearing
```

**2. API-Schlüssel einrichten** (damit Bearing echt suchen kann)

Am einfachsten meldest du dich mit der Anthropic-CLI im Browser an. Dafür brauchst du keinen Schlüssel:

```bash
ant auth login
```

Oder du legst unter [platform.claude.com](https://platform.claude.com) einen API-Schlüssel an und setzt ihn als Umgebungsvariable:

```bash
# Mac / Linux
export ANTHROPIC_API_KEY="dein-schlüssel"

# Windows (PowerShell)
$env:ANTHROPIC_API_KEY="dein-schlüssel"
```

> Ohne Schlüssel funktioniert nur das **Demo**-Modell. Damit kannst du dir das Design und die Animation ansehen.

**3. Starten**

- **Mac / Linux:** `./start.sh`
- **Windows:** Doppelklick auf `start.bat`

Danach im Browser öffnen: **http://localhost:5000**

<details>
<summary>Ohne Startskript (manuell)</summary>

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```
</details>

---

## Wie Bearing funktioniert

Bearing ist in **Python** geschrieben, eine der einfachsten Programmiersprachen. Die Webseite besteht aus normalem HTML, CSS und JavaScript.

```
bearing/
├── app.py              ← der Server (startet alles)
├── config.py           ← ALLE Einstellungen: Modelle, Suchtiefe, Verhalten
├── anbieter/
│   ├── __init__.py     ← Liste aller KI-Anbieter
│   ├── claude.py       ← Verbindung zu Claude inkl. Websuche & Quellen
│   └── demo.py         ← Demo-Modus und Vorlage für eigene Anbieter
└── static/
    ├── index.html      ← Aufbau der Seite
    ├── style.css       ← Aussehen (Farben, Abstände, Animationen)
    ├── app.js          ← alles, was im Browser passiert
    └── icon.svg        ← das Logo
```

### Was bei einer Frage passiert

```
 Du tippst eine Frage
        │
        ▼
 static/app.js ──── schickt den Verlauf an ───▶  app.py  (/api/chat)
                                                     │
                                                     ▼
                                          anbieter/claude.py
                                                     │
                                  Claude bekommt 2 Werkzeuge:
                                  • web_search → sucht im Internet
                                  • web_fetch  → liest ganze Webseiten
                                                     │
                       Claude sucht mehrmals, liest Seiten, vergleicht
                       und schreibt die Antwort mit Quellenangaben
                                                     │
 static/app.js ◀── Stück für Stück zurück (Streaming) ┘
        │
        ▼
 Jeder neue Buchstabe wird mit einer kurzen Einblend-Animation angezeigt,
 Quellen erscheinen als Nummern im Text und als Karten darunter.
```

**Streaming:** Der Server schickt die Antwort nicht erst am Ende, sondern in vielen kleinen Paketen. Jedes Paket ist ein kleines JSON-Objekt mit einem `typ`:

| typ        | Bedeutung                                       |
|------------|-------------------------------------------------|
| `status`   | kurzer Hinweis, z.B. „Denkt nach …“             |
| `schritt`  | eine Suchanfrage oder eine Seite, die gelesen wird |
| `gefunden` | ein Suchtreffer                                  |
| `text`     | ein Stück der Antwort                            |
| `zitate`   | die Quellen für den letzten Textabschnitt        |
| `fehler`   | etwas ist schiefgegangen                         |
| `fertig`   | die Antwort ist komplett                         |

**Unterhaltungen** werden im Browser gespeichert (`localStorage`). Es gibt keine Datenbank, und nach einem Neustart des Servers ist alles noch da.

**Die Buchstaben-Animation** (in `static/app.js`, Abschnitt 6): Für jeden Buchstaben merkt sich Bearing, wann er erschienen ist. Neue Buchstaben bekommen ein `<span class="b">`, und die CSS-Animation `einblenden` in `style.css` blendet sie in 0,22 Sekunden von Transparenz 0 auf 1 ein. Fertig eingeblendete Buchstaben werden wieder zu normalem Text, damit die Seite schnell bleibt.

> **Hinweis zur Suche:** Bearing nutzt die Websuche von Anthropic. Sie durchsucht das öffentliche Internet, so wie Google auch, ist aber nicht die Google-Suche selbst. Wie du Google direkt anbindest, steht unten unter „Eigene Werkzeuge“.

---

## Anpassen und erweitern

### Einstellungen ändern → `config.py`

```python
STANDARD_MODELL = "claude-opus-5-5"   # welches Modell beim Start ausgewählt ist
MAX_SUCHEN = 15                       # wie oft pro Antwort gesucht werden darf
MAX_SEITEN_LESEN = 10                 # wie viele Seiten komplett gelesen werden dürfen
AUFWAND = "high"                      # "low" = schnell & günstig … "max" = maximal gründlich
SYSTEM_PROMPT = """..."""             # wie sich Bearing verhalten soll (Persönlichkeit, Regeln)
```

Nach jeder Änderung den Server neu starten (`Strg + C`, dann wieder `python app.py`).

### Ein weiteres Claude-Modell hinzufügen

In `config.py` einfach einen Eintrag in `MODELLE` kopieren:

```python
{
    "id": "claude-fable-5-2",           # die Modell-ID von Anthropic
    "name": "Bearing Ultra",            # Name im Menü
    "beschreibung": "Claude Fable 5.2 · das stärkste Modell",
    "anbieter": "claude",               # welche Datei in anbieter/ zuständig ist
},
```

Fertig, das Modell erscheint sofort im Menü.

### Ein Modell einer anderen Firma einbauen (z.B. OpenAI, Mistral, ein lokales Modell)

Jeder Anbieter ist **eine Datei** mit **einer Funktion** `antworte(verlauf, modell_id)`. Die Funktion bekommt den Verlauf und gibt die Antwort mit `yield` Stück für Stück zurück.

**1.** `anbieter/demo.py` kopieren, z.B. als `anbieter/meinanbieter.py`:

```python
def antworte(verlauf, modell_id):
    # verlauf = [{"rolle": "nutzer", "text": "..."}, {"rolle": "bearing", "text": "..."}, ...]

    # Hier die API der anderen Firma aufrufen (siehe deren Dokumentation)
    # und jedes Textstück so zurückgeben:
    for stueck in ...:
        yield {"typ": "text", "text": stueck}

    # Quellen kannst du so anhängen (erscheinen als ① ② im Text):
    yield {"typ": "zitate", "quellen": [{"url": "https://…", "titel": "…"}]}
```

**2.** In `anbieter/__init__.py` eintragen:

```python
from . import claude, demo, meinanbieter

ANBIETER = {
    "claude": claude.antworte,
    "demo": demo.antworte,
    "meinanbieter": meinanbieter.antworte,
}
```

**3.** In `config.py` ein Modell mit `"anbieter": "meinanbieter"` hinzufügen.

Die Oberfläche musst du dafür nicht anfassen. Sie zeigt alles an, was im richtigen Format ankommt.

### Eigene Werkzeuge (z.B. Google-Suche direkt, Wetter, Rechner)

In `anbieter/claude.py` steht die Funktion `werkzeuge()`. Dort kannst du weitere Werkzeuge hinzufügen. Eigene Werkzeuge (etwa die *Google Custom Search API*) beschreibst du mit Name, Beschreibung und Eingabefeldern. Claude entscheidet dann selbst, wann es sie aufruft, und dein Python-Code führt sie aus. Wie das genau geht, steht in der Anthropic-Dokumentation unter *Tool use*: https://platform.claude.com/docs

### Design ändern → `static/style.css`

Ganz oben stehen die Farben als Variablen:

```css
--akzent-1: #8b6bff;   /* Violett */
--akzent-2: #4ef0d2;   /* Türkis  */
```

Die Geschwindigkeit der Buchstaben-Animation stellst du in `static/app.js` ein:

```js
const DAUER = 220;   // Dauer des Einblendens pro Buchstabe (ms)
const STAFFEL = 7;   // Abstand zwischen zwei Buchstaben (ms)
```

### Startvorschläge ändern → `static/app.js`

Suche nach `VORSCHLAEGE` und trage deine eigenen Beispiel-Fragen ein.

---

## Ideen für später

- Konten und Speichern der Unterhaltungen auf dem Server (z.B. mit SQLite)
- Bilder und PDFs hochladen (Claude kann beides lesen)
- Spracheingabe über das Mikrofon
- „Tiefe Recherche“-Knopf, der `AUFWAND` auf `"max"` und `MAX_SUCHEN` auf 30 stellt
- Online stellen (z.B. auf Render, Railway oder einem eigenen Server). Den API-Schlüssel dabei nie in den Code schreiben, sondern immer als Umgebungsvariable setzen.

---

## Hinweise

- Bearing Pro und Bearing haben ein automatisches **Ausweich-Modell**: Lehnt das Modell eine Anfrage ab, springt serverseitig ein anderes Claude-Modell ein.
- Die Kosten richten sich nach der Nutzung deines Anthropic-Kontos. Bearing Flash ist am günstigsten.
- `app.py` nutzt den Entwicklungs-Server von Flask. Für zu Hause reicht das. Für den Betrieb im Internet nimmst du einen richtigen Server wie `gunicorn`.
