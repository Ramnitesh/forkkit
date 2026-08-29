import { CheckCircle2, XCircle } from "lucide-react";

export default function StatusBadge({ status }) {
  if (!status) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const normalized = String(status).toLowerCase();

  const isActive = normalized === "active";
  const isExpired = normalized === "expired";
  const isCancelled = normalized === "cancelled" || normalized === "canceled";

  let classes = "bg-slate-100 text-slate-600";

  if (isActive) {
    classes = "bg-green-50 text-green-700";
  } else if (isExpired || isCancelled) {
    classes = "bg-red-50 text-red-700";
  } else if (normalized === "pending") {
    classes = "bg-amber-50 text-amber-700";
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${classes}`}
    >
      {isActive ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3" />
      )}

      {status}
    </span>
  );
}
