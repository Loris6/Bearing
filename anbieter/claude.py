# ============================================================
#  anbieter/claude.py  –  Verbindung zu Claude (Anthropic)
# ============================================================
#
#  Diese Datei schickt die Frage an Claude und gibt die Antwort
#  Stück für Stück ("gestreamt") zurück.
#
#  Claude bekommt zwei Werkzeuge:
#    - web_search : sucht im Internet (beliebig viele Suchanfragen, siehe config.py)
#    - web_fetch  : öffnet eine Webseite und liest sie komplett
#
#  Alles, was diese Funktion mit  yield {...}  zurückgibt, landet live im Browser.
#  Mögliche Ereignisse:
#    {"typ": "status", "text": "..."}          -> kleiner Hinweis ("Denkt nach …")
#    {"typ": "schritt", "art": "suche", "text": "..."}   -> eine Suchanfrage
#    {"typ": "schritt", "art": "lesen", "text": "url"}   -> eine Seite wird gelesen
#    {"typ": "gefunden", "url": "...", "titel": "..."}   -> ein Suchergebnis
#    {"typ": "text", "text": "..."}            -> ein Stück der Antwort
#    {"typ": "zitate", "quellen": [...]}       -> Quellen für den letzten Absatz
#    {"typ": "fehler", "text": "..."}          -> etwas ist schiefgelaufen

import anthropic

import config

_client = None


def hole_client():
    """Erstellt den Claude-Client nur einmal und merkt ihn sich."""
    global _client
    if _client is None:
        # Liest den Schlüssel automatisch aus ANTHROPIC_API_KEY
        # (oder aus der Anmeldung per  ant auth login).
        _client = anthropic.Anthropic()
    return _client


# Diese Modelle bekommen ein automatisches Ausweich-Modell, falls sie
# eine Anfrage ablehnen (Sicherheitsfilter). Haiku unterstützt das nicht.
MIT_AUSWEICHMODELL = {"claude-opus-5-5", "claude-sonnet-5-5"}


def werkzeuge():
    return [
        {"type": "web_search_20260318", "name": "web_search", "max_uses": config.MAX_SUCHEN},
        {
            "type": "web_fetch_20260318",
            "name": "web_fetch",
            "max_uses": config.MAX_SEITEN_LESEN,
            "citations": {"enabled": True},
        },
    ]


def antworte(verlauf, modell_id):
    # Unser Verlauf -> Format, das Claude versteht
    nachrichten = [
        {"role": "user" if m["rolle"] == "nutzer" else "assistant", "content": m["text"]}
        for m in verlauf
    ]

    container_id = None

    # Lange Recherchen können vom Server "pausiert" werden (pause_turn).
    # Dann schicken wir die bisherige Antwort zurück und Claude macht weiter.
    for _runde in range(8):
        parameter = {
            "model": modell_id,
            "max_tokens": 64000,
            "system": config.SYSTEM_PROMPT,
            "messages": nachrichten,
            "tools": werkzeuge(),
            "thinking": {"type": "adaptive"},
            "output_config": {"effort": config.AUFWAND},
        }
        if container_id:
            parameter["container"] = container_id
        if modell_id in MIT_AUSWEICHMODELL:
            parameter["betas"] = ["server-side-fallback-2026-07-01"]
            parameter["fallbacks"] = "default"

        zitate = []
        with hole_client().beta.messages.stream(**parameter) as stream:
            for ereignis in stream:
                art = ereignis.type

                if art == "content_block_start":
                    block = ereignis.content_block
                    if block.type == "thinking":
                        yield {"typ": "status", "text": "Denkt nach …"}
                    elif block.type == "server_tool_use":
                        if block.name == "web_search":
                            yield {"typ": "status", "text": "Durchsucht das Web …"}
                        elif block.name == "web_fetch":
                            yield {"typ": "status", "text": "Liest Quellen …"}
                    elif block.type == "text":
                        zitate = []

                elif art == "text":
                    yield {"typ": "text", "text": ereignis.text}

                elif art == "citation":
                    url = getattr(ereignis.citation, "url", None)
                    if url:
                        zitate.append({"url": url, "titel": getattr(ereignis.citation, "title", "") or url})

                elif art == "content_block_stop":
                    yield from _block_fertig(ereignis.content_block, zitate)

            antwort = stream.get_final_message()

        if antwort.container:
            container_id = antwort.container.id

        if antwort.stop_reason == "pause_turn":
            nachrichten = nachrichten + [{"role": "assistant", "content": antwort.content}]
            continue

        if antwort.stop_reason == "refusal":
            yield {"typ": "fehler", "text": "Diese Anfrage wurde vom Modell abgelehnt."}
        elif antwort.stop_reason == "max_tokens":
            yield {"typ": "fehler", "text": "Die Antwort war zu lang und wurde abgeschnitten."}
        return


def _block_fertig(block, zitate):
    """Wird aufgerufen, wenn ein Abschnitt der Antwort komplett ist."""
    if block.type == "server_tool_use":
        eingabe = block.input if isinstance(block.input, dict) else {}
        if block.name == "web_search" and eingabe.get("query"):
            yield {"typ": "schritt", "art": "suche", "text": eingabe["query"]}
        elif block.name == "web_fetch" and eingabe.get("url"):
            yield {"typ": "schritt", "art": "lesen", "text": eingabe["url"]}

    elif block.type == "web_search_tool_result":
        # Erfolg = Liste von Treffern, Fehler = ein einzelnes Objekt
        if isinstance(block.content, list):
            for treffer in block.content:
                yield {"typ": "gefunden", "url": treffer.url, "titel": treffer.title}

    elif block.type == "web_fetch_tool_result":
        inhalt = block.content
        url = getattr(inhalt, "url", None)
        if url:
            dokument = getattr(inhalt, "content", None)
            titel = getattr(dokument, "title", None) or url
            yield {"typ": "gefunden", "url": url, "titel": titel}

    elif block.type == "text" and zitate:
        # Jede Quelle nur einmal pro Absatz
        einmalig = list({z["url"]: z for z in zitate}.values())
        yield {"typ": "zitate", "quellen": einmalig}
