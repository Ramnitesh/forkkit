"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Info,
  Loader2,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_NOTIFICATION_SOUND,
  NOTIFICATION_SOUNDS,
  isNotificationSound,
  playNotificationSound,
  readNotificationSound,
  rememberNotificationSound,
} from "@/lib/notification-sounds";

export function NotificationSoundsTab({ userId }) {
  const [soundId, setSoundId] = useState(DEFAULT_NOTIFICATION_SOUND);
  const [saving, setSaving] = useState(false);
  const [loadingPreference, setLoadingPreference] = useState(true);
  const audioContextRef = useRef(null);

  useEffect(
    () => () => {
      audioContextRef.current?.close();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem("indocia-token");

    setSoundId(readNotificationSound(userId));

    if (!token) {
      setLoadingPreference(false);
      return undefined;
    }

    fetch("/api/business/notifications/push", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Could not load sound preference");
        }
        if (!cancelled && isNotificationSound(data.soundPreference)) {
          setSoundId(data.soundPreference);
          rememberNotificationSound(userId, data.soundPreference);
        }
      })
      .catch((error) => {
        console.error("Notification sound preference could not load:", error);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreference(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const saveSound = async (nextSoundId) => {
    if (saving || nextSoundId === soundId) return;

    const token = localStorage.getItem("indocia-token");
    if (!token) {
      toast.error("Please sign in again to save notification settings");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/business/notifications/push", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ soundPreference: nextSoundId }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Could not save notification sound");
      }

      rememberNotificationSound(userId, nextSoundId);
      setSoundId(nextSoundId);
      toast.success(
        nextSoundId === "off"
          ? "Notification sounds turned off"
          : "Notification sound saved",
      );
    } catch (error) {
      toast.error(error.message || "Could not save notification sound");
    } finally {
      setSaving(false);
    }
  };

  const previewSound = async (previewId) => {
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("Audio preview is not supported in this browser");
      }

      audioContextRef.current ||= new AudioContextClass();
      if (audioContextRef.current.state === "suspended") {
        await audioContextRef.current.resume();
      }
      playNotificationSound(audioContextRef.current, previewId, 0.12);
    } catch (error) {
      toast.error(error.message || "Could not play sound preview");
    }
  };

  return (
    <section className="w-full pb-4">
      <header className="mb-4 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-100">
            {soundId === "off" ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-900 sm:text-lg">
              Notification sounds
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-neutral-600 sm:text-sm">
              Pick a new-order tone. It repeats for up to 60 seconds; other
              alerts use a short chime.
            </p>
          </div>
        </div>
        <span className="inline-flex min-h-8 max-w-full items-center gap-1.5 self-start rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700 sm:self-center">
          {loadingPreference ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading choice
            </>
          ) : saving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving
            </>
          ) : (
            <>
              {soundId === "off" ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Selected: {NOTIFICATION_SOUNDS.find((sound) => sound.id === soundId)?.name}
            </>
          )}
        </span>
      </header>

      <div
        role="group"
        aria-label="Notification sound options"
        className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3"
      >
        {NOTIFICATION_SOUNDS.map((sound) => {
          const selected = sound.id === soundId;
          const muted = sound.id === "off";

          return (
            <div
              key={sound.id}
              className={`flex min-h-[88px] items-center gap-2.5 rounded-2xl border p-2.5 transition-colors sm:min-h-24 sm:gap-3 sm:p-3 ${
                selected
                  ? "border-primary/60 bg-primary/[0.04] shadow-sm ring-2 ring-primary/10"
                  : "border-neutral-200 bg-white hover:border-neutral-300 hover:shadow-sm"
              }`}
            >
              <button
                type="button"
                aria-pressed={selected}
                disabled={saving || loadingPreference}
                onClick={() => saveSound(sound.id)}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 sm:gap-3"
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                    <span className="truncate">{sound.name}</span>
                    {selected && (
                      <Check
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                      />
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-neutral-500 sm:text-xs">
                    {sound.description}
                  </span>
                </span>
              </button>

              {!muted && (
                <button
                  type="button"
                  aria-label={`Preview ${sound.name}`}
                  title={`Preview ${sound.name}`}
                  disabled={saving || loadingPreference}
                  onClick={() => previewSound(sound.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 transition hover:border-primary/30 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                >
                  <Play className="h-4 w-4 fill-current" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <aside className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-3 text-xs leading-relaxed text-blue-900 sm:mt-5 sm:px-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          Custom tones play while the business app is open. When closed, your
          device controls notification sounds; Off requests silent push where
          supported. Storefront uses the short customer-side chime.
        </p>
      </aside>
    </section>
  );
}
