export default function ProfileInfo({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
      <div className="flex items-center gap-2 text-slate-400">
        {Icon && <Icon className="h-4 w-4" />}

        <span className="text-xs font-medium">{label}</span>
      </div>

      <div className="mt-2 text-sm font-semibold text-slate-900 break-words">
        {value || "-"}
      </div>
    </div>
  );
}
