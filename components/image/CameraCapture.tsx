"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FlipHorizontal, Loader2, X } from "lucide-react";

type Props = {
  onCapture: (blob: Blob) => void;
  onClose: () => void;
};

export function CameraCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const startCamera = useCallback(async (facingMode: "user" | "environment") => {
    setLoading(true);
    setError(null);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } }
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setError("Camera permission is required. Please allow camera access in your browser settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    startCamera(facing);
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facing, startCamera]);

  function toggleFacing() {
    setFacing((f) => (f === "user" ? "environment" : "user"));
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          streamRef.current?.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          onCapture(blob);
        }
      },
      "image/jpeg",
      0.92
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/98 p-6">
        <p className="mb-4 text-center text-sm text-danger">{error}</p>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-clan bg-accent px-6 text-sm font-bold text-background transition hover:bg-primary"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="relative flex-1">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
          style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }}
          onLoadedData={() => setLoading(false)}
        />
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-white/60" aria-hidden="true" />
          </div>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Close camera"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleFacing}
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Flip camera"
        >
          <FlipHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex justify-center py-6">
        <button
          type="button"
          onClick={capture}
          disabled={loading}
          className="h-16 w-16 rounded-full border-4 border-white bg-transparent transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-white/60 disabled:opacity-50"
          aria-label="Take photo"
        >
          <span className="block h-12 w-12 rounded-full bg-white" />
        </button>
      </div>
    </div>
  );
}
