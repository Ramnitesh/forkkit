"use client";

import { FolderTree, Scissors } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function CategoryEmptyState({ isService, labels }) {
  return (
    <Card className="p-10 text-center">
      {isService ? (
        <Scissors className="mx-auto h-12 w-12 text-muted-foreground/40" />
      ) : (
        <FolderTree className="mx-auto h-12 w-12 text-muted-foreground/40" />
      )}

      <div className="mt-3 font-medium">{labels.noCategories}</div>

      <p className="mt-1 text-sm text-muted-foreground">
        {labels.noCategoriesDescription}
      </p>
    </Card>
  );
}
