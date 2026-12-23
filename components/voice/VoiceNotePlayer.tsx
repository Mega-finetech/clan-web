"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { Loader2, Pause, Play, TriangleAlert } from "lucide-react";

const speeds = [1, 1.5, 2] as const;

let currentAudio: HTMLAudioElement | null = null;
let currentOnEnded: (() => void) | null = null;

export function VoiceNotePlayer({
  src,
  duration: totalDuration
}: {
  src: string;
  duration: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  const speed = speeds[speedIndex % speeds.length];

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;

    audio.onloadstart = () => setLoading(true);
    audio.oncanplaythrough = () => setLoading(false);
    audio.onerror = () => {
      setError(true);
      setLoading(false);
    };

    audio.ontimeupdate = () => setCurrentTime(audio.currentTime);

    audio.onended = () => {
      setPlaying(false);
      setCurrentTime(0);
      currentAudio = null;
      currentOnEnded = null;
    };

    return () => {
      audio.pause();
      audio.src = "";
      if (currentAudio === audio) {
        currentAudio = null;
        currentOnEnded = null;
      }
    };
  }, [src]);

  function toggle() {
    const audio = audioRef.current;
    if (!audio || error) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      if (currentAudio === audio) {
        currentAudio = null;
        currentOnEnded = null;
      }
    } else {
      if (currentAudio && currentAudio !== audio) {
        currentAudio.pause();
        if (currentOnEnded) currentOnEnded();
        currentAudio = null;
        currentOnEnded = null;
      }

      currentAudio = audio;
      currentOnEnded = () => {
        setPlaying(false);
        setCurrentTime(0);
      };
      audio.playbackRate = speed;
      audio.play();
      setPlaying(true);
    }
  }

  useEffect(() => {
    if (audioRef.current && playing) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, playing]);

  function seek(event: React.MouseEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || !progressRef.current) return;

    const rect = progressRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * totalDuration;
    setCurrentTime(audio.currentTime);
  }

  function cycleSpeed() {
    setSpeedIndex((i) => (i + 1) % speeds.length);
  }

  if (error) {
    return (
      <div className="mt-2 flex items-center gap-2 rounded-clan border border-border bg-background px-3 py-2 text-xs text-foreground/62">
        <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Audio unavailable
      </div>
    );
  }

  const progress = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0;
  const remaining = Math.max(0, totalDuration - currentTime);

  return (
    <div className="mt-2 grid gap-1.5 rounded-clan border border-border bg-background px-3 py-2">
      <div
        ref={progressRef}
        onClick={seek}
        className="relative h-1.5 w-full cursor-pointer overflow-hidden rounded-full bg-primary/15"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={loading}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-card focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-50"
          aria-label={playing ? "Pause" : "Play"}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : playing ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <span className="text-[11px] tabular-nums text-foreground/62">
          {formatTime(remaining)}
        </span>

        <button
          type="button"
          onClick={cycleSpeed}
          className="inline-flex h-6 items-center justify-center rounded-clan border border-border px-2 text-[11px] font-bold tabular-nums text-foreground/62 transition hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-ring/40"
          aria-label={`Speed: ${speed}x`}
        >
          {speed}x
        </button>
      </div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
