"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  getAddressFromCoordinates,
  getCurrentLocation,
  getLocationErrorMessage,
} from "@/lib/utils";

const TILE_SIZE = 256;
const DEFAULT_CENTER = { latitude: 20.5937, longitude: 78.9629 };
const MAX_LATITUDE = 85.05112878;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;

const clampZoom = (value) =>
  Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(value)));

const toWorldPixel = ({ latitude, longitude }, zoom) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const lat = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
  const sin = Math.sin((lat * Math.PI) / 180);

  return {
    x: ((longitude + 180) / 360) * scale,
    y:
      (0.5 -
        Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) *
      scale,
  };
};

const fromWorldPixel = ({ x, y }, zoom) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const wrappedX = ((x % scale) + scale) % scale;
  const latitude =
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) * 180) /
    Math.PI;

  return {
    latitude,
    longitude: (wrappedX / scale) * 360 - 180,
  };
};

const isValidLocation = (location) =>
  Number.isFinite(Number(location?.latitude)) &&
  Number.isFinite(Number(location?.longitude));

export default function DeliveryLocationPicker({
  initialLocation,
  fallbackCenter,
  brandColor,
  onClose,
  onSelect,
}) {
  const initialCenter = isValidLocation(initialLocation)
    ? {
        latitude: Number(initialLocation.latitude),
        longitude: Number(initialLocation.longitude),
      }
    : isValidLocation(fallbackCenter)
      ? {
          latitude: Number(fallbackCenter.latitude),
          longitude: Number(fallbackCenter.longitude),
        }
      : DEFAULT_CENTER;
  const [center, setCenter] = useState(initialCenter);
  const [pin, setPin] = useState(
    isValidLocation(initialLocation) ? initialLocation : null,
  );
  const [zoom, setZoom] = useState(15);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [locating, setLocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const mapRef = useRef(null);
  const pointersRef = useRef(new Map());
  const dragRef = useRef(null);
  const pinchRef = useRef(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    const resizeObserver = new ResizeObserver(([entry]) => {
      setDimensions({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    resizeObserver.observe(map);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;

      if (searchOpen) {
        setSearchOpen(false);
        return;
      }

      onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, searchOpen]);

  useEffect(() => {
    const query = searchQuery.trim();

    if (query.length < 3) {
      setSearchResults([]);
      setSearching(false);
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);

      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );

        if (!response.ok) throw new Error("Search is unavailable right now");

        const data = await response.json();

        setSearchResults(
          (data || []).map((item) => ({
            id: String(item.place_id || `${item.lat}-${item.lon}`),
            label: item.display_name || "",
            address: item.display_name || "",
            addressDetails: item.address || {},
            latitude: Number(item.lat),
            longitude: Number(item.lon),
          })),
        );
        setSearchOpen(true);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSearchResults([]);
          setSearchOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const centerPixel = useMemo(() => toWorldPixel(center, zoom), [center, zoom]);
  const tiles = useMemo(() => {
    const width = dimensions.width || 640;
    const height = dimensions.height || 320;
    const left = centerPixel.x - width / 2;
    const top = centerPixel.y - height / 2;
    const firstX = Math.floor(left / TILE_SIZE);
    const lastX = Math.floor((left + width) / TILE_SIZE);
    const firstY = Math.floor(top / TILE_SIZE);
    const lastY = Math.floor((top + height) / TILE_SIZE);
    const tileCount = 2 ** zoom;
    const result = [];

    for (let y = firstY; y <= lastY; y += 1) {
      if (y < 0 || y >= tileCount) continue;

      for (let x = firstX; x <= lastX; x += 1) {
        const wrappedX = ((x % tileCount) + tileCount) % tileCount;
        result.push({
          key: `${zoom}/${wrappedX}/${y}`,
          x: x * TILE_SIZE - left,
          y: y * TILE_SIZE - top,
          src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`,
        });
      }
    }

    return result;
  }, [centerPixel, dimensions, zoom]);

  const marker = useMemo(() => {
    if (!isValidLocation(pin)) return null;
    const point = toWorldPixel(pin, zoom);

    return {
      x: point.x - centerPixel.x + dimensions.width / 2,
      y: point.y - centerPixel.y + dimensions.height / 2,
    };
  }, [centerPixel, dimensions, pin, zoom]);

  const selectSearchResult = (result) => {
    const point = {
      latitude: Number(result.latitude),
      longitude: Number(result.longitude),
    };

    setCenter(point);
    setPin({ ...result, ...point });
    setZoom((value) => Math.max(value, 16));
    setSearchQuery(result.label);
    setSearchResults([]);
    setSearchOpen(false);
    setLocationError("");
  };

  const handlePointerDown = (event) => {
    if (!mapRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.preventDefault();
    mapRef.current.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        center: centerPixel,
      };
      pinchRef.current = null;
      draggedRef.current = false;
      return;
    }

    if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      const rect = mapRef.current.getBoundingClientRect();
      const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));

      pinchRef.current = {
        distance,
        zoom,
        center: centerPixel,
        midpoint: {
          x: (first.x + second.x) / 2 - rect.left - rect.width / 2,
          y: (first.y + second.y) / 2 - rect.top - rect.height / 2,
        },
      };
      dragRef.current = null;
      draggedRef.current = true;
    }
  };

  const handlePointerMove = (event) => {
    if (!pointersRef.current.has(event.pointerId)) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const [first, second] = Array.from(pointersRef.current.values()).slice(0, 2);
      const rect = mapRef.current?.getBoundingClientRect();
      if (!rect) return;

      const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
      const nextZoom = clampZoom(
        pinchRef.current.zoom + Math.log2(distance / pinchRef.current.distance),
      );
      const midpoint = {
        x: (first.x + second.x) / 2 - rect.left - rect.width / 2,
        y: (first.y + second.y) / 2 - rect.top - rect.height / 2,
      };

      if (nextZoom !== zoom) {
        const anchorWorld = {
          x: pinchRef.current.center.x + pinchRef.current.midpoint.x,
          y: pinchRef.current.center.y + pinchRef.current.midpoint.y,
        };
        const anchor = fromWorldPixel(anchorWorld, pinchRef.current.zoom);
        const anchorAtNextZoom = toWorldPixel(anchor, nextZoom);

        setCenter(
          fromWorldPixel(
            {
              x: anchorAtNextZoom.x - midpoint.x,
              y: anchorAtNextZoom.y - midpoint.y,
            },
            nextZoom,
          ),
        );
        setZoom(nextZoom);
      }

      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      draggedRef.current = true;
    }

    if (draggedRef.current) {
      setCenter(
        fromWorldPixel(
          {
            x: drag.center.x - deltaX,
            y: drag.center.y - deltaY,
          },
          zoom,
        ),
      );
    }
  };

  const handlePointerUp = (event) => {
    pointersRef.current.delete(event.pointerId);

    if (mapRef.current?.hasPointerCapture?.(event.pointerId)) {
      mapRef.current.releasePointerCapture(event.pointerId);
    }

    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [pointerId, point] = Array.from(pointersRef.current.entries())[0];

      dragRef.current = {
        pointerId,
        x: point.x,
        y: point.y,
        center: toWorldPixel(center, zoom),
      };
    }
  };

  const handleMapClick = (event) => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }

    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;

    const location = fromWorldPixel(
      {
        x: centerPixel.x + event.clientX - rect.left - rect.width / 2,
        y: centerPixel.y + event.clientY - rect.top - rect.height / 2,
      },
      zoom,
    );

    setPin(location);
    setLocationError("");
  };

  const handleUseCurrentLocation = async () => {
    try {
      setLocating(true);
      setLocationError("");

      const location = await getCurrentLocation();
      const point = {
        latitude: Number(location.latitude),
        longitude: Number(location.longitude),
      };

      setCenter(point);
      setPin({ ...location, ...point });
    } catch (error) {
      console.error("Failed to get current location:", error);
      setLocationError(error.userMessage || getLocationErrorMessage(error));
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = async () => {
    if (!isValidLocation(pin)) {
      toast.error("Choose a point on the map first");
      return;
    }

    try {
      setResolving(true);
      const location = pin.address
        ? pin
        : {
            ...pin,
            ...(await getAddressFromCoordinates(
              Number(pin.latitude),
              Number(pin.longitude),
            )),
          };

      if (!location.address) {
        throw new Error("Could not find an address for this location.");
      }

      onSelect(location);
    } catch (error) {
      toast.error(
        error.message || "Could not find an address for this location.",
      );
    } finally {
      setResolving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-location-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2
              id="delivery-location-title"
              className="text-base font-bold text-slate-900"
            >
              Pin your delivery location
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search for an area, tap the map, or pinch to zoom.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close location picker"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="relative p-3 pb-0 sm:px-5 sm:pt-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                placeholder="Search area, street or PIN code"
                aria-label="Search delivery location"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400"
              />

              {searching && (
                <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
              )}
            </div>

            {searchOpen && (
              <div className="absolute left-3 right-3 top-[calc(100%-4px)] z-30 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl sm:left-5 sm:right-5">
                {searchResults.length ? (
                  searchResults.map((result) => (
                    <button
                      key={result.id}
                      type="button"
                      onClick={() => selectSearchResult(result)}
                      className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2.5 text-left last:border-b-0 hover:bg-slate-50"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />

                      <span className="line-clamp-2 text-xs text-slate-700">
                        {result.label}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-3 text-xs text-slate-500">
                    {searchQuery.trim().length < 3
                      ? "Type at least 3 characters to search."
                      : "No matching locations found."}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="relative mx-4 mt-3 overflow-hidden rounded-xl border border-slate-200 sm:mx-5">
            <div
              ref={mapRef}
              role="application"
              aria-label="Map for choosing delivery location"
              className="relative h-[min(48vh,380px)] min-h-[260px] w-full cursor-crosshair overflow-hidden bg-slate-100"
              style={{ touchAction: "none" }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onClick={handleMapClick}
            >
              {tiles.map((tile) => (
                <img
                  key={tile.key}
                  src={tile.src}
                  alt=""
                  draggable="false"
                  className="pointer-events-none absolute h-64 w-64 select-none"
                  style={{ left: tile.x, top: tile.y }}
                />
              ))}

              {marker &&
                marker.x >= 0 &&
                marker.x <= dimensions.width &&
                marker.y >= 0 &&
                marker.y <= dimensions.height && (
                  <MapPin
                    aria-label="Selected location"
                    className="pointer-events-none absolute z-10 h-9 w-9 -translate-x-1/2 -translate-y-full drop-shadow-md"
                    style={{
                      left: marker.x,
                      top: marker.y,
                      color: brandColor,
                      fill: "white",
                    }}
                  />
                )}

              <div className="absolute right-3 top-3 z-20 flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoom >= MAX_ZOOM}
                  onClick={(event) => {
                    event.stopPropagation();
                    setZoom((value) => Math.min(MAX_ZOOM, value + 1));
                  }}
                  className="p-2 text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoom <= MIN_ZOOM}
                  onClick={(event) => {
                    event.stopPropagation();
                    setZoom((value) => Math.max(MIN_ZOOM, value - 1));
                  }}
                  className="border-t border-slate-200 p-2 text-slate-700 hover:bg-slate-50 disabled:text-slate-300"
                >
                  <Minus className="h-4 w-4" />
                </button>
              </div>

              <div className="absolute bottom-1 left-1 z-20 rounded bg-white/80 px-1.5 py-0.5 text-[10px] text-slate-600">
                ©{" "}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                  className="underline"
                >
                  OpenStreetMap contributors
                </a>
              </div>
            </div>
          </div>

          {locationError && (
            <p
              role="alert"
              className="mx-4 mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 sm:mx-5"
            >
              {locationError}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <Button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating || resolving}
            className="rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LocateFixed className="mr-2 h-4 w-4" />
            {locating ? "Finding location..." : "Use current location"}
          </Button>

          <div className="flex gap-2">
            <Button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!isValidLocation(pin) || locating || resolving}
              className="flex-1 rounded-lg text-xs font-semibold sm:flex-none"
              style={{ backgroundColor: brandColor, color: "#fff" }}
            >
              {resolving ? "Finding address..." : "Use this location"}
            </Button>
          </div>
        </footer>
      </section>
    </div>
  );
}
