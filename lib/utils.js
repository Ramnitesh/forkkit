import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { toast } from "sonner";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const formatDateTime = (date) => {
  if (!date) return "";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(date));
};

export const getCurrentLocation = () => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      const error = new Error("Location is not supported by your browser.");

      toast.error(error.message);
      reject(error);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
          );

          if (!response.ok) {
            throw new Error("Failed to get address");
          }

          const data = await response.json();

          // Google Maps link using coordinates
          const googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;

          resolve({
            latitude,
            longitude,
            address: data.display_name || "",
            addressDetails: data.address || {},
            googleMapsUrl,
          });
        } catch (error) {
          console.error("Reverse geocoding failed:", error);

          // Even if address lookup fails,
          // we can still create the Google Maps link.
          const googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;

          resolve({
            latitude,
            longitude,
            address: "",
            addressDetails: {},
            googleMapsUrl,
          });
        }
      },
      (error) => {
        console.error("Geolocation error:", error);

        if (error.code === error.PERMISSION_DENIED) {
          toast.error("Location permission was denied.");
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          toast.error("Location information is unavailable.");
        } else if (error.code === error.TIMEOUT) {
          toast.error("Location request timed out.");
        } else {
          toast.error("Unable to get your current location.");
        }

        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  });
};
