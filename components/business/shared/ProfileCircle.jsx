export function ProfileCircle({ name, phone, className = "" }) {
  const label = String(name || phone || "?").trim();
  const palette = [
    "from-orange-500 to-amber-500",
    "from-rose-500 to-pink-500",
    "from-violet-500 to-indigo-500",
    "from-sky-500 to-cyan-500",
    "from-emerald-500 to-teal-500",
    "from-fuchsia-500 to-purple-500",
  ];
  const colorIndex = Array.from(label).reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  ) % palette.length;

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-sm ${palette[colorIndex]} ${className}`}
    >
      {label.charAt(0).toUpperCase()}
    </span>
  );
}
