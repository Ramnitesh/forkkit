"use client";

import { useCallback, useEffect, useRef } from "react";

const RING_PATTERN = [
  { frequency: 1046, start: 0, duration: 0.22 },
  { frequency: 1318, start: 0.28, duration: 0.22 },
  { frequency: 1568, start: 0.56, duration: 0.35 },
  { frequency: 1318, start: 1.15, duration: 0.48 },
  { frequency: 1046, start: 1.75, duration: 0.48 },
];

export default function useRingtone({ isDashboard }) {
  const audioCtxRef = useRef(null);

  // Ringtone timers and active sounds.
  const ringTimerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const chimeTimerRef = useRef(null);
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

    if (chimeTimerRef.current) {
      clearTimeout(chimeTimerRef.current);
      chimeTimerRef.current = null;
    }

    activeOscillatorsRef.current.forEach((oscillator) => {
      // Disconnect first: it silences a note that is queued but not yet playing.
      try {
        oscillator.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        oscillator.stop();
      } catch {
        // Already stopped.
      }
    });

    activeOscillatorsRef.current.clear();
  }, []);

  useEffect(() => {
    const wake = () => ensureAudio();

    window.addEventListener("pointerdown", wake, { once: true });

    return () => window.removeEventListener("pointerdown", wake);
  }, []);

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
      const context = ensureAudio();

      if (!context) return;

      const play = (volume, offset = 0) => {
        RING_PATTERN.forEach(({ frequency, start, duration }) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          const playAt = context.currentTime + offset + start;

          oscillator.type = "triangle";
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0.0001, playAt);
          gain.gain.exponentialRampToValueAtTime(volume, playAt + 0.025);
          gain.gain.setValueAtTime(volume, playAt + duration - 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, playAt + duration);

          oscillator.connect(gain);
          gain.connect(context.destination);
          activeOscillatorsRef.current.add(oscillator);
          oscillator.onended = () => {
            activeOscillatorsRef.current.delete(oscillator);
            oscillator.disconnect();
            gain.disconnect();
          };

          oscillator.start(playAt);
          oscillator.stop(playAt + duration);
        });
      };

      // The browser may not allow sound until the page is clicked, so both
      // kinds of alert keep checking and sound as soon as it is allowed.
      if (!urgent) {
        if (chimeTimerRef.current) return;

        const giveUpAt = Date.now() + 60000;
        const chime = () => {
          chimeTimerRef.current = null;
          if (context.state === "running") {
            play(0.16);
          } else if (Date.now() < giveUpAt) {
            chimeTimerRef.current = setTimeout(chime, 500);
          }
        };
        chime();
        return;
      }

      if (ringTimerRef.current || ringTimeoutRef.current) return;

      // Every burst of the minute is queued on the audio clock at once. A tab
      // the user has left is slowed down (timers can fire only once a minute),
      // but queued sound is not, so the ring keeps its rhythm in the background.
      const playRingBurst = () => {
        if (context.state === "running") {
          ringTimerRef.current = null;
          for (let offset = 0; offset < 60; offset += 2.5) play(0.22, offset);
          return;
        }

        ringTimerRef.current = setTimeout(playRingBurst, 500);
      };

      ringTimeoutRef.current = setTimeout(stopRing, 60000);
      playRingBurst();
    } catch {
      // Silence is an acceptable fallback.
    }
  }, [stopRing]);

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
