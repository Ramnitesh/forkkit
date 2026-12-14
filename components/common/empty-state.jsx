import { Inbox } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default function EmptyState({ icon: Icon = Inbox, title = "Nothing here yet", description, action, className }) {
  return (
    <Card className={cn("p-8 text-center shadow-none sm:p-10", className)}>
      <Icon className="mx-auto h-10 w-10 text-muted-foreground/40" />
      <h3 className="mt-3 font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
