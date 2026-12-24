/*
 * Builds lib/printing/fonts/noto-sans-data.js, the font data the A4 invoice PDF embeds.
 *
 *   node scripts/data/build-pdf-font.mjs <NotoSans-Regular.ttf> <NotoSans-Bold.ttf>
 *
 * Get the two files from
 * https://github.com/notofonts/notofonts.github.io/tree/main/fonts/NotoSans/hinted/ttf
 * (SIL Open Font License 1.1, see lib/printing/fonts/NOTO-OFL.txt).
 *
 * It keeps only the glyphs for the characters listed below (Latin, Latin-1,
 * Latin Extended-A, the rupee sign and common punctuation), keeps their glyph
 * ids so no re-numbering is needed, and stores the result deflated as base64
 * together with the character -> glyph and width tables. Run it again only to
 * change the character set.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const OUT = new URL("../../lib/printing/fonts/noto-sans-data.js", import.meta.url);

const CODEPOINTS = [];
const range = (from, to) => {
  for (let c = from; c <= to; c += 1) CODEPOINTS.push(c);
};

range(0x20, 0x7e);
range(0xa0, 0x17f);
CODEPOINTS.push(0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x20b9, 0x2212);

function readTables(buf) {
  const count = buf.readUInt16BE(4);
  const tables = {};

  for (let i = 0; i < count; i += 1) {
    const at = 12 + i * 16;
    const tag = buf.toString("latin1", at, at + 4);

    tables[tag] = buf.subarray(buf.readUInt32BE(at + 8), buf.readUInt32BE(at + 8) + buf.readUInt32BE(at + 12));
  }

  return tables;
}

/** Format 4 (Windows, Unicode BMP) cmap -> Map(codepoint -> gid). */
function readCmap(cmap) {
  const count = cmap.readUInt16BE(2);

  for (let i = 0; i < count; i += 1) {
    const platform = cmap.readUInt16BE(4 + i * 8);
    const encoding = cmap.readUInt16BE(6 + i * 8);
    const at = cmap.readUInt32BE(8 + i * 8);

    if (platform !== 3 || encoding !== 1 || cmap.readUInt16BE(at) !== 4) continue;

    const segs = cmap.readUInt16BE(at + 6) / 2;
    const ends = at + 14;
    const starts = ends + segs * 2 + 2;
    const deltas = starts + segs * 2;
    const offsets = deltas + segs * 2;
    const map = new Map();

    for (let s = 0; s < segs; s += 1) {
      const end = cmap.readUInt16BE(ends + s * 2);
      const start = cmap.readUInt16BE(starts + s * 2);
      const delta = cmap.readUInt16BE(deltas + s * 2);
      const rangeOffset = cmap.readUInt16BE(offsets + s * 2);

      for (let c = start; c <= end && c !== 0xffff; c += 1) {
        let gid;

        if (rangeOffset === 0) gid = (c + delta) & 0xffff;
        else {
          const at2 = offsets + s * 2 + rangeOffset + (c - start) * 2;

          gid = cmap.readUInt16BE(at2);
          if (gid) gid = (gid + delta) & 0xffff;
        }

        if (gid) map.set(c, gid);
      }
    }

    return map;
  }

  throw new Error("No Windows Unicode format 4 cmap in this font");
}

function checksum(buf) {
  let sum = 0;
  const padded = Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4)]);

  for (let i = 0; i < padded.length; i += 4) sum = (sum + padded.readUInt32BE(i)) >>> 0;

  return sum;
}

function build(path) {
  const tables = readTables(readFileSync(path));
  const { head, hhea, maxp, loca, glyf, hmtx } = tables;
  const numGlyphs = maxp.readUInt16BE(4);
  const unitsPerEm = head.readUInt16BE(18);
  const longLoca = head.readInt16BE(50) === 1;
  const numHMetrics = hhea.readUInt16BE(34);
  const cmap = readCmap(tables.cmap);

  const glyphRange = (gid) =>
    longLoca
      ? [loca.readUInt32BE(gid * 4), loca.readUInt32BE(gid * 4 + 4)]
      : [loca.readUInt16BE(gid * 2) * 2, loca.readUInt16BE(gid * 2 + 2) * 2];

  const advance = (gid) => hmtx.readUInt16BE(Math.min(gid, numHMetrics - 1) * 4);

  const keep = new Set([0]);
  const gidFor = {};
  const adv = {};

  for (const cp of CODEPOINTS) {
    const gid = cmap.get(cp);

    if (!gid) continue;

    keep.add(gid);
    gidFor[cp] = gid;
    adv[cp] = Math.round((advance(gid) * 1000) / unitsPerEm);
  }

  /* Composite glyphs need the glyphs they are built from. */
  const queue = [...keep];

  while (queue.length) {
    const [from, to] = glyphRange(queue.pop());

    if (to === from || glyf.readInt16BE(from) >= 0) continue;

    let at = from + 10;
    let more = true;

    while (more) {
      const flags = glyf.readUInt16BE(at);
      const component = glyf.readUInt16BE(at + 2);

      if (!keep.has(component)) {
        keep.add(component);
        queue.push(component);
      }

      at += 4 + (flags & 0x1 ? 4 : 2);
      if (flags & 0x8) at += 2;
      else if (flags & 0x40) at += 4;
      else if (flags & 0x80) at += 8;
      more = Boolean(flags & 0x20);
    }
  }

  const last = Math.max(...keep);
  const newCount = last + 1;
  const chunks = [];
  const newLoca = Buffer.alloc((newCount + 1) * 4);
  let size = 0;

  for (let gid = 0; gid < newCount; gid += 1) {
    newLoca.writeUInt32BE(size, gid * 4);

    if (!keep.has(gid)) continue;

    const [from, to] = glyphRange(gid);
    const body = glyf.subarray(from, to);
    const pad = Buffer.alloc((4 - (body.length % 4)) % 4);

    chunks.push(body, pad);
    size += body.length + pad.length;
  }

  newLoca.writeUInt32BE(size, newCount * 4);

  const newHead = Buffer.from(head);

  newHead.writeInt16BE(1, 50);
  newHead.writeUInt32BE(0, 8);

  const newMaxp = Buffer.from(maxp);

  newMaxp.writeUInt16BE(newCount, 4);

  const newHhea = Buffer.from(hhea);
  const metrics = Math.min(numHMetrics, newCount);

  newHhea.writeUInt16BE(metrics, 34);

  /* One (advance, side bearing) pair per kept glyph id; the font has one per glyph. */
  if (numHMetrics < newCount) throw new Error("This font shares advance widths between glyphs; not supported");

  const out = {
    head: newHead,
    hhea: newHhea,
    maxp: newMaxp,
    loca: newLoca,
    glyf: Buffer.concat(chunks),
    hmtx: hmtx.subarray(0, metrics * 4),
  };

  for (const tag of ["cvt ", "fpgm", "prep"]) if (tables[tag]) out[tag] = tables[tag];

  const tags = Object.keys(out).sort();
  const dir = Buffer.alloc(12 + tags.length * 16);

  dir.writeUInt32BE(0x00010000, 0);
  dir.writeUInt16BE(tags.length, 4);

  let searchRange = 1;
  let entrySelector = 0;

  while (searchRange * 2 <= tags.length) {
    searchRange *= 2;
    entrySelector += 1;
  }

  dir.writeUInt16BE(searchRange * 16, 6);
  dir.writeUInt16BE(entrySelector, 8);
  dir.writeUInt16BE(tags.length * 16 - searchRange * 16, 10);

  let offset = dir.length;
  const body = [];

  tags.forEach((tag, i) => {
    const data = out[tag];
    const pad = Buffer.alloc((4 - (data.length % 4)) % 4);
    const at = 12 + i * 16;

    dir.write(tag, at, "latin1");
    dir.writeUInt32BE(checksum(data), at + 4);
    dir.writeUInt32BE(offset, at + 8);
    dir.writeUInt32BE(data.length, at + 12);
    body.push(data, pad);
    offset += data.length + pad.length;
  });

  const file = Buffer.concat([dir, ...body]);
  const scale = 1000 / unitsPerEm;

  return {
    length1: file.length,
    data: deflateSync(file, { level: 9 }).toString("base64"),
    gid: gidFor,
    adv,
    ascent: Math.round(hhea.readInt16BE(4) * scale),
    descent: Math.round(hhea.readInt16BE(6) * scale),
    bbox: [36, 38, 40, 42].map((at) => Math.round(head.readInt16BE(at) * scale)),
  };
}

const [regularPath, boldPath] = process.argv.slice(2);

if (!regularPath || !boldPath) {
  console.error("Usage: node scripts/data/build-pdf-font.mjs <NotoSans-Regular.ttf> <NotoSans-Bold.ttf>");
  process.exit(1);
}

const fonts = { regular: build(regularPath), bold: build(boldPath) };

const source = `/*
 * GENERATED by scripts/data/build-pdf-font.mjs - do not edit.
 *
 * Subset of Noto Sans (Regular and Bold) for the invoice PDF. Copyright 2022
 * The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic),
 * licensed under the SIL Open Font License 1.1 (lib/printing/fonts/NOTO-OFL.txt).
 *
 * data: the subset TrueType file, deflated, base64. gid / adv: character code ->
 * glyph id / advance width (1/1000 em).
 */
export const NOTO_SANS = ${JSON.stringify(fonts)};
`;

writeFileSync(OUT, source);
console.log(`Wrote ${OUT.pathname} (${source.length} bytes)`);
