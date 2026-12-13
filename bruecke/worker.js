// ============================================================
//  bruecke/worker.js  –  Deine eigene Internet-Brücke für Bearing
// ============================================================
//
//  Das ist KEINE KI. Die Brücke holt nur Suchergebnisse und Webseiten ab,
//  weil Browser fremde Seiten nicht direkt auslesen dürfen.
//  Sie läuft kostenlos bei Cloudflare (100.000 Aufrufe pro Tag).
//
//  Einrichten (geht auch auf dem iPad/Handy):
//    1. dash.cloudflare.com → Workers & Pages → Create → Worker → "Hello World" → Deploy
//    2. "Edit code" → alles löschen → diese Datei hineinkopieren → Deploy
//    3. Die Adresse (z.B. https://bearing-bruecke.DEINNAME.workers.dev) in Bearing
//       unter Einstellungen → Internet eintragen.
//
//  Adressen:
//    /suche?q=…   -> { ergebnisse: [{ titel, url, auszug }] }
//    /lies?url=…  -> { titel, url, text }

const BROWSER = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  "Accept": "text/html,application/xhtml+xml",
  "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    try {
      if (url.pathname === "/suche") return json({ ergebnisse: await suche(url.searchParams.get("q") || "") });
      if (url.pathname === "/lies") return json(await lies(url.searchParams.get("url") || ""));
      return json({ hallo: "Bearing-Brücke läuft. Benutze /suche?q=… oder /lies?url=…" });
    } catch (fehler) {
      return json({ fehler: String(fehler.message || fehler) }, 502);
    }
  },
};

function json(daten, status = 200) {
  return new Response(JSON.stringify(daten), { status, headers: CORS });
}

// ---------- Suchen: DuckDuckGo, sonst Bing ----------
async function suche(q) {
  if (!q) return [];
  let ergebnisse = [];
  try {
    const html = await (await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q), { headers: BROWSER })).text();
    for (const block of html.split('class="result__body"').slice(1)) {
      const link = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!link) continue;
      let ziel = entities(link[1]);
      const uddg = ziel.match(/[?&]uddg=([^&]+)/);
      if (uddg) ziel = decodeURIComponent(uddg[1]);
      if (!/^https?:/.test(ziel) || /duckduckgo\.com\/y\.js/.test(ziel)) continue;
      const auszug = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
      ergebnisse.push({ titel: text(link[2]), url: ziel, auszug: auszug ? text(auszug[1]) : "" });
    }
  } catch {}

  if (!ergebnisse.length) {
    const html = await (await fetch("https://www.bing.com/search?setlang=de&q=" + encodeURIComponent(q), { headers: BROWSER })).text();
    for (const block of html.split('<li class="b_algo"').slice(1)) {
      const link = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!link) continue;
      let ziel = entities(link[1]);
      const u = ziel.match(/[?&]u=a1([^&]+)/);
      if (u) ziel = atob(u[1].replace(/-/g, "+").replace(/_/g, "/"));
      const auszug = block.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      ergebnisse.push({ titel: text(link[2]), url: ziel, auszug: auszug ? text(auszug[1]) : "" });
    }
  }
  return ergebnisse.slice(0, 8);
}

// ---------- Lesen: Seite laden und Text herauslösen ----------
async function lies(adresse) {
  if (!/^https?:\/\//.test(adresse)) throw new Error("Ungültige Adresse");
  const antwort = await fetch(adresse, { headers: BROWSER, redirect: "follow" });
  const art = antwort.headers.get("content-type") || "";
  const roh = await antwort.text();
  if (!art.includes("html")) return { titel: adresse, url: adresse, text: roh.slice(0, 40000) };

  const titel = text(roh.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || adresse);
  let html = roh.match(/<(article|main)[\s>][\s\S]*<\/\1>/i)?.[0] || roh.match(/<body[\s\S]*<\/body>/i)?.[0] || roh;
  html = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe|button)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|br)>|<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ");
  const inhalt = text(html, true)
    .split("\n").map((z) => z.trim()).filter((z) => z.length > 25 || /^- .{10,}/.test(z))
    .join("\n").replace(/\n{3,}/g, "\n\n");
  return { titel, url: antwort.url || adresse, text: inhalt.slice(0, 40000) };
}

function entities(s) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function text(html, zeilenBehalten = false) {
  const t = entities(html.replace(/<[^>]+>/g, " "));
  return zeilenBehalten ? t.replace(/[ \t]+/g, " ") : t.replace(/\s+/g, " ").trim();
}
