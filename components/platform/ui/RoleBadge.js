export default function RoleBadge({ role }) {
  const normalized = String(role || "").toLowerCase();

  let classes = "bg-blue-50 text-blue-700";

  if (normalized === "admin" || normalized === "superadmin") {
    classes = "bg-purple-50 text-purple-700";
  } else if (normalized === "owner") {
    classes = "bg-indigo-50 text-indigo-700";
  }

  return (
    <span
      className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${classes}`}
    >
      {role || "user"}
    </span>
  );
}
