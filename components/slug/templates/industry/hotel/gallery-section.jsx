"use client";

import { Button } from "@/components/ui/button";
import { Images } from "lucide-react";
import GalleryTile from "./gallery-tile";

/* Lead photos at the top of the page. */
export default function GallerySection({
  t,
  galleryImages,
  setLightboxOpen,
}) {
  return (
    <section id="overview" className="scroll-mt-40">
      <div className="w-full">
        {galleryImages.length >= 3 ? (
          <div className="grid gap-2 md:h-[440px] md:grid-cols-4 md:grid-rows-2">
            <GalleryTile
              image={galleryImages[0]}
              name={t.name}
              onOpen={() => setLightboxOpen(true)}
              className="md:col-span-2 md:row-span-2 aspect-[16/10] md:aspect-auto"
            />

            {galleryImages.slice(1, 5).map((image, index) => (
              <GalleryTile
                key={index}
                image={image}
                name={t.name}
                onOpen={() => setLightboxOpen(true)}
                className="hidden md:block"
              />
            ))}
          </div>
        ) : (
          <GalleryTile
            image={galleryImages[0]}
            name={t.name}
            onOpen={() => setLightboxOpen(true)}
            className="aspect-[16/10] md:aspect-[16/6]"
          />
        )}

        <div className="mx-auto flex max-w-7xl justify-end px-3 pt-2 md:px-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLightboxOpen(true)}
          >
            <Images className="h-4 w-4" />
            View photos
          </Button>
        </div>
      </div>
    </section>
  );
}
