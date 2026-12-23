"use client";

import { useRef, useEffect } from "react";
import { Camera, Image } from "lucide-react";

type Props = {
  onTakePhoto: () => void;
  onUpload: () => void;
  onClose: () => void;
};

export function AttachmentMenu({ onTakePhoto, onUpload, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const hasCamera = typeof navigator !== "undefined" && "mediaDevices" in navigator && "getUserMedia" in navigator.mediaDevices;

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="absolute bottom-full left-0 mb-2 grid gap-1 rounded-clan border border-border bg-card p-2 shadow-2xl shadow-black/40"
    >
      {hasCamera ? (
        <button
          type="button"
          onClick={() => {
            onTakePhoto();
            onClose();
          }}
          className="flex items-center gap-3 rounded-clan px-3 py-2 text-sm text-foreground transition hover:bg-background focus:outline-none focus:ring-2 focus:ring-ring/40"
        >
          <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
          Take Photo
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => {
          onUpload();
          onClose();
        }}
        className="flex items-center gap-3 rounded-clan px-3 py-2 text-sm text-foreground transition hover:bg-background focus:outline-none focus:ring-2 focus:ring-ring/40"
      >
        <Image className="h-4 w-4 text-accent" aria-hidden="true" />
        Upload Image
      </button>
    </div>
  );
}
