"use client";

import { useCallback, useState } from "react";
import { Loader2, Send, X } from "lucide-react";

type Props = {
  blob: Blob;
  onSend: (blob: Blob) => Promise<boolean>;
  onClose: () => void;
};

export function ImagePreview({ blob, onSend, onClose }: Props) {
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = URL.createObjectURL(blob);

  const handleSend = useCallback(async () => {
    setSending(true);
    setProgress(0);

    const simulatedProgress = setInterval(() => {
      setProgress((p) => Math.min(p + 0.08, 0.85));
    }, 200);

    const ok = await onSend(blob);

    clearInterval(simulatedProgress);

    if (ok) {
      setProgress(1);
      setTimeout(onClose, 300);
    } else {
      setSending(false);
      setProgress(0);
      setError("Failed to upload image. Tap Retry to try again.");
    }
  }, [blob, onSend, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background/98">
      <div className="relative flex flex-1 items-center justify-center p-4">
        <img src={previewUrl} alt="Preview" className="max-h-full max-w-full rounded-clan object-contain" />

        <button
          type="button"
          onClick={onClose}
          disabled={sending}
          className="absolute left-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:opacity-50"
          aria-label="Cancel"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="border-t border-border px-4 py-4">
        {sending ? (
          <div className="grid gap-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-primary/15">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <p className="text-center text-xs text-foreground/62">Uploading...</p>
          </div>
        ) : (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-clan border border-border px-4 py-3 text-sm font-bold text-foreground transition hover:border-accent focus:outline-none focus:ring-2 focus:ring-ring/40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSend}
              className="flex flex-1 items-center justify-center gap-2 rounded-clan bg-accent px-4 py-3 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-ring/60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Send
            </button>
          </div>
        )}

        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    </div>
  );
}
