// Hier läuft die KI im Hintergrund, damit die Seite flüssig bleibt.
import { WebWorkerMLCEngineHandler } from "./lib/web-llm.js";

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (nachricht) => handler.onmessage(nachricht);
