import Link from "next/link";
import { X, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function WelcomeBanner({
  isSalon,
  isService,
  labels,
  setShowWelcome,
}) {
  return (
    <Card className="relative mb-4 p-4 shadow-none">
      <button
        type="button"
        onClick={() => setShowWelcome(false)}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Sparkles className="h-4 w-4" />
        </div>

        <div>
          <div className="text-sm font-bold">
            {isSalon
              ? "Your salon is live! 🎉"
              : "Your storefront is live! 🎉"}
          </div>

          <div className="text-xs text-muted-foreground">
            {isService
              ? `Next steps: add your services, customize your ${isSalon ? "salon" : "storefront"}, then share your booking link on Instagram, Google, or WhatsApp.`
              : "Next steps: add products, then share your link on Instagram bio / Google profile / WhatsApp status."}
          </div>

          <div className="mt-2.5 flex gap-1.5">
            <Link href="/business/products">
              <Button size="sm" variant="secondary">
                {labels.addFirst}
              </Button>
            </Link>

            <Link href="/business/settings">
              <Button size="sm" variant="secondary">
                Customize branding
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
