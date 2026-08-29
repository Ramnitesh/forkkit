export default function EmptyState({ text = "No records found." }) {
  return <div className="py-16 text-center text-sm text-slate-400">{text}</div>;
}
