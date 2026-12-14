import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-success-surface text-success-foreground",
  warning: "bg-warning-surface text-warning-foreground",
  danger: "bg-danger-surface text-danger-foreground",
  info: "bg-info-surface text-info-foreground",
  primary: "bg-primary/10 text-primary",
  neutral: "bg-muted text-muted-foreground",
};

export default function StatusBadge({ tone = "neutral", className, children }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        TONES[tone] || TONES.neutral,
        className,
      )}
    >
      {children}
    </span>
  );
}
