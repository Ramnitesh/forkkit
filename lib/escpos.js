/*
 * Minimal, dependency-free ESC/POS thermal receipt encoder.
 *
 * buildReceiptBytes({ invoice, tenant }, { url, cols }) returns the raw
 * byte sequence to send to an ESC/POS printer (80mm / 48 columns by
 * default — set cols: 32 for 58mm printers).
 *
 * Everything is transliterated to ASCII because most thermal printer
 * firmware cannot render ₹ or other unicode symbols.
 */

export const COLS_80MM = 48;
export const COLS_58MM = 32;

const TRANSLIT = {
  "₹": "Rs.",
  "–": "-",
  "—": "-",
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "…": "...",
  "•": "-",
  "×": "x",
  "©": "(c)",
  "®": "(r)",
  "™": "tm",
  " ": " ",
};

function ascii(value) {
  let out = "";

  for (const ch of String(value ?? "")) {
    if (TRANSLIT[ch]) {
      out += TRANSLIT[ch];
      continue;
    }

    const code = ch.charCodeAt(0);
    out += code >= 32 && code <= 126 ? ch : " ";
  }

  return out;
}

function wrap(text, width) {
  const source = ascii(text).trim();
  if (!source) return [""];
  if (width < 8) width = 8;

  const lines = [];

  for (const paragraph of source.split(/\s+/).reduce((acc, word) => {
    if (!acc.length) return [word];
    const last = acc[acc.length - 1];
    if (last.length + 1 + word.length <= width) acc[acc.length - 1] = `${last} ${word}`;
    else acc.push(word);
    return acc;
  }, [])) {
    if (paragraph.length <= width) {
      lines.push(paragraph);
      continue;
    }

    let rest = paragraph;
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    lines.push(rest);
  }

  return lines;
}

const inr = (n) => `₹ ${Number(n || 0).toLocaleString("en-IN")}`;

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export function buildReceiptBytes(payload = {}, options = {}) {
  const { invoice = {}, tenant = {} } = payload;
  const cols = options.cols || COLS_80MM;
  const url = options.url || "";

  const bytes = [];
  const push = (...values) => bytes.push(...values);
  const esc = (...values) => push(0x1b, ...values);
  const gs = (...values) => push(0x1d, ...values);

  const text = (value) => {
    const data = ascii(value);
    for (let i = 0; i < data.length; i += 1) bytes.push(data.charCodeAt(i));
  };

  const crlf = () => push(0x0d, 0x0a);
  const line = (value = "") => {
    text(value);
    crlf();
  };
  const lines = (value, width = cols) => wrap(value, width).forEach(line);
  const align = (n) => esc(0x61, n);
  const center = () => align(1);
  const left = () => align(0);
  const bold = (on) => esc(0x45, on ? 1 : 0);
  const size = (n) => gs(0x21, n);
  const separator = () => line("-".repeat(cols));
  const blank = () => crlf();
  const feed = (n) => esc(0x64, n);

  const row = (leftText, rightText) => {
    const l = ascii(leftText);
    const r = ascii(rightText);

    if (l.length + r.length + 1 > cols) {
      text(l.slice(0, Math.max(0, cols - r.length - 1)));
      text(" ");
      text(r);
    } else {
      text(l);
      text(" ".repeat(cols - l.length - r.length));
      text(r);
    }
    crlf();
  };

  const printQr = (data) => {
    const content = ascii(data);
    const storeLength = content.length + 3;

    gs(0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00); // model 2
    gs(0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06); // module size 6
    gs(0x28, 0x6b, 0x04, 0x00, 0x31, 0x45, 0x31); // error level M
    gs(
      0x28,
      0x6b,
      storeLength & 0xff,
      (storeLength >> 8) & 0xff,
      0x31,
      0x50,
      0x30,
      ...content.split("").map((ch) => ch.charCodeAt(0)),
    );
    gs(0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30); // print
  };

  const printBarcode = (value) => {
    const content = ascii(String(value || "").toUpperCase()).replace(/[^0-9A-Z\-. $/+%]/g, "");
    if (!content) return;

    gs(0x68, 0x50); // height 80
    gs(0x77, 0x02); // width 2
    gs(0x4b, 0x45, content.length, ...content.split("").map((ch) => ch.charCodeAt(0)));
  };

  /* ---- header ---- */

  esc(0x40); // init
  center();
  bold(true);
  size(0x11); // double width + height
  lines(tenant.name || "Invoice", Math.floor(cols / 2));
  size(0x00);
  bold(false);

  if (tenant.address) lines(tenant.address, cols - 2);
  if (tenant.tagline) lines(tenant.tagline, cols - 2);
  if (tenant.phone) line(`Ph: ${tenant.phone}`);
  if (tenant.whatsappNumber && tenant.whatsappNumber !== tenant.phone) {
    line(`WA: ${tenant.whatsappNumber}`);
  }

  blank();
  separator();

  /* ---- invoice meta ---- */

  left();
  row("INVOICE:", invoice.number || "—");
  row("DATE:", formatDateTime(invoice.issuedAt));
  if (invoice.status === "cancelled") row("STATUS:", "CANCELLED");
  row("TYPE:", String(invoice.mode || "order").replaceAll("_", " ").toUpperCase());

  if (invoice.customer?.name) row("CUSTOMER:", ascii(invoice.customer.name).slice(0, cols - 10));
  if (invoice.customer?.phone) row("PHONE:", invoice.customer.phone);

  separator();

  /* ---- items ---- */

  for (const item of invoice.items || []) {
    lines(item.name, cols);

    const qty = Number(item.qty || 0);
    const unitPrice = Number(item.unitPrice || 0);

    row(`  ${qty} x ${inr(unitPrice)}`, inr(unitPrice * qty));
  }

  blank();
  separator();

  /* ---- totals ---- */

  const itemCount = (invoice.items || []).length;
  const itemQuantity = (invoice.items || []).reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  row(`SUBTOTAL (${itemQuantity} QTY)`, inr(invoice.subtotal));
  if (Number(invoice.deliveryFee) > 0) row("DELIVERY:", inr(invoice.deliveryFee));
  if (Number(invoice.discount) > 0) row("DISCOUNT:", `-${inr(invoice.discount)}`);
  if (Number(invoice.membershipDiscount) > 0) {
    row("MEMBERSHIP:", `-${inr(invoice.membershipDiscount)}`);
  }

  separator();

  bold(true);
  size(0x11);
  const total = `TOTAL  ${inr(invoice.total)}`;
  wrap(total, Math.floor(cols / 2)).forEach((l) => {
    text(l);
    crlf();
  });
  size(0x00);
  bold(false);

  separator();

  /* ---- verification ---- */

  if (url) {
    center();
    printQr(url);
    blank();
    lines("Scan to open this invoice", cols - 4);
    blank();
  }

  printBarcode(invoice.number);
  blank();
  line(`* ${invoice.number} *`);
  blank();

  center();
  bold(true);
  lines(`Thank you for visiting ${tenant.name || "us"}!`, Math.floor(cols / 2));
  bold(false);
  blank();
  lines("*** COMPUTER GENERATED INVOICE ***", Math.floor(cols / 2));
  lines("NO PHYSICAL SIGNATURE REQUIRED", Math.floor(cols / 2));
  blank();
  lines(`Printed: ${formatDateTime(new Date())}`, cols - 2);

  blank();
  feed(4);
  gs(0x56, 0x01); // partial cut (ignored when the printer has no cutter)
  push(0x0a);

  return Uint8Array.from(bytes);
}
