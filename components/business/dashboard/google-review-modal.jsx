import { toast } from "sonner";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DownloadMenuQR } from "@/components/business/dashboard/lazy";

export default function GoogleReviewModal({
  tenant,
  googleReviewUrl,
  setGoogleReviewUrl,
  generatedGoogleReviewUrl,
  setGeneratedGoogleReviewUrl,
  setShowGoogleReview,
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={() => setShowGoogleReview(false)}
    >
      <div
        className="relative max-h-[95vh] w-full max-w-md overflow-auto rounded-2xl bg-card p-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          type="button"
          onClick={() => setShowGoogleReview(false)}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="mb-3 pr-10">
          <h2 className="text-lg font-bold">Get More Google Reviews</h2>

          <p className="text-sm text-muted-foreground">
            Enter your Google review link to create a QR code for customers.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="google-review-url"
            className="text-sm font-medium"
          >
            Google review link
          </label>
          <Input
            id="google-review-url"
            type="url"
            value={googleReviewUrl}
            onChange={(event) => setGoogleReviewUrl(event.target.value)}
            placeholder="https://maps.app.goo.gl/..."
          />
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => {
              try {
                const url = new URL(googleReviewUrl.trim());

                if (!/^https?:$/.test(url.protocol)) {
                  throw new Error("Invalid review URL");
                }

                setGeneratedGoogleReviewUrl(url.toString());
              } catch {
                toast.error("Enter a valid Google review link");
              }
            }}
          >
            Generate review QR
          </Button>
        </div>

        {generatedGoogleReviewUrl && (
          <div className="mt-4">
            <DownloadMenuQR
              storefrontUrl={generatedGoogleReviewUrl}
              tenant={tenant}
              purpose="review"
            />
          </div>
        )}

        {/* Bottom info */}
        <div className="mt-4 rounded-xl bg-muted p-3 text-center">
          <p className="text-xs text-muted-foreground">
            Place this QR code at your counter, reception, billing desk, or
            share it with customers.
          </p>
        </div>

        <Button
          className="mt-3 w-full"
          variant="secondary"
          onClick={() => setShowGoogleReview(false)}
        >
          Close
        </Button>
      </div>
    </div>
  );
}
