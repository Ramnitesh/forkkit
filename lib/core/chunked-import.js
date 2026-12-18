/*
 * Bulk imports send their rows to the server in chunks, so a file of thousands of
 * rows is saved a piece at a time, with progress, instead of in one long request.
 */
export const IMPORT_CHUNK_SIZE = 500;

/* The most rows one file may hold; the review screen pages them, so this is a memory limit. */
export const MAX_FILE_ROWS = 20000;

/**
 * Calls send(chunk) for each chunk of items, one after another, and reports
 * onProgress(doneCount, total) after each. Stops at the first chunk that throws.
 * Returns { done, error }: how many items were saved before that, and the error.
 */
export async function runInChunks(items, send, onProgress, size = IMPORT_CHUNK_SIZE) {
  let done = 0;
  onProgress?.(0, items.length);

  for (let start = 0; start < items.length; start += size) {
    const chunk = items.slice(start, start + size);

    try {
      await send(chunk, Math.floor(start / size));
    } catch (error) {
      return { done, error };
    }

    done += chunk.length;
    onProgress?.(done, items.length);
  }

  return { done, error: null };
}
