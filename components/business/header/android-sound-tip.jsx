"use client";

import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";

/*
 * A web notification cannot carry its own sound; on Android the phone plays the
 * sound of the app's notification channel, which the person can change. Shown
 * on Android only: iPhone has no such setting for web apps.
 */
export default function AndroidSoundTip() {
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    setIsAndroid(/android/i.test(navigator.userAgent));
  }, []);

  if (!isAndroid) return null;

  return (
    <div className="text-xs text-neutral-600">
      <p className="flex items-center gap-1.5 font-semibold text-neutral-800">
        <Volume2 className="h-3.5 w-3.5" />
        Set a louder sound for new orders
      </p>
      <p className="mt-1.5 leading-snug">
        Download a ring above, then set it as this app's notification sound:
      </p>
      <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 leading-snug">
        <li>Open your phone's Settings, then Apps.</li>
        <li>Choose this app (or Chrome if you use the website).</li>
        <li>Tap Notifications, then this site's entry.</li>
        <li>
          Tap Sound, choose the downloaded ring (use "Add" or "Files" if it is
          not listed), and turn the notification volume up.
        </li>
      </ol>
      <p className="mt-1 leading-snug text-neutral-500">
        Menu names vary by phone. The ring plays when the app is closed or the
        phone is locked, and stops when you open the notification.
      </p>
    </div>
  );
}
