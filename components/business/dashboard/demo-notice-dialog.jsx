import Link from "next/link";
import { Package, FolderTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function DemoNoticeDialog({ showDemoNotice, setShowDemoNotice }) {
  return (
    <Dialog open={showDemoNotice} onOpenChange={setShowDemoNotice}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Demo products &amp; categories added</DialogTitle>
          <DialogDescription>
            We’ve added up to 8 products and 2 categories as a demo so your
            dashboard isn’t empty. You can edit or remove them anytime.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <Package className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Rename, reprice, or delete the demo products.</span>
          </div>
          <div className="flex items-start gap-2">
            <FolderTree className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Rearrange or remove the demo categories.</span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowDemoNotice(false)}
          >
            Got it
          </Button>
          <Link
            href="/business/products"
            onClick={() => setShowDemoNotice(false)}
          >
            <Button type="button" variant="secondary">
              Edit demo products
            </Button>
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
