# ============================================================
#  config.py  –  Alle Einstellungen von Bearing an EINEM Ort
# ============================================================
#
#  Hier kannst du ganz einfach:
#    - neue Modelle hinzufügen (einfach einen Eintrag in MODELLE kopieren)
#    - das Standard-Modell ändern
#    - einstellen, wie gründlich Bearing im Internet sucht
#
#  "anbieter" sagt, welche Datei im Ordner  anbieter/  das Modell bedient.
#  z.B.  "anbieter": "claude"  ->  anbieter/claude.py

MODELLE = [
    {
        "id": "claude-opus-5-5",
        "name": "Bearing Pro",
        "beschreibung": "Claude Opus 5.5 · gründlichste Recherche",
        "anbieter": "claude",
    },
    {
        "id": "claude-sonnet-5-5",
        "name": "Bearing",
        "beschreibung": "Claude Sonnet 5.5 · schnell & stark",
        "anbieter": "claude",
    },
    {
        "id": "claude-haiku-5-5",
        "name": "Bearing Flash",
        "beschreibung": "Claude Haiku 5.5 · blitzschnell & günstig",
        "anbieter": "claude",
    },
    {
        "id": "demo",
        "name": "Demo",
        "beschreibung": "Ohne API-Schlüssel · zum Ausprobieren",
        "anbieter": "demo",
    },
]

# Welches Modell ist beim Start ausgewählt?
STANDARD_MODELL = "claude-opus-5-5"

# Wie oft darf Bearing pro Antwort maximal im Web suchen bzw. Seiten lesen?
MAX_SUCHEN = 15
MAX_SEITEN_LESEN = 10

# Wie viel "Mühe" gibt sich das Modell? ("low", "medium", "high", "xhigh", "max")
AUFWAND = "high"

# Der Port, unter dem Bearing läuft  ->  http://localhost:5000
PORT = 5000

# Die Grundanweisung (System-Prompt): So soll sich Bearing verhalten.
SYSTEM_PROMPT = """Du bist Bearing, ein Recherche-Assistent.

So arbeitest du:
- Beantworte Fragen zu Fakten, Nachrichten, Personen, Produkten, Preisen, Zahlen
  oder allem, was sich ändern kann, IMMER mit einer Websuche – nie aus dem Gedächtnis.
- Suche gründlich: mehrere Suchanfragen mit unterschiedlichen Formulierungen
  (auch auf Englisch, wenn das hilft), und lies die wichtigsten Seiten vollständig,
  bevor du antwortest.
- Vergleiche Quellen. Wenn sie sich widersprechen, sag das offen.
- Stütze jede Aussage auf Quellen. Bevorzuge Primärquellen und seriöse Seiten.
- Bei reinem Smalltalk, Rechenaufgaben oder kreativem Schreiben brauchst du nicht zu suchen.
- Antworte in der Sprache des Nutzers, klar gegliedert, mit Markdown
  (Überschriften, Listen, **fett**), aber ohne unnötige Längen.
"""
