/*
 * A tiny PDF writer for text, lines and boxes on A4 pages. The only
 * dependencies are Node's zlib and the embedded Noto Sans subset
 * (lib/printing/fonts/noto-sans-data.js), so no font files are read at run time.
 *
 * The built-in font covers Latin, Latin-1, Latin Extended-A, the rupee sign and
 * common punctuation. Devanagari is drawn through lib/printing/pdf-indic.js
 * (fontkit shaping + Noto Sans Devanagari) once a caller registers it with
 * registerIndic(); without that, and for every other script, a character
 * the font lacks is shown as "?".
 *
 * Coordinates are millimetres from the TOP-LEFT of the page, like a layout
 * on paper. They are converted to PDF points (origin bottom-left) here.
 */

import { deflateSync } from "node:zlib";
import { NOTO_SANS } from "./fonts/noto-sans-data.js";

const MM = 72 / 25.4;

export const A4 = { width: 210, height: 297 };

const FONTS = { regular: NOTO_SANS.regular, bold: NOTO_SANS.bold };

/** The Devanagari shaper (lib/printing/pdf-indic.js), once registered. */
let indic = null;

export function registerIndic(shaper) {
  indic = shaper;
}

/** Split into runs the built-in font can draw and runs that need the shaper. */
function runs(text) {
  if (!indic) return [{ indic: false, text }];

  const out = [];

  for (const ch of text) {
    const isIndic = indic.isIndicCode(ch.codePointAt(0));
    const last = out[out.length - 1];

    if (last && last.indic === isIndic) last.text += ch;
    else out.push({ indic: isIndic, text: ch });
  }

  return out;
}

/** Text reduced to what the embedded font can show; the rest becomes "?". */
export function pdfSafe(value) {
  let out = "";

  for (const ch of String(value ?? "")) {
    const code = ch.codePointAt(0);

    if (ch === "\n" || ch === "\t" || ch === "\r") out += " ";
    else if (FONTS.regular.gid[code] !== undefined) out += ch;
    else if (indic?.isIndicCode(code)) out += ch;
    else out += "?";
  }

  return out;
}

/** Width of `text` in mm at `size` points. */
export function textWidth(text, size, bold = false) {
  const { adv } = bold ? FONTS.bold : FONTS.regular;
  let units = 0;

  for (const run of runs(pdfSafe(text))) {
    if (run.indic) units += indic.shapeIndic(run.text, bold).width;
    else for (const ch of run.text) units += adv[ch.codePointAt(0)] ?? 600;
  }

  return ((units / 1000) * size) / MM;
}

/** Break text into lines no wider than `maxWidth` mm; one long word is cut. */
export function wrapText(text, maxWidth, size, bold = false) {
  const words = pdfSafe(text).trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (let word of words) {
    while (textWidth(word, size, bold) > maxWidth && word.length > 1) {
      let cut = word.length - 1;

      while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > maxWidth) cut -= 1;

      /* Never split a Devanagari letter from its vowel sign or conjunct. */
      while (indic && cut > 1 && indic.continuesCluster(word[cut], word[cut - 1])) cut -= 1;

      if (current) lines.push(current);
      lines.push(word.slice(0, cut));
      current = "";
      word = word.slice(cut);
    }

    const next = current ? `${current} ${word}` : word;

    if (current && textWidth(next, size, bold) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) lines.push(current);

  return lines.length ? lines : [""];
}

const num = (value) => (Math.round(value * 100) / 100).toString();
const pt = (mm) => mm * MM;
const escapePdf = (text) => text.replace(/[\\()]/g, (ch) => `\\${ch}`);
const asciiOnly = (text) => String(text ?? "").replace(/[^\x20-\x7e]/g, "?");
const hex4 = (n) => n.toString(16).padStart(4, "0");

export class PdfDocument {
  constructor({ title = "", author = "" } = {}) {
    this.title = asciiOnly(title);
    this.author = asciiOnly(author);
    this.pages = [];
    this.page = null;
    this.images = [];
    this.used = { regular: new Set([32]), bold: new Set([32]) };
    this.usedIndic = { regular: new Map(), bold: new Map() };
  }

  addPage() {
    this.page = [];
    this.pages.push(this.page);

    return this;
  }

  /** gray: 0 black .. 1 white, or [r, g, b] with each 0..1. */
  #color(op, gray) {
    if (Array.isArray(gray)) this.page.push(`${gray.map(num).join(" ")} ${op === "g" ? "rg" : "RG"}`);
    else this.page.push(`${num(gray)} ${op}`);
  }

  /**
   * Draw one line of text. `x` is the left edge, the right edge for
   * align "right", or the middle for align "center".
   */
  text(x, y, value, { size = 9, bold = false, align = "left", gray = 0 } = {}) {
    const text = pdfSafe(value);

    if (!text) return this;

    const width = textWidth(text, size, bold);
    let cursor = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
    const baseline = pt(A4.height - y);

    this.#color("g", gray);

    for (const run of runs(text)) {
      if (run.indic) cursor += this.#indicRun(run.text, cursor, baseline, size, bold);
      else cursor += this.#latinRun(run.text, cursor, baseline, size, bold);
    }

    return this;
  }

  /** Draw characters the built-in font has; returns the width used, in mm. */
  #latinRun(text, left, baseline, size, bold) {
    const font = bold ? FONTS.bold : FONTS.regular;
    const used = bold ? this.used.bold : this.used.regular;
    let glyphs = "";

    for (const ch of text) {
      const code = ch.codePointAt(0);

      used.add(code);
      glyphs += hex4(font.gid[code]);
    }

    this.page.push(`BT /${bold ? "F2" : "F1"} ${num(size)} Tf ${num(pt(left))} ${num(baseline)} Td <${glyphs}> Tj ET`);

    return textWidth(text, size, bold);
  }

  /** Draw shaped Devanagari glyph by glyph; returns the width used, in mm. */
  #indicRun(text, left, baseline, size, bold) {
    const { glyphs, width } = indic.shapeIndic(text, bold);
    const used = bold ? this.usedIndic.bold : this.usedIndic.regular;
    const em = size / 1000;
    const actual = [...text].map((ch) => hex4(ch.codePointAt(0))).join("");
    let pen = pt(left);
    const ops = [];

    for (const glyph of glyphs) {
      used.set(glyph.gid, { advance: glyph.advance, text: glyph.text });
      ops.push(`1 0 0 1 ${num(pen + glyph.dx * em)} ${num(baseline + glyph.dy * em)} Tm <${hex4(glyph.gid)}> Tj`);
      pen += glyph.advance * em;
    }

    /* ActualText lets copy and search read the original letters, not the shaped glyph order. */
    this.page.push(
      `/Span << /ActualText <FEFF${actual}> >> BDC BT /${bold ? "F4" : "F3"} ${num(size)} Tf ${ops.join(" ")} ET EMC`,
    );

    return ((width / 1000) * size) / MM;
  }

  line(x1, y1, x2, y2, { width = 0.2, gray = 0 } = {}) {
    this.#color("G", gray);
    this.page.push(
      `${num(width * MM)} w ${num(pt(x1))} ${num(pt(A4.height - y1))} m ${num(pt(x2))} ${num(pt(A4.height - y2))} l S`,
    );

    return this;
  }

  /** A box with the top-left corner at (x, y). fill: gray level, or null for outline only. */
  rect(x, y, w, h, { fill = null, stroke = true, width = 0.2, gray = 0 } = {}) {
    if (fill !== null) this.#color("g", fill);
    if (stroke) this.#color("G", gray);

    this.page.push(
      `${num(width * MM)} w ${num(pt(x))} ${num(pt(A4.height - y - h))} ${num(pt(w))} ${num(pt(h))} re ${
        fill !== null && stroke ? "B" : fill !== null ? "f" : "S"
      }`,
    );

    return this;
  }

  /** Draw a JPEG ({ jpeg, width, height, components }) in a box, keeping its proportions. */
  image(x, y, w, h, img) {
    if (!img?.jpeg) return this;

    let index = this.images.indexOf(img);

    if (index === -1) index = this.images.push(img) - 1;

    const scale = Math.min(w / img.width, h / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    this.page.push(
      `q ${num(pt(drawW))} 0 0 ${num(pt(drawH))} ${num(pt(x))} ${num(pt(A4.height - y - drawH))} cm /Im${index + 1} Do Q`,
    );

    return this;
  }

  /**
   * Draw a QR code (rows of booleans, true = dark) in a square of `size` mm with
   * the top-left at (x, y). Runs of dark modules are drawn as one bar.
   */
  qr(x, y, size, rows) {
    if (!rows?.length) return this;

    const cell = size / rows.length;

    this.page.push("0 g");

    rows.forEach((row, r) => {
      let c = 0;

      while (c < row.length) {
        if (!row[c]) {
          c += 1;
          continue;
        }

        let end = c;

        while (end < row.length && row[end]) end += 1;

        this.page.push(
          `${num(pt(x + c * cell))} ${num(pt(A4.height - y - (r + 1) * cell))} ${num(pt((end - c) * cell))} ${num(pt(cell))} re f`,
        );
        c = end;
      }
    });

    return this;
  }

  get pageCount() {
    return this.pages.length;
  }

  /** The five objects of one embedded font; returns the id of the Type0 font. */
  #addFont(add, name, key, bold) {
    const font = FONTS[key];
    const codes = [...this.used[key]].sort((a, b) => a - b);
    const widths = codes.map((code) => `${font.gid[code]} [${font.adv[code]}]`).join(" ");
    const map = codes.map((code) => `<${hex4(font.gid[code])}> <${hex4(code)}>`);

    const toUnicode =
      "/CIDInit /ProcSet findresource begin 12 dict begin begincmap " +
      "/CMapName /Adobe-Identity-UCS def /CMapType 2 def " +
      "1 begincodespacerange <0000> <FFFF> endcodespacerange " +
      `${map.length} beginbfchar ${map.join(" ")} endbfchar endcmap CMapName currentdict /CMap defineresource pop end end`;

    const file = Buffer.from(font.data, "base64");
    const fileId = add([`<< /Length ${file.length} /Length1 ${font.length1} /Filter /FlateDecode >>\nstream\n`, file, "\nendstream"]);
    const descriptor = add(
      `<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${font.bbox.join(" ")}] ` +
        `/ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight 714 /StemV ${bold ? 140 : 80} /FontFile2 ${fileId} 0 R >>`,
    );
    const cid = add(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
        `/FontDescriptor ${descriptor} 0 R /CIDToGIDMap /Identity /DW 600 /W [${widths}] >>`,
    );
    const unicode = add(`<< /Length ${toUnicode.length} >>\nstream\n${toUnicode}\nendstream`);

    return add(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${unicode} 0 R >>`,
    );
  }

  /** The objects of one embedded Devanagari font; returns the id of the Type0 font. */
  #addIndicFont(add, name, bold) {
    const font = indic.indicFont(bold);
    const used = bold ? this.usedIndic.bold : this.usedIndic.regular;
    const ids = [...used.keys()].sort((a, b) => a - b);
    const widths = ids.map((id) => `${id} [${Math.round(used.get(id).advance)}]`).join(" ");
    const map = ids.map(
      (id) => `<${hex4(id)}> <${[...used.get(id).text].map((ch) => hex4(ch.codePointAt(0))).join("")}>`,
    );
    const blocks = [];

    for (let i = 0; i < map.length; i += 100) {
      const part = map.slice(i, i + 100);

      blocks.push(`${part.length} beginbfchar ${part.join(" ")} endbfchar`);
    }

    const toUnicode =
      "/CIDInit /ProcSet findresource begin 12 dict begin begincmap " +
      "/CMapName /Adobe-Identity-UCS def /CMapType 2 def " +
      `1 begincodespacerange <0000> <FFFF> endcodespacerange ${blocks.join(" ")} endcmap CMapName currentdict /CMap defineresource pop end end`;

    const file = deflateSync(font.bytes);
    const fileId = add([`<< /Length ${file.length} /Length1 ${font.bytes.length} /Filter /FlateDecode >>\nstream\n`, file, "\nendstream"]);
    const descriptor = add(
      `<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${font.bbox.join(" ")}] ` +
        `/ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight 714 /StemV ${bold ? 140 : 80} /FontFile2 ${fileId} 0 R >>`,
    );
    const cid = add(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
        `/FontDescriptor ${descriptor} 0 R /CIDToGIDMap /Identity /DW 600 /W [${widths}] >>`,
    );
    const unicode = add(`<< /Length ${toUnicode.length} >>\nstream\n${toUnicode}\nendstream`);

    return add(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${unicode} 0 R >>`,
    );
  }

  /** The finished file. */
  toBytes() {
    const objects = [];
    const add = (body) => objects.push(body) && objects.length;

    const catalog = add("");
    const pagesRoot = add("");
    const regular = this.#addFont(add, "NotoSans", "regular", false);
    const bold = this.#addFont(add, "NotoSans-Bold", "bold", true);
    const indicFonts = [];

    if (indic && this.usedIndic.regular.size) indicFonts.push(`/F3 ${this.#addIndicFont(add, "NotoSansDevanagari", false)} 0 R`);
    if (indic && this.usedIndic.bold.size) indicFonts.push(`/F4 ${this.#addIndicFont(add, "NotoSansDevanagari-Bold", true)} 0 R`);

    const imageIds = this.images.map((img) =>
      add([
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.components === 1 ? "DeviceGray" : "DeviceRGB"} ` +
          `/BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpeg.length} >>\nstream\n`,
        Buffer.from(img.jpeg),
        "\nendstream",
      ]),
    );
    const xobjects = imageIds.length
      ? ` /XObject << ${imageIds.map((id, i) => `/Im${i + 1} ${id} 0 R`).join(" ")} >>`
      : "";
    const info = add(`<< /Title (${escapePdf(this.title)}) /Author (${escapePdf(this.author)}) /Producer (Indocia) >>`);

    const pageIds = this.pages.map((commands) => {
      const stream = commands.join("\n");
      const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);

      return add(
        `<< /Type /Page /Parent ${pagesRoot} 0 R /MediaBox [0 0 ${num(pt(A4.width))} ${num(pt(A4.height))}] ` +
          `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R ${indicFonts.join(" ")} >>${xobjects} >> /Contents ${content} 0 R >>`,
      );
    });

    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRoot} 0 R >>`;
    objects[pagesRoot - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

    /* Bodies are strings (ASCII) or [text, bytes, text] for a binary stream. */
    const chunks = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")];
    const offsets = [];
    let length = chunks[0].length;
    const push = (piece) => {
      const buf = Buffer.isBuffer(piece) ? piece : Buffer.from(piece, "latin1");

      chunks.push(buf);
      length += buf.length;
    };

    objects.forEach((body, index) => {
      offsets.push(length);
      push(`${index + 1} 0 obj\n`);
      for (const piece of Array.isArray(body) ? body : [body]) push(piece);
      push("\nendobj\n");
    });

    const xref = length;

    push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
    for (const offset of offsets) push(`${String(offset).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    return new Uint8Array(Buffer.concat(chunks));
  }
}
