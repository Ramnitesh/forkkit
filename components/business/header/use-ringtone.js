"use client";

import { useCallback, useEffect, useRef } from "react";

export default function useRingtone({ isDashboard }) {
  const audioCtxRef = useRef(null);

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

  useEffect(() => {
    const wake = () => ensureAudio();

    window.addEventListener("pointerdown", wake, { once: true });

    return () => window.removeEventListener("pointerdown", wake);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  /*
   * DING
   *
   * Plays the ringtone repeatedly until:
   * 1. Notification bell is opened.
   * 2. A notification is clicked.
   * 3. Dashboard is opened.
   * 4. 60 seconds have passed.
   */
  const ding = () => {
    try {
      const context = ensureAudio();

      if (!context) return;

      // Prevent multiple ringtone loops.
      if (ringTimerRef.current || ringTimeoutRef.current) return;

      const pattern = [
        { frequency: 1046, start: 0, duration: 0.22 },
        { frequency: 1318, start: 0.28, duration: 0.22 },
        { frequency: 1568, start: 0.56, duration: 0.35 },
        { frequency: 1318, start: 1.15, duration: 0.48 },
        { frequency: 1046, start: 1.75, duration: 0.48 },
      ];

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
          ringAgainIn(500);
          return;
        }

        pattern.forEach(({ frequency, start, duration }) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();

          const playAt = context.currentTime + start;

          oscillator.type = "triangle";
          oscillator.frequency.value = frequency;

          gain.gain.setValueAtTime(0.0001, playAt);
          gain.gain.exponentialRampToValueAtTime(0.22, playAt + 0.025);
          gain.gain.setValueAtTime(0.22, playAt + duration - 0.05);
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

        // Repeat the complete ringtone every 2.5 seconds.
        ringAgainIn(2500);
      };

      // Start ringtone immediately.
      playRingBurst();

      // Automatically stop after 60 seconds.
      ringTimeoutRef.current = setTimeout(() => {
        stopRing();
      }, 60000);
    } catch {
      // Silence is an acceptable fallback.
    }
  };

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
