import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

/* A placeholder for a setting that is planned. It has nothing to fill in yet. */
export function ComingSoonCard({ icon, title, description, items = [] }) {
  return (
    <Card className="border-dashed p-4 shadow-none sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {icon}
          {title}
        </h3>
        <Badge variant="secondary">Coming soon</Badge>
      </div>

      <p className="mt-1 text-xs text-muted-foreground">{description}</p>

      {items.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
