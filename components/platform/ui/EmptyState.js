/**
 * Empty-state placeholder for platform tables.
 *
 * Backwards compatible: existing callers pass just `text` and get the
 * original one-line render. Pages that want a richer empty state pass
 * `icon` / `title` / `description` / `action`.
 */
export default function EmptyState({
  text = "No records found.",
  icon: Icon = null,
  title = "",
  description = "",
  action = null,
}) {
  if (!Icon && !title && !action) {
    return <div className="py-16 text-center text-sm text-slate-400">{text}</div>;
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
      {Icon && (
        <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center">
          <Icon className="h-5 w-5 text-slate-400" />
        </div>
      )}

      {title && (
        <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      )}

      {(description || (!title && text)) && (
        <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
          {description || text}
        </p>
      )}

      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
