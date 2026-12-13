// ============================================================
//  dateien.js  –  Bilder & PDFs lesen (alles auf dem Gerät)
// ============================================================
//
//  - PDF:  Text wird mit pdf.js herausgelesen. Gescannte PDFs (ohne Text)
//          werden per Texterkennung (OCR) gelesen.
//  - Bild: Text im Bild wird per OCR erkannt (Tesseract). Das Modell
//          "Bearing Vision" kann das Bild zusätzlich direkt ansehen.

let pdfjs = null;
let ocrWorker = null;

async function holePdfJs() {
  if (!pdfjs) {
    pdfjs = await import("./lib/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("./lib/pdf.worker.min.mjs", import.meta.url).href;
  }
  return pdfjs;
}

async function texterkennung(bild) {
  if (!ocrWorker) {
    const Tesseract = (await import("./lib/tesseract.esm.min.js")).default;
    ocrWorker = await Tesseract.createWorker(["deu", "eng"]);
  }
  const { data } = await ocrWorker.recognize(bild);
  return data.text.trim();
}

// Bild verkleinern (spart Speicher) und als data-URL zurückgeben
function verkleinern(bild, maxSeite, qualitaet = 0.85) {
  const faktor = Math.min(1, maxSeite / Math.max(bild.width, bild.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bild.width * faktor);
  canvas.height = Math.round(bild.height * faktor);
  canvas.getContext("2d").drawImage(bild, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", qualitaet);
}

function ladeBild(url) {
  return new Promise((ok, fehler) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fehler(new Error("Bild konnte nicht geladen werden"));
    img.src = url;
  });
}

// Hauptfunktion: liest eine Datei und gibt zurück, was die KI braucht.
// fortschritt(text) zeigt dem Nutzer, was gerade passiert.
export async function leseDatei(datei, fortschritt = () => {}) {
  if (datei.type === "application/pdf" || datei.name.toLowerCase().endsWith(".pdf")) {
    return lesePdf(datei, fortschritt);
  }
  if (datei.type.startsWith("image/")) {
    return leseBild(datei, fortschritt);
  }
  throw new Error(`${datei.name}: Nur Bilder und PDFs werden unterstützt.`);
}

async function lesePdf(datei, fortschritt) {
  const pdf = await (await holePdfJs()).getDocument({ data: await datei.arrayBuffer() }).promise;
  const seiten = [];
  for (let nr = 1; nr <= pdf.numPages; nr++) {
    fortschritt(`Liest ${datei.name} · Seite ${nr}/${pdf.numPages}`);
    const seite = await pdf.getPage(nr);
    const inhalt = await seite.getTextContent();
    let text = inhalt.items.map((teil) => teil.str + (teil.hasEOL ? "\n" : " ")).join("").trim();

    // Kaum Text? Dann ist es vermutlich ein Scan -> Texterkennung (max. 10 Seiten)
    if (text.length < 30 && nr <= 10) {
      fortschritt(`Erkennt Text auf Seite ${nr} …`);
      const ansicht = seite.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = ansicht.width;
      canvas.height = ansicht.height;
      await seite.render({ canvasContext: canvas.getContext("2d"), viewport: ansicht, canvas }).promise;
      text = await texterkennung(canvas);
    }
    if (text) seiten.push({ nr, text });
  }

  return {
    name: datei.name,
    art: "pdf",
    seitenzahl: pdf.numPages,
    teile: seiten.map((s) => ({ ort: `S. ${s.nr}`, text: s.text })),
  };
}

async function leseBild(datei, fortschritt) {
  const original = URL.createObjectURL(datei);
  try {
    const img = await ladeBild(original);
    fortschritt(`Erkennt Text in ${datei.name} …`);
    const text = await texterkennung(img).catch(() => "");
    return {
      name: datei.name,
      art: "bild",
      vorschau: verkleinern(img, 160, 0.7),   // kleines Vorschaubild
      bild: verkleinern(img, 1024),            // für "Bearing Vision"
      teile: text ? [{ ort: "Text im Bild", text }] : [],
    };
  } finally {
    URL.revokeObjectURL(original);
  }
}
