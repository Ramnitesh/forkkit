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

export const getAddressFromCoordinates = async (latitude, longitude) => {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
  );

  if (!response.ok) {
    throw new Error("Could not find an address for this location.");
  }

  const data = await response.json();

  return {
    latitude,
    longitude,
    address: data.display_name || "",
    addressDetails: data.address || {},
    googleMapsUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
  };
};

export const getLocationErrorMessage = (error) => {
  if (!error) return "We couldn’t get your location. Try again, or pin your address on the map instead.";

  if (error?.code === 1) {
    return "Location access is blocked for this site. Tap the lock/info icon in the address bar, set Location to Allow (on iPhone: Settings → Safari → Websites → Location), then try again. You can also pin your address on the map instead.";
  }

  if (error?.code === 2) {
    return "Your location is unavailable right now. Turn on location services/GPS, move to a clearer spot, then try again. You can also pin your address on the map instead.";
  }

  if (error?.code === 3) {
    return "It took too long to find your location. Check your internet connection and try again, or pin your address on the map instead.";
  }

  return error?.message || "We couldn’t get your location. Try again, or pin your address on the map instead.";
};

export const getCurrentLocation = () => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      const message =
        "This browser doesn’t support sharing your location. Use a current browser, or pin your address on the map instead.";
      const error = new Error(message);

      error.userMessage = message;
      toast.error("Couldn’t get your location", {
        description: message,
        duration: 8000,
      });
      reject(error);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        try {
          resolve(await getAddressFromCoordinates(latitude, longitude));
        } catch (error) {
          console.error("Reverse geocoding failed:", error);

          resolve({
            latitude,
            longitude,
            address: "",
            addressDetails: {},
            googleMapsUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
          });
        }
      },
      (error) => {
        console.error("Geolocation error:", error);

        const message = getLocationErrorMessage(error);

        toast.error("Couldn’t get your location", {
          description: message,
          duration: 8000,
        });

        const detailedError = new Error(message);

        detailedError.code = error.code;
        detailedError.userMessage = message;
        reject(detailedError);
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
