/*
 * Title case for display: every word starts with a capital except short joining
 * words ("and", "of", "to"...), which stay lower case unless first or last.
 * Only first letters change, so "UPI", "QR" and "iPhone" are kept as written.
 * Display only: nothing stored is changed.
 */
const SMALL_WORDS = new Set([
  "a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "of", "on", "or", "per", "the", "to", "via", "vs", "with",
]);

/* Words left exactly as written: web addresses, emails, codes, anything with digits or inner capitals. */
const isProtected = (word) =>
  /[@/\\.]\w|\d|#/.test(word) || /[A-Z]/.test(word.slice(1));

function raise(word) {
  return word.replace(/[A-Za-zÀ-ɏ]/, (letter) => letter.toUpperCase());
}

function styleWord(word, forceCapital) {
  if (!word || isProtected(word)) return word;

  if (word.includes("-")) {
    return word
      .split("-")
      .map((part) => styleWord(part, true))
      .join("-");
  }

  const bare = word.replace(/[^A-Za-z]/g, "").toLowerCase();

  return !forceCapital && SMALL_WORDS.has(bare) ? word : raise(word);
}

/**
 * `first` / `last` say whether the text's first and last words are capitalised
 * even when they are small words. Pass `last: false` for a piece of a longer
 * title, such as the text before a {value}.
 */
export function toTitleCase(text, { first = true, last = true } = {}) {
  if (typeof text !== "string" || !text.trim()) return text;

  const parts = text.split(/(\s+)/);
  const wordIndexes = parts.map((part, index) => (/\S/.test(part) ? index : -1)).filter((index) => index >= 0);

  return parts
    .map((part, index) => {
      if (!/\S/.test(part)) return part;

      const position = wordIndexes.indexOf(index);
      const afterColon = position > 0 && /[:—–]$/.test(parts[wordIndexes[position - 1]]);
      const force =
        (first && position === 0) || (last && position === wordIndexes.length - 1) || afterColon;

      return styleWord(part, force);
    })
    .join("");
}

/** Title case for a React `children` value: a string, or a list of strings and elements. */
export function titleChildren(children) {
  if (typeof children === "string") return toTitleCase(children);

  if (Array.isArray(children)) {
    return children.map((child, index) =>
      typeof child === "string" ? toTitleCase(child, { first: index === 0, last: false }) : child,
    );
  }

  return children;
}

/** True for text that reads as a title, not a sentence or a paragraph. */
export function looksLikeTitle(text) {
  const value = String(text ?? "").trim();

  return (
    value.length >= 2 &&
    value.length <= 70 &&
    value.split(/\s+/).length <= 10 &&
    !/[.]$/.test(value) &&
    !/[{}<>`$]/.test(value)
  );
}
