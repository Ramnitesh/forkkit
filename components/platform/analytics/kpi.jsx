export default function Kpi({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Icon className={`h-3.5 w-3.5 ${accent || "text-slate-400"}`} />

        <span>{label}</span>
      </div>

      <div className="mt-2 text-2xl font-bold text-slate-900">
        {Number(value || 0).toLocaleString("en-IN")}
      </div>
    </div>
  );
}
