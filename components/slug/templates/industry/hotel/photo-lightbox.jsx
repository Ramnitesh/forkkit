"use client";

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { X } from "lucide-react";

/* All photos, full screen. */
export default function PhotoLightbox({
  t,
  galleryImages,
  lightboxOpen,
  setLightboxOpen,
}) {
  return (
    <Sheet open={lightboxOpen} onOpenChange={setLightboxOpen}>
      <SheetContent
        side="bottom"
        hideClose
        className="h-[100dvh] max-h-[100dvh] overflow-y-auto bg-slate-950 p-0"
      >
        <SheetTitle className="sr-only">Property photos</SheetTitle>

        <SheetDescription className="sr-only">
          All photos of {t.name}
        </SheetDescription>

        <div className="sticky top-0 z-10 flex items-center justify-between bg-slate-950/90 px-4 py-3 backdrop-blur">
          <p className="text-sm font-bold text-white">
            Photos · {galleryImages.length}
          </p>

          <SheetClose asChild>
            <button
              type="button"
              aria-label="Close photos"
              className="grid h-9 w-9 place-items-center rounded-full /10 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              <X className="h-4 w-4" />
            </button>
          </SheetClose>
        </div>

        <div className="space-y-3 p-4">
          {galleryImages.map((image, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={index}
              src={image}
              alt={`${t.name} ${index + 1}`}
              className="w-full rounded-2xl object-cover"
            />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
