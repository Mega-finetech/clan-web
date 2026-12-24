"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { Delete, Loader2, Pause, Play, Send, X } from "lucide-react";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";

type Props = {
  clanId: string;
  onCancel: () => void;
  onSend: (blob: Blob, duration: number, onProgress?: (percent: number) => void) => Promise<boolean>;
};

type Stage = "idle" | "recording" | "preview";

export function VoiceRecorderOverlay({ clanId, onCancel, onSend }: Props) {
  const recorder = useAudioRecorder();
  const [stage, setStage] = useState<Stage>("idle");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preview playback
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const progressRef = useRef<HTMLDivElement>(null);

  // Start recording immediately
  useEffect(() => {
    recorder.startRecording();
    setStage("recording");

    return () => {
      recorder.cancelRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle mic permission denial
  useEffect(() => {
    if (recorder.error) {
      setError(recorder.error);
    }
  }, [recorder.error]);

  // Auto-stop at 5 min
  useEffect(() => {
    if (recorder.duration >= 300 && stage === "recording") {
      recorder.stopRecording();
    }
  }, [recorder.duration, stage, recorder]);

  // When recording stops, transition to preview
  useEffect(() => {
    if (!recorder.isRecording && recorder.audioBlob && stage === "recording") {
      setStage("preview");
      const url = URL.createObjectURL(recorder.audioBlob);
      const audio = new Audio(url);
      previewRef.current = audio;

      audio.onloadedmetadata = () => setPreviewDuration(audio.duration);
      audio.ontimeupdate = () => setPreviewTime(audio.currentTime);
      audio.onended = () => {
        setPreviewPlaying(false);
        setPreviewTime(0);
      };

      return () => {
        audio.pause();
        URL.revokeObjectURL(url);
      };
    }
  }, [recorder.isRecording, recorder.audioBlob, stage]);

  const togglePreview = useCallback(() => {
    const audio = previewRef.current;
    if (!audio) return;

    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
    } else {
      audio.play();
      setPreviewPlaying(true);
    }
  }, [previewPlaying]);

  const seekPreview = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const audio = previewRef.current;
      if (!audio || !progressRef.current) return;

      const rect = progressRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * (previewDuration || 1);
      setPreviewTime(audio.currentTime);
    },
    [previewDuration]
  );

  const handleCancel = useCallback(() => {
    recorder.cancelRecording();
    if (previewRef.current) {
      previewRef.current.pause();
      previewRef.current = null;
    }
    onCancel();
  }, [recorder, onCancel]);

  const handleSend = useCallback(async () => {
    if (!recorder.audioBlob || sending) return;

    setSending(true);
    setError(null);

    const duration = Math.min(300, Math.max(0, Math.round(recorder.duration || previewDuration || 0)));
    const ok = await onSend(recorder.audioBlob, duration);

    if (ok) {
      recorder.clearRecording();
      if (previewRef.current) {
        previewRef.current.pause();
        previewRef.current = null;
      }
      onCancel();
    } else {
      setError("Failed to upload voice note. Tap Retry to try again.");
      setSending(false);
    }
  }, [recorder, sending, onSend, onCancel, previewDuration]);

  const nearLimit = recorder.duration >= 270 && stage === "recording";

  if (error && stage === "idle") {
    return (
      <div className="sticky bottom-0 rounded-clan border border-border bg-card p-4">
        <p className="text-sm text-danger">{error}</p>
      </div>
    );
  }

  if (stage === "recording") {
    return (
      <div className="sticky bottom-0 rounded-clan border border-border bg-card p-4 shadow-2xl shadow-black/30">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex h-9 items-center gap-1.5 rounded-clan border border-border px-3 text-sm text-foreground/62 transition hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring/40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <span className="relative h-3 w-3">
              <span className="absolute inset-0 animate-ping rounded-full bg-danger/60" />
              <span className="absolute inset-0 rounded-full bg-danger" />
            </span>
            <span
              className={clsx(
                "font-headline text-2xl font-bold tabular-nums",
                nearLimit && "text-danger animate-pulse",
                !nearLimit && "text-primary"
              )}
            >
              {formatTime(recorder.duration)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => recorder.stopRecording()}
            className="inline-flex h-9 items-center gap-1.5 rounded-clan bg-accent px-3 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60"
          >
            Stop & Preview
          </button>
        </div>
      </div>
    );
  }

  if (stage === "preview") {
    const progress = previewDuration > 0 ? (previewTime / previewDuration) * 100 : 0;
    const remaining = Math.max(0, previewDuration - previewTime);

    return (
      <div className="sticky bottom-0 rounded-clan border border-border bg-card p-4 shadow-2xl shadow-black/30">
        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-foreground/62">Preview</span>
            <span className="text-[11px] tabular-nums text-foreground/62">{formatTime(remaining)}</span>
          </div>

          <div
            ref={progressRef}
            onClick={seekPreview}
            className="relative h-2 w-full cursor-pointer overflow-hidden rounded-full bg-primary/15"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex h-9 items-center gap-1.5 rounded-clan border border-border px-3 text-sm text-foreground/62 transition hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring/40"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Delete
            </button>

            <button
              type="button"
              onClick={togglePreview}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground transition hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-ring/40"
              aria-label={previewPlaying ? "Pause" : "Play"}
            >
              {previewPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="inline-flex h-9 items-center gap-1.5 rounded-clan bg-accent px-4 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60 disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              Send
            </button>
          </div>

          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
      </div>
    );
  }

  return null;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
