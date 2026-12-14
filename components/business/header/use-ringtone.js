"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_NOTIFICATION_SOUND,
  NOTIFICATION_SOUND_EVENT,
  isNotificationSound,
  playNotificationSound,
  readNotificationSound,
  rememberNotificationSound,
} from "@/lib/notification-sounds";

export default function useRingtone({ isDashboard, userId }) {
  const audioCtxRef = useRef(null);
  const [soundPreference, setSoundPreference] = useState(
    DEFAULT_NOTIFICATION_SOUND,
  );

  // Ringtone timers and active sounds.
  const ringTimerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const activeOscillatorsRef = useRef(new Set());

  /*
   * Shared AudioContext.
   */
  const ensureAudio = () => {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;

      if (!AudioCtor) return null;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }

      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }

      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  /*
   * STOP RINGTONE
   *
   * Stops the repeating timer, the 60-second timeout and every
   * currently playing oscillator.
   */
  const stopRing = useCallback(() => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }

    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }

    activeOscillatorsRef.current.forEach((oscillator) => {
      try {
        oscillator.stop();
        oscillator.disconnect();
      } catch {
        // Oscillator may already be stopped.
      }
    });

    activeOscillatorsRef.current.clear();
  }, []);

  useEffect(() => {
    const wake = () => ensureAudio();
    const onSoundChange = (event) => {
      if (
        event.detail?.userId !== (userId || "current") ||
        !isNotificationSound(event.detail.soundId)
      ) {
        return;
      }

      setSoundPreference(event.detail.soundId);
      stopRing();
    };
    const onStorageChange = (event) => {
      if (event.key !== `indocia-notification-sound:${userId || "current"}`) {
        return;
      }

      const nextPreference = readNotificationSound(userId);
      setSoundPreference(nextPreference);
      stopRing();
    };

    window.addEventListener("pointerdown", wake, { once: true });
    window.addEventListener(NOTIFICATION_SOUND_EVENT, onSoundChange);
    window.addEventListener("storage", onStorageChange);

    setSoundPreference(readNotificationSound(userId));

    const token = localStorage.getItem("indocia-token");
    let cancelled = false;
    if (token) {
      fetch("/api/business/notifications/push", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
        .then(async (response) => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.error || "Could not load notification sound");
          }
          if (cancelled || !isNotificationSound(data.soundPreference)) return;

          setSoundPreference(data.soundPreference);
          rememberNotificationSound(userId, data.soundPreference);
        })
        .catch((error) => {
          if (!cancelled) {
            console.error("Notification sound preference could not load:", error);
          }
        });
    }

    return () => {
      cancelled = true;
      stopRing();
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener(NOTIFICATION_SOUND_EVENT, onSoundChange);
      window.removeEventListener("storage", onStorageChange);
    };
  }, [stopRing, userId]);

  /*
   * DING
   *
   * Plays the ringtone repeatedly until:
   * 1. Notification bell is opened.
   * 2. A notification is clicked.
   * 3. Dashboard is opened.
   * 4. 60 seconds have passed.
   */
  const ding = useCallback(({ urgent = false } = {}) => {
    try {
      if (soundPreference === "off") return;

      const context = ensureAudio();

      if (!context) return;

      if (urgent && (ringTimerRef.current || ringTimeoutRef.current)) return;

      const ringAgainIn = (delay) => {
        ringTimerRef.current = setTimeout(() => {
          ringTimerRef.current = null;
          playRingBurst();
        }, delay);
      };

      const playRingBurst = () => {
        // The browser may not allow sound until the page is clicked. Keep
        // checking, so the waiting alert rings as soon as it is allowed.
        if (context.state !== "running") {
          if (urgent) ringAgainIn(500);
          return;
        }

        playNotificationSound(
          context,
          urgent ? soundPreference : "classic",
          urgent ? 0.22 : 0.16,
          (oscillator, gain) => {
            activeOscillatorsRef.current.add(oscillator);
            oscillator.onended = () => {
              activeOscillatorsRef.current.delete(oscillator);
              oscillator.disconnect();
              gain.disconnect();
            };
          },
        );

        if (urgent) ringAgainIn(2500);
      };

      if (urgent) {
        ringTimeoutRef.current = setTimeout(stopRing, 60000);
      }
      playRingBurst();
    } catch {
      // Silence is an acceptable fallback.
    }
  }, [soundPreference, stopRing]);

  /*
   * Stop ringtone when dashboard opens.
   */
  useEffect(() => {
    if (isDashboard) {
      stopRing();
    }
  }, [isDashboard, stopRing]);

  /*
   * Clean up ringtone when the header unmounts.
   */
  useEffect(() => {
    return () => stopRing();
  }, [stopRing]);

  return { ding, stopRing };
}
