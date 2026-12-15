/*
 * Reads uploaded files into import rows, entirely in the browser: spreadsheets
 * directly, PDFs from their text, and images or scanned pages with Tesseract.
 */
import { linesFromPdfItems, parseMenuText } from "./text-rows.mjs";

export const ACCEPTED_FILES = ".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp";
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_PDF_PAGES = 20;

const isSheet = (file) => /\.(xlsx|xls|csv)$/i.test(file.name);
const isPdf = (file) => /\.pdf$/i.test(file.name);
const isImage = (file) => /\.(jpe?g|png|webp)$/i.test(file.name);

export function checkFiles(files) {
  if (files.length > MAX_FILES) return `Choose up to ${MAX_FILES} files at a time.`;

  for (const file of files) {
    if (!isSheet(file) && !isPdf(file) && !isImage(file)) return `${file.name}: this file type is not supported.`;
    if (file.size > MAX_FILE_BYTES) return `${file.name}: files must be 15 MB or smaller.`;
  }

  return null;
}

/*
 * A photo in high-contrast grey, which OCR reads far better than a dim or
 * tinted original: the darkest and lightest 1% become black and white.
 */
async function cleanPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(2, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const counts = new Array(256).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    counts[data[i]] += 1;
  }

  const limit = (data.length / 4) * 0.01;
  let low = 0;
  let high = 255;
  for (let seen = 0; low < 255 && (seen += counts[low]) <= limit; ) low += 1;
  for (let seen = 0; high > low && (seen += counts[high]) <= limit; ) high -= 1;

  for (let i = 0; i < data.length; i += 4) {
    const value = ((data[i] - low) * 255) / Math.max(1, high - low);
    data[i] = data[i + 1] = data[i + 2] = value;
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

/* One OCR engine for the whole upload, started only if an image needs it. */
function createOcr() {
  let worker = null;

  return {
    async read(image) {
      if (!worker) {
        const { createWorker } = await import("tesseract.js");
        worker = createWorker("eng");
      }
      const { data } = await (await worker).recognize(image);
      return data.text;
    },
    async close() {
      if (worker) await (await worker).terminate();
    },
  };
}

async function readPdfText(file, ocr, onProgress) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });

  try {
    const pdf = await task.promise;

    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`${file.name} has ${pdf.numPages} pages. Split it into parts of ${MAX_PDF_PAGES} or fewer.`);
    }

    const pages = [];

    for (let number = 1; number <= pdf.numPages; number += 1) {
      onProgress(`${file.name}: page ${number} of ${pdf.numPages}`);
      const page = await pdf.getPage(number);
      const lines = linesFromPdfItems((await page.getTextContent()).items);

      if (lines.join("").length >= 20) {
        pages.push(lines.join("\n"));
        continue;
      }

      /* A scanned page has no text of its own, so it is read as a picture. */
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      pages.push(await ocr.read(canvas));
    }

    return pages.join("\n");
  } finally {
    await task.destroy();
  }
}

export async function readImportFiles(files, onProgress = () => {}) {
  const ocr = createOcr();
  const rows = [];

  try {
    for (const file of files) {
      onProgress(`Reading ${file.name}`);

      if (isSheet(file)) {
        const { readSheetRows } = await import("./sheet.js");
        rows.push(...(await readSheetRows(file)));
      } else if (isPdf(file)) {
        rows.push(...parseMenuText(await readPdfText(file, ocr, onProgress)));
      } else {
        rows.push(...parseMenuText(await ocr.read(await cleanPhoto(file))));
      }
    }
  } finally {
    await ocr.close();
  }

  return rows;
}
