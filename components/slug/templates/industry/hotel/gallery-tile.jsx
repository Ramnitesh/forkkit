"use client";

/* One photo of the property gallery. */
export default function GalleryTile({ image, name, onOpen, className = "" }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`relative block w-full overflow-hidden rounded-2xl ${className} bg-primary text-primary-foreground hover:bg-primary/90`}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt={name}
          className="h-full w-full object-cover transition duration-500 hover:scale-105"
        />
      ) : (
        <div className="grid h-full w-full place-items-center text-4xl">🏨</div>
      )}
    </button>
  );
}
