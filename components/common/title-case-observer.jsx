"use client";

import { useEffect } from "react";
import { looksLikeTitle, toTitleCase } from "@/lib/core/title-case.mjs";

/*
 * The one place that puts titles in title case across the app.
 *
 * Mounted once in the root layout. It finds headings and tab labels on the page
 * and rewrites their text with toTitleCase (lib/core/title-case.mjs, where the
 * rule lives), and does it again whenever the page changes. Marketing pages
 * (inside .marketing-scope) and anything marked data-no-title-case are left
 * alone, as is text that reads as a sentence.
 *
 * Only text nodes change and only when the result differs, so it settles after
 * one pass and never fights React: when React writes new text it is corrected
 * on the next frame.
 */
const TITLES = 'h1, h2, h3, h4, [role="heading"], [role="tab"], [data-title-case]';
const SKIP = ".marketing-scope, [data-no-title-case], [contenteditable], input, textarea, script, style";

function textNodesOf(element) {
  const nodes = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
  }

  return nodes;
}

function styleElement(element) {
  if (element.closest(SKIP)) return;

  const nodes = textNodesOf(element);

  if (!nodes.length) return;
  if (!looksLikeTitle(nodes.map((node) => node.nodeValue).join(""))) return;

  nodes.forEach((node, index) => {
    const next = toTitleCase(node.nodeValue, {
      first: index === 0,
      last: index === nodes.length - 1,
    });

    if (next !== node.nodeValue) node.nodeValue = next;
  });
}

export function TitleCaseObserver() {
  useEffect(() => {
    let frame = 0;
    const pending = new Set();

    const flush = () => {
      frame = 0;
      const targets = [...pending];
      pending.clear();

      for (const target of targets) {
        const owner = target.nodeType === 1 ? target : target.parentElement;

        if (!owner?.isConnected) continue;

        /* A change inside a title restyles that title; elsewhere, titles within it. */
        const title = owner.closest(TITLES);

        if (title) styleElement(title);
        else owner.querySelectorAll?.(TITLES).forEach(styleElement);
      }
    };

    const schedule = (node) => {
      pending.add(node);
      if (!frame) frame = requestAnimationFrame(flush);
    };

    const observer = new MutationObserver((records) => {
      for (const record of records) schedule(record.target);
    });

    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    schedule(document.body);

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
