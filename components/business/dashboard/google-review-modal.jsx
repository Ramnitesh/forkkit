import { toast } from "sonner";
import Modal from "@/components/ui/modal";
import { Label } from "@/components/ui/label";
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
    <Modal
      title="Get More Google Reviews"
      description="Enter your Google review link to create a QR code for customers."
      maxWidth="max-w-md"
      onClose={() => setShowGoogleReview(false)}
      footer={
        <Button variant="secondary" onClick={() => setShowGoogleReview(false)}>
          Close
        </Button>
      }
    >
        <div className="space-y-2">
          <Label htmlFor="google-review-url">Google review link</Label>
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
    </Modal>
  );
}
