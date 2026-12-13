# ============================================================
#  anbieter/__init__.py  –  Liste aller Anbieter (KI-Firmen)
# ============================================================
#
#  Jeder Anbieter ist eine eigene Datei mit einer Funktion:
#
#      def antworte(verlauf, modell_id):
#          ...
#          yield {"typ": "text", "text": "Hallo"}
#
#  Um einen neuen Anbieter einzubauen:
#    1. Datei anlegen, z.B. anbieter/meinanbieter.py  (Vorlage: anbieter/demo.py)
#    2. Hier unten importieren und in ANBIETER eintragen
#    3. In config.py ein Modell mit  "anbieter": "meinanbieter"  hinzufügen

from . import claude, demo

ANBIETER = {
    "claude": claude.antworte,
    "demo": demo.antworte,
}
