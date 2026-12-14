"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Link2, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { printQrSheet } from "@/lib/printing/resource-qr-sheet";

/* The QR code of each resource given, to download one or print them all. */
export function ResourceQrDialog({ resources, linkFor, businessName, onClose }) {
  const [codes, setCodes] = useState(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all(
      resources.map(async (resource) => {
        const url = linkFor(resource);
        const image = await QRCode.toDataURL(url, { width: 600, margin: 2, errorCorrectionLevel: "M" });
        return { id: resource.id, name: resource.name, url, image };
      }),
    )
      .then((made) => !cancelled && setCodes(made))
      .catch(() => !cancelled && toast.error("Could not create the QR codes"));

    return () => {
      cancelled = true;
    };
  }, [resources, linkFor]);

  const print = () => {
    if (!printQrSheet(codes, businessName)) {
      toast.error("Allow pop-ups for this site to print the QR codes");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {resources.length === 1 ? `QR code for ${resources[0].name}` : "Resource QR codes"}
          </DialogTitle>
          <DialogDescription>
            Scanning opens your store with that resource already selected.
          </DialogDescription>
        </DialogHeader>

        {!codes ? (
          <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-primary" />
        ) : (
          <>
            <ul className={`grid gap-3 ${codes.length > 1 ? "grid-cols-2 sm:grid-cols-3" : "mx-auto w-full max-w-60"}`}>
              {codes.map((code) => (
                <li key={code.id} className="rounded-xl border border-border p-2 text-center">
                  <img src={code.image} alt={`QR code for ${code.name}`} className="mx-auto w-full rounded-lg bg-white" />
                  <div className="mt-1 truncate text-sm font-semibold">{code.name}</div>
                  <div className="mt-1 flex justify-center gap-1">
                    <Button asChild size="sm" variant="ghost">
                      <a href={code.image} download={`qr-${code.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.png`} aria-label={`Download QR code for ${code.name}`}>
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Copy link for ${code.name}`}
                      onClick={() => copyText(code.url)}
                    >
                      <Link2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            <Button onClick={print}>
              <Printer className="mr-2 h-4 w-4" />
              {codes.length > 1 ? `Print all ${codes.length}` : "Print"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function copyText(text) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success("Link copied"))
    .catch(() => toast.error("Could not copy the link"));
}
