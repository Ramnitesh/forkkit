/* A ring around a button with one dash for each story inside. */
export function StoryRing({ count, width, height, radius, className = "" }) {
  const gap = count > 1 ? 2.4 : 0;

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      className={`pointer-events-none absolute inset-0 text-primary ${className}`}
    >
      <rect
        x="1"
        y="1"
        width={width - 2}
        height={height - 2}
        rx={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        pathLength="100"
        strokeDasharray={`${100 / count - gap} ${gap}`}
      />
    </svg>
  );
}
