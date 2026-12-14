export default function ErrorAlert({ children }) {
  if (!children) return null;

  return (
    <div role="alert" className="mb-4 rounded-xl border border-danger/20 bg-danger-surface px-4 py-3 text-sm text-danger-foreground">
      {children}
    </div>
  );
}
