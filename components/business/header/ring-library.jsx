"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const RINGS = [
  { name: "Indocia custom ring", file: "indocia-custom-ring.wav" },
];

/*
 * The order rings people can set as the phone's notification sound: listen to
 * each one here, and download the one they pick.
 */
export default function RingLibrary() {
  const [playing, setPlaying] = useState(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState({ time: 0, length: 0 });
  const audioRef = useRef(null);

  const stop = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(null);
    setPaused(false);
    setProgress({ time: 0, length: 0 });
  };

  const seek = (time) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = time;
    setProgress((previous) => ({ ...previous, time }));
  };

  // Stop the sound when the panel closes.
  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = (file) => {
    if (playing === file && audioRef.current) {
      if (audioRef.current.paused) {
        setPaused(false);
        audioRef.current.play().catch(() => stop());
      } else {
        audioRef.current.pause();
        setPaused(true);
      }
      return;
    }

    audioRef.current?.pause();
    const audio = new Audio(`/ringtones/${file}`);
    const update = () =>
      setProgress({
        time: audio.currentTime,
        length: Number.isFinite(audio.duration) ? audio.duration : 0,
      });
    audio.ontimeupdate = update;
    audio.onloadedmetadata = update;
    audio.onended = () => {
      if (audioRef.current === audio) stop();
    };
    audioRef.current = audio;
    setPlaying(file);
    setPaused(false);
    audio.play().catch(() => stop());
  };

  return (
    <ul className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200">
      {RINGS.map(({ name, file }) => {
        const active = playing === file;
        const showPause = active && !paused;

        return (
          <li key={file} className="px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggle(file)}
                aria-label={`${showPause ? "Pause" : "Play"} ${name}`}
                title={showPause ? "Pause" : "Play"}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                {showPause ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-neutral-800">
                {name}
              </span>
              <a
                href={`/ringtones/${file}`}
                download
                aria-label={`Download ${name}`}
                title="Download"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </div>

            {active && (
              <div className="mt-2 flex items-center gap-2">
                <span className="w-9 text-[10px] tabular-nums text-neutral-500">
                  {clock(progress.time)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={progress.length || 1}
                  step={0.1}
                  value={Math.min(progress.time, progress.length || 1)}
                  onChange={(event) => seek(Number(event.target.value))}
                  aria-label={`Playback position of ${name}`}
                  className="h-1.5 min-w-0 flex-1 cursor-pointer accent-primary"
                />
                <span className="w-9 text-right text-[10px] tabular-nums text-neutral-500">
                  {clock(progress.length)}
                </span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
