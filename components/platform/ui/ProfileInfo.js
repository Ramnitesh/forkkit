export default function ProfileInfo({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-border bg-muted p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4" />}

        <span className="text-xs font-medium">{label}</span>
      </div>

      <div className="mt-2 text-sm font-semibold text-foreground break-words">
        {value || "-"}
      </div>
    </div>
  );
}
