import { Monitor, Smartphone, Tablet } from "lucide-react";

export function fmt(value) {
  if (!value) return "-";

  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

export function shortHost(value) {
  if (!value) return "Direct / none";

  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return String(value).slice(0, 40);
  }
}

export function DeviceIcon({ device }) {
  const cls = "h-3.5 w-3.5";

  if (device === "mobile") return <Smartphone className={cls} />;
  if (device === "tablet") return <Tablet className={cls} />;

  return <Monitor className={cls} />;
}
