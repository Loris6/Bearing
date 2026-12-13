# ============================================================
#  app.py  –  Der Server von Bearing
# ============================================================
#
#  Starten:   python app.py
#  Öffnen:    http://localhost:5000
#
#  Der Server macht nur drei Dinge:
#    1.  /              -> liefert die Webseite (Ordner static/)
#    2.  /api/modelle   -> sagt dem Browser, welche Modelle es gibt
#    3.  /api/chat      -> nimmt eine Frage an und streamt die Antwort zurück

import json

import anthropic
from flask import Flask, Response, jsonify, request, send_from_directory, stream_with_context

import config
from anbieter import ANBIETER

app = Flask(__name__, static_folder="static", static_url_path="")


@app.get("/")
def startseite():
    return send_from_directory("static", "index.html")


@app.get("/api/modelle")
def modelle():
    liste = [
        {"id": m["id"], "name": m["name"], "beschreibung": m["beschreibung"]}
        for m in config.MODELLE
    ]
    return jsonify({"modelle": liste, "standard": config.STANDARD_MODELL})


@app.post("/api/chat")
def chat():
    daten = request.get_json(force=True)
    verlauf = daten.get("verlauf", [])
    modell_id = daten.get("modell", config.STANDARD_MODELL)

    modell = next((m for m in config.MODELLE if m["id"] == modell_id), None)
    if modell is None or not verlauf:
        return jsonify({"fehler": "Ungültige Anfrage"}), 400

    antworte = ANBIETER[modell["anbieter"]]

    def ereignisse():
        try:
            for ereignis in antworte(verlauf, modell_id):
                yield sende(ereignis)
        except anthropic.AuthenticationError:
            yield sende({"typ": "fehler", "text": "Kein gültiger API-Schlüssel. Siehe README.md → „API-Schlüssel“."})
        except anthropic.RateLimitError:
            yield sende({"typ": "fehler", "text": "Zu viele Anfragen – bitte kurz warten."})
        except anthropic.APIConnectionError:
            yield sende({"typ": "fehler", "text": "Keine Verbindung zur KI. Internet prüfen."})
        except anthropic.APIStatusError as fehler:
            yield sende({"typ": "fehler", "text": f"Fehler der KI ({fehler.status_code}): {fehler.message}"})
        except Exception as fehler:  # alles andere, z.B. fehlender Schlüssel
            text = str(fehler)
            if "authentication" in text.lower():
                text = "Kein API-Schlüssel gefunden. Siehe README.md → „API-Schlüssel“ – oder wähle oben das Demo-Modell."
            yield sende({"typ": "fehler", "text": text})
        yield sende({"typ": "fertig"})

    return Response(
        stream_with_context(ereignisse()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def sende(ereignis):
    """Verpackt ein Ereignis im Format 'Server-Sent Events'."""
    return f"data: {json.dumps(ereignis, ensure_ascii=False)}\n\n"


if __name__ == "__main__":
    print(f"\n  ◆ Bearing läuft auf  http://localhost:{config.PORT}\n")
    app.run(host="127.0.0.1", port=config.PORT, threaded=True)
