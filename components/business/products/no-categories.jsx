"use client";

import { FolderTree, Plus } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function NoCategories({ labels }) {
  return (
    <Card className="p-8 text-center">
      <FolderTree className="h-10 w-10 mx-auto text-neutral-300" />

      <div className="mt-3 font-medium">{labels.noCategories}</div>

      <p className="text-sm text-muted-foreground mt-1">
        {labels.categoryRequired}
      </p>

      <Link href="/business/categories">
        <Button className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
          <Plus className="h-4 w-4 mr-2" />
          {labels.createCategory}
        </Button>
      </Link>
    </Card>
  );
}
