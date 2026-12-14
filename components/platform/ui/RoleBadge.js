import StatusBadge from "@/components/common/status-badge";

export default function RoleBadge({ role }) {
  const normalized = String(role || "").toLowerCase();
  const tone = ["admin", "superadmin", "owner"].includes(normalized) ? "primary" : "info";

  return <StatusBadge tone={tone}>{role || "user"}</StatusBadge>;
}
