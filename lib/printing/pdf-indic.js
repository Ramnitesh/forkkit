/*
 * Devanagari (Hindi, Marathi, Nepali ...) for the A4 invoice PDF.
 *
 * Indic scripts cannot be drawn one character at a time: letters join into
 * conjuncts, vowel signs move before or above the letter they belong to, and
 * marks sit at offsets. fontkit does that shaping with the font's own
 * substitution and positioning tables; this file turns its result into plain
 * glyph ids and positions the PDF writer can draw.
 *
 * It is a separate module because it pulls in fontkit and about 270 KB of font
 * data. pdf-writer.js never imports it: invoice-pdf-response.js loads it only
 * for a document that really has Devanagari text, and registers it with
 * registerIndic().
 */
import { inflateSync } from "node:zlib";
import * as fontkit from "fontkit";
import { NOTO_DEVANAGARI } from "./fonts/noto-devanagari-data.js";

const fonts = {};
const shaped = new Map();

/** Devanagari block, plus the joiners that control conjuncts. */
export function isIndicCode(code) {
  return (code >= 0x900 && code <= 0x97f) || code === 0x200c || code === 0x200d;
}

/** Signs that belong to the letter before them, so a line must not break in front of them. */
export function continuesCluster(ch, previous = "") {
  return /[ऀ-ःऺ-़ा-ॏ॑-ॗॢॣ‌‍]/.test(ch) || /[्‍]/.test(previous);
}

function load(bold) {
  const key = bold ? "bold" : "regular";

  if (!fonts[key]) {
    const file = inflateSync(Buffer.from(NOTO_DEVANAGARI[key].data, "base64"));

    fonts[key] = { file, font: fontkit.create(file), embed: null };
  }

  return fonts[key];
}

/**
 * Shape one run of Devanagari text.
 * Returns { glyphs: [{ gid, advance, dx, dy }], width } in 1/1000 em.
 */
export function shapeIndic(text, bold = false) {
  const key = `${bold ? "b" : "r"}:${text}`;
  const hit = shaped.get(key);

  if (hit) return hit;

  const { font } = load(bold);
  const scale = 1000 / font.unitsPerEm;
  const run = font.layout(text, undefined, "deva");
  let width = 0;

  const glyphs = run.glyphs.map((glyph, index) => {
    const pos = run.positions[index];
    const advance = pos.xAdvance * scale;

    width += advance;

    return {
      gid: glyph.id,
      advance,
      dx: pos.xOffset * scale,
      dy: pos.yOffset * scale,
      text: String.fromCodePoint(...(glyph.codePoints.length ? glyph.codePoints : [0x20])),
    };
  });

  const result = { glyphs, width };

  shaped.set(key, result);

  return result;
}

/** Tables a PDF viewer needs to draw glyphs by id; the layout tables are only for shaping. */
const DRAW_TABLES = ["cvt ", "fpgm", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "prep"];

function checksum(buf) {
  let sum = 0;

  for (let i = 0; i < buf.length; i += 4) {
    sum = (sum + (((buf[i] << 24) | (buf[i + 1] << 16) | (buf[i + 2] << 8) | (buf[i + 3] ?? 0)) >>> 0)) >>> 0;
  }

  return sum;
}

function drawingFile(file) {
  const count = file.readUInt16BE(4);
  const tables = [];

  for (let i = 0; i < count; i += 1) {
    const at = 12 + i * 16;
    const tag = file.toString("latin1", at, at + 4);

    if (!DRAW_TABLES.includes(tag)) continue;

    const offset = file.readUInt32BE(at + 8);

    tables.push({ tag, data: file.subarray(offset, offset + file.readUInt32BE(at + 12)) });
  }

  tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));

  const header = Buffer.alloc(12 + tables.length * 16);
  let offset = header.length;

  file.copy(header, 0, 0, 4);
  header.writeUInt16BE(tables.length, 4);

  const parts = [header];

  tables.forEach((table, index) => {
    const pad = (4 - (table.data.length % 4)) % 4;
    const at = 12 + index * 16;

    header.write(table.tag, at, "latin1");
    header.writeUInt32BE(checksum(table.data), at + 4);
    header.writeUInt32BE(offset, at + 8);
    header.writeUInt32BE(table.data.length, at + 12);
    parts.push(table.data, Buffer.alloc(pad));
    offset += table.data.length + pad;
  });

  return Buffer.concat(parts);
}

/** What the writer needs to embed the font: the glyph file (without layout tables) and its metrics. */
export function indicFont(bold = false) {
  const entry = load(bold);

  if (!entry.embed) {
    const bytes = drawingFile(entry.file);
    const { font } = entry;
    const scale = 1000 / font.unitsPerEm;

    entry.embed = {
      bytes,
      bbox: [font.bbox.minX, font.bbox.minY, font.bbox.maxX, font.bbox.maxY].map((n) => Math.round(n * scale)),
      ascent: Math.round(font.ascent * scale),
      descent: Math.round(font.descent * scale),
    };
  }

  return entry.embed;
}
