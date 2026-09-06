"use client";

export default function IndociaFooter({ primaryColor }) {
  return (
    <div
      className="mt-8 border-t border-white/20 px-4 py-5 text-center"
      style={{
        backgroundColor: primaryColor || "#111827",
      }}
    >
      <p className="text-xs text-white/80">
        🇮🇳 Made with <span className="text-red-300">❤️</span> in India
        <span className="mx-2 text-white/30">·</span>
        Powered by{" "}
        <a
          href="https://indocia.in"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-white transition-opacity hover:opacity-80"
        >
          Indocia
        </a>
      </p>

      <p className="mt-2 text-[10px] text-white/50">
        © {new Date().getFullYear()} Indocia · All rights reserved
      </p>
    </div>
  );
}
