import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { toast } from "sonner";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const formatDateTime = (date) => {
  if (!date) return "";

  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(date));
};

export const formatDate = (dateValue) => {
  if (!dateValue) return "Select date";

  return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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

export const getReadableColor = (color) => {
  if (!color) return "#0f172a";

  const hex = color.replace("#", "");

  if (hex.length !== 6) return "#0f172a";

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  // Relative luminance approximation
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;

  return brightness < 150 ? "#ffffff" : "#0f172a";
};

export function getReadableTextColor(
  color,
  background = "#ffffff",
  fallback = "#0f172a",
) {
  if (!color) return fallback;

  const hexToRgb = (hex) => {
    hex = hex.replace("#", "").trim();

    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }

    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;

    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  };

  const getLuminance = ({ r, g, b }) => {
    const values = [r, g, b].map((value) => {
      const channel = value / 255;
      return channel <= 0.03928
        ? channel / 12.92
        : Math.pow((channel + 0.055) / 1.055, 2.4);
    });

    return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  };

  const foreground = hexToRgb(color);
  const backgroundRgb = hexToRgb(background);

  if (!foreground || !backgroundRgb) {
    return fallback;
  }

  const foregroundLuminance = getLuminance(foreground);
  const backgroundLuminance = getLuminance(backgroundRgb);

  const lighter = Math.max(foregroundLuminance, backgroundLuminance);

  const darker = Math.min(foregroundLuminance, backgroundLuminance);

  const contrastRatio = (lighter + 0.05) / (darker + 0.05);

  // Already readable - preserve the original color
  if (contrastRatio >= 4.5) {
    return color;
  }

  // Try black and white
  const blackContrast =
    (Math.max(backgroundLuminance, 0) + 0.05) /
    (Math.min(backgroundLuminance, 0) + 0.05);

  const whiteContrast =
    (Math.max(backgroundLuminance, 1) + 0.05) /
    (Math.min(backgroundLuminance, 1) + 0.05);

  return whiteContrast >= blackContrast ? "#ffffff" : "#0f172a";
}

let pendingWhatsappWindow = null;

export function primeWhatsappPopup() {
  if (typeof window === "undefined") return null;

  if (pendingWhatsappWindow && !pendingWhatsappWindow.closed) {
    return pendingWhatsappWindow;
  }

  pendingWhatsappWindow = window.open("", "_blank");

  return pendingWhatsappWindow;
}

export function closeWhatsappPopup() {
  if (pendingWhatsappWindow && !pendingWhatsappWindow.closed) {
    pendingWhatsappWindow.close();
  }

  pendingWhatsappWindow = null;
}

export function openWhatsappPopup(url) {
  if (!url || typeof window === "undefined") {
    closeWhatsappPopup();
    return;
  }

  const popup = pendingWhatsappWindow;

  pendingWhatsappWindow = null;

  if (popup && !popup.closed) {
    popup.opener = null;
    popup.location.href = url;
    popup.focus();
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}
