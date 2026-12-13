# ============================================================
#  anbieter/demo.py  –  Demo-Anbieter UND Vorlage für eigene Anbieter
# ============================================================
#
#  Dieser Anbieter braucht keinen API-Schlüssel und kein Internet.
#  Er zeigt nur, wie das Interface funktioniert.
#
#  Willst du ein anderes Modell (z.B. von einer anderen Firma) einbauen?
#  Dann kopiere diese Datei, gib ihr einen neuen Namen und ersetze den
#  Inhalt von antworte() durch den Aufruf der jeweiligen API.
#  Wichtig ist nur: Gib die Antwort mit  yield {"typ": "text", "text": ...}  zurück.

import time


def antworte(verlauf, modell_id):
    frage = verlauf[-1]["text"]

    yield {"typ": "status", "text": "Denkt nach …"}
    time.sleep(0.6)

    antwort = (
        "## Hallo von Bearing 👋\n\n"
        f"Du hast gefragt: **{frage[:120]}**\n\n"
        "Das hier ist nur der **Demo-Modus** – er sucht nicht im Internet und "
        "hat deshalb auch keine Quellen. So siehst du aber, wie die Antwort "
        "Buchstabe für Buchstabe eingeblendet wird.\n\n"
        "Um echte Recherchen zu starten:\n\n"
        "1. Lege einen API-Schlüssel an (siehe `README.md`)\n"
        "2. Starte Bearing neu\n"
        "3. Wähle oben ein anderes Modell, z.B. **Bearing Pro**\n"
    )

    # Text in kleinen Stücken senden – so wie eine echte KI
    for i in range(0, len(antwort), 4):
        yield {"typ": "text", "text": antwort[i:i + 4]}
        time.sleep(0.012)
