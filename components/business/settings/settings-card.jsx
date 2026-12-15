import { Card } from "@/components/ui/card";

/* One group of related settings, with its heading. */
export function SettingsCard({ title, description, children }) {
  return (
    <Card className="p-4 shadow-none sm:p-5">
      <h3 className="text-sm font-semibold">{title}</h3>

      {description && (
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      )}

      <div className="mt-4">{children}</div>
    </Card>
  );
}
