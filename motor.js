// ============================================================
//  motor.js  –  Lässt die KI auf dem Gerät laufen
// ============================================================
//
//  Zwei Motoren, gleiche Bedienung:
//    gpu -> WebLLM  (lib/web-llm.js)  – schnell, braucht WebGPU
//    cpu -> wllama  (lib/wllama.js)   – läuft überall
//
//  Benutzung:
//    await lade(modell, (anteil, text) => …)
//    for await (const stueck of schreibe({ nachrichten, maxTokens })) …

const GPU_GESPEICHERT = "bearing.gespeichert.";
let f16 = true;
let geraet = null;          // { gpu: true/false, grund }
let aktuell = null;         // { modell, motor, engine }
let abbruch = null;

// ---------- Was kann dieses Gerät? ----------
export async function pruefeGeraet() {
  if (geraet) return geraet;
  geraet = { gpu: false, grund: "" };
  try {
    if (navigator.gpu) {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        f16 = adapter.features.has("shader-f16");
        geraet.gpu = true;
      } else geraet.grund = "Keine passende Grafikeinheit gefunden";
    } else geraet.grund = "Browser ohne WebGPU";
  } catch (e) {
    geraet.grund = "WebGPU nicht verfügbar";
  }
  return geraet;
}

const webllmId = (m) => m.webllm.replace("{q}", f16 ? "q4f16_1" : "q4f32_1");

// Merkt sich, welche Modelle schon heruntergeladen sind
export function istGespeichert(m) {
  return localStorage.getItem(GPU_GESPEICHERT + m.id) === "ja";
}

export async function loesche(m) {
  if (aktuell?.modell.id === m.id) await entlade();
  if (m.motor === "gpu") {
    const webllm = await import("./lib/web-llm.js");
    await webllm.deleteModelAllInfoInCache(webllmId(m));
  } else {
    const w = await wllamaInstanz();
    await w.cacheManager.deleteMany((e) => JSON.stringify(e).includes(m.gguf.file));
  }
  localStorage.removeItem(GPU_GESPEICHERT + m.id);
}

async function entlade() {
  try {
    if (aktuell?.motor === "gpu") await aktuell.engine.unload();
    else if (aktuell) await aktuell.engine.exit();
  } catch {}
  if (aktuell?.motor === "cpu") cpuInstanz = null;
  aktuell = null;
}

// ---------- Laden ----------
let gpuEngine = null;
let cpuInstanz = null;

async function wllamaInstanz() {
  if (!cpuInstanz) {
    const { Wllama } = await import("./lib/wllama.js");
    cpuInstanz = new Wllama(
      { default: new URL("./lib/wllama.wasm", import.meta.url).href },
      { suppressNativeLog: true, allowOffline: true },
    );
  }
  return cpuInstanz;
}

export async function lade(m, fortschritt = () => {}) {
  if (aktuell?.modell.id === m.id) return;
  await pruefeGeraet();

  if (m.motor === "gpu") {
    const webllm = await import("./lib/web-llm.js");
    const melde = (r) => fortschritt(r.progress, r.text);
    if (aktuell?.motor === "cpu") await entlade();
    if (!gpuEngine) {
      const worker = new Worker(new URL("./ki-worker.js", import.meta.url), { type: "module" });
      gpuEngine = await webllm.CreateWebWorkerMLCEngine(worker, webllmId(m), { initProgressCallback: melde });
    } else {
      gpuEngine.setInitProgressCallback(melde);
      await gpuEngine.reload(webllmId(m));
    }
    aktuell = { modell: m, motor: "gpu", engine: gpuEngine };
  } else {
    if (aktuell) await entlade();
    const w = await wllamaInstanz();
    await w.loadModelFromHF(m.gguf, {
      n_ctx: 4096,
      n_gpu_layers: 0,
      progressCallback: ({ loaded, total }) => fortschritt(total ? loaded / total : 0, ""),
    });
    aktuell = { modell: m, motor: "cpu", engine: w };
  }
  localStorage.setItem(GPU_GESPEICHERT + m.id, "ja");
  fortschritt(1, "");
}

// ---------- Text erzeugen ----------
// Gibt die Antwort Stück für Stück zurück. "Nachdenk"-Teile <think>…</think> werden ausgeblendet.
export async function* schreibe({ nachrichten, maxTokens = 1000, temperatur = 0.4 }) {
  const { motor, engine, modell } = aktuell;
  abbruch = new AbortController();
  let strom;
  if (motor === "gpu") {
    strom = await engine.chat.completions.create({
      messages: nachrichten,
      stream: true,
      max_tokens: maxTokens,
      temperature: temperatur,
      ...(modell.denkenAus ? { extra_body: { enable_thinking: false } } : {}),
    });
  } else {
    strom = await engine.createChatCompletion({
      messages: nachrichten.map((n) => ({ ...n, content: typeof n.content === "string" ? n.content : n.content.find((t) => t.type === "text")?.text || "" })),
      stream: true,
      max_tokens: maxTokens,
      temperature: temperatur,
      abortSignal: abbruch.signal,
    });
  }

  let roh = "", gezeigt = 0;
  try {
    for await (const teil of strom) {
      roh += teil.choices?.[0]?.delta?.content || "";
      const sichtbar = roh.replace(/<think>[\s\S]*?(<\/think>\s*|$)/g, "").replace(/<[a-z/]*$/, "").replace(/^\s+/, "");
      if (sichtbar.length > gezeigt) {
        yield sichtbar.slice(gezeigt);
        gezeigt = sichtbar.length;
      }
    }
  } catch (e) {
    if (e?.name !== "AbortError" && !abbruch.signal.aborted) throw e;
  }
}

// Kurze Antwort am Stück (z.B. für Suchbegriffe)
export async function frageKurz(nachrichten, maxTokens = 48) {
  let text = "";
  for await (const s of schreibe({ nachrichten, maxTokens, temperatur: 0 })) text += s;
  return text.trim();
}

export function stoppe() {
  abbruch?.abort();
  if (aktuell?.motor === "gpu") aktuell.engine.interruptGenerate();
}
