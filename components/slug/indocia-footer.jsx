"use client";

import { getReadableColor } from "@/lib/utils";

export default function IndociaFooter({ primaryColor }) {
  return (
    <div
      className="mt-8 border-t px-4 py-5 text-center"
      style={{
        backgroundColor: primaryColor || "#111827",
        color: getReadableColor(primaryColor || "#111827"),
        borderColor: `${getReadableColor(primaryColor || "#111827")}33`,
      }}
    >
      <p
        className="text-xs text-white/80"
        style={{ color: getReadableColor(primaryColor || "#111827") }}
      >
        🇮🇳 Made with <span className="text-red-300">❤️</span> in India
        <span
          className="mx-2 text-white/30"
          style={{ color: getReadableColor(primaryColor || "#111827") }}
        >
          ·
        </span>
        Powered by{" "}
        <a
          href="https://indocia.in"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-white transition-opacity hover:opacity-80"
          style={{ color: getReadableColor(primaryColor || "#111827") }}
        >
          Indocia
        </a>
      </p>

      <p
        className="mt-2 text-[10px] text-white/50"
        style={{ color: getReadableColor(primaryColor || "#111827") }}
      >
        <a
          href="https://indocia.in/stores"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          All stores
        </a>
        <span className="mx-2">·</span>
        <a
          href="https://indocia.in/products"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          Products
        </a>
      </p>

      <p
        className="mt-2 text-[10px] text-white/50"
        style={{ color: getReadableColor(primaryColor || "#111827") }}
      >
        © {new Date().getFullYear()} Indocia · All rights reserved
      </p>
    </div>
  );
}
