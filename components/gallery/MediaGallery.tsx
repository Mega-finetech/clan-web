"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Download, ImageOff, RefreshCw, TriangleAlert, X } from "lucide-react";
import { fetchImagesAction } from "@/app/actions";
import { createClient } from "@/lib/supabase/browser";
import type { Message } from "@/lib/types";

type Props = {
  clanId: string;
  initialImages: Message[];
};

export function MediaGallery({ clanId, initialImages }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [images, setImages] = useState<Message[]>(initialImages);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Set initial cursor from last image
  useEffect(() => {
    if (initialImages.length > 0) {
      setCursor(initialImages[initialImages.length - 1].created_at);
    }
  }, [initialImages]);

  // Infinite scroll via IntersectionObserver
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading && hasMore) {
          loadMoreRef.current();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, hasMore, loading]);

  async function loadMore() {
    if (loading || !hasMore) return;
    setLoading(true);
    setError(null);

    const result = await fetchImagesAction(clanId, cursor ?? undefined);

    if (result.success && result.images) {
      setImages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newImages = result.images!.filter((img) => !existingIds.has(img.id));
        return [...prev, ...newImages];
      });
      setHasMore(result.nextCursor != null);
      setCursor(result.nextCursor ?? null);
    } else {
      setError(result.error ?? "Failed to load gallery. Please check your connection.");
    }

    setLoading(false);
  }

  function retry() {
    setError(null);
    loadMore();
  }

  // Real-time subscription
  useEffect(() => {
    let mounted = true;

    async function signImage(message: Message): Promise<Message> {
      if (!message.media_url) return message;
      const { data } = await supabase.storage.from("images").createSignedUrl(message.media_url, 60 * 60);
      return { ...message, signed_url: data?.signedUrl ?? null };
    }

    const channel = supabase
      .channel(`gallery:${clanId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` },
        async (payload) => {
          if (!mounted) return;
          const msg = payload.new as Message;
          if (msg.media_type !== "image" || !msg.media_url || msg.deleted_at) return;

          const signed = await signImage(msg);
          setImages((prev) => {
            if (prev.some((m) => m.id === signed.id)) return prev;
            return [signed, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` },
        async (payload) => {
          if (!mounted) return;
          const msg = payload.new as Message;
          if (msg.media_type !== "image" || !msg.media_url) return;

          if (msg.deleted_at) {
            setImages((prev) => prev.filter((m) => m.id !== msg.id));
          }
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [clanId, supabase]);

  // Keyboard nav for lightbox
  useEffect(() => {
    if (lightboxIndex == null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") {
        setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i));
      } else if (event.key === "ArrowRight") {
        setLightboxIndex((i) => (i != null && i < images.length - 1 ? i + 1 : i));
      } else if (event.key === "Escape") {
        setLightboxIndex(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIndex, images.length]);

  async function handleDownload(src: string) {
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "image.jpg";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // silent
    }
  }

  return (
    <section className="grid gap-4">
      {/* Stats */}
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-foreground/62">
        {images.length} {images.length === 1 ? "photo" : "photos"}
      </p>

      {images.length === 0 && !loading && !error ? (
        <div className="rounded-clan border border-border bg-card p-8 text-center">
          <p className="text-sm leading-6 text-foreground/62">
            No photos shared yet. Images sent in this Clan will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setLightboxIndex(index)}
              className="group relative aspect-square w-full cursor-pointer overflow-hidden rounded-clan bg-card focus:outline-none focus:ring-2 focus:ring-ring/40"
            >
              {image.signed_url ? (
                <img
                  src={image.signed_url}
                  alt=""
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                  onError={(event) => {
                    const target = event.currentTarget;
                    target.style.display = "none";
                    target.nextElementSibling?.classList.remove("hidden");
                  }}
                />
              ) : null}
              <div className="hidden absolute inset-0 flex items-center justify-center">
                <ImageOff className="h-6 w-6 text-foreground/42" aria-hidden="true" />
              </div>

              {/* Hover download */}
              <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (image.signed_url) handleDownload(image.signed_url);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
                  aria-label="Download image"
                  title="Download"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Sentinel for infinite scroll */}
      <div ref={sentinelRef} className="h-4" />

      {/* Loading state */}
      {loading ? (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-clan bg-card" />
          ))}
        </div>
      ) : null}

      {/* Error state */}
      {error ? (
        <div className="rounded-clan border border-border bg-card p-6 text-center">
          <TriangleAlert className="mx-auto mb-3 h-6 w-6 text-danger" aria-hidden="true" />
          <p className="text-sm leading-6 text-foreground/62">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 inline-flex items-center gap-2 rounded-clan bg-accent px-4 py-2 text-sm font-bold text-background transition hover:bg-primary"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {/* Lightbox */}
      {lightboxIndex != null && images[lightboxIndex]?.signed_url ? (
        <GalleryLightboxEnhance
          images={images}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
          onDownload={handleDownload}
        />
      ) : null}
    </section>
  );
}

function GalleryLightboxEnhance({
  images,
  currentIndex,
  onClose,
  onNavigate,
  onDownload
}: {
  images: Message[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
  onDownload: (src: string) => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const image = images[currentIndex];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < images.length - 1;

  return (
    <div
      ref={overlayRef}
      onClick={(event) => {
        if (event.target === overlayRef.current) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
    >
      {image.signed_url ? (
        <img src={image.signed_url} alt="" className="max-h-full max-w-full rounded-clan object-contain" />
      ) : (
        <div className="flex items-center gap-2 text-foreground/62">
          <ImageOff className="h-6 w-6" aria-hidden="true" />
          <span className="text-sm">Image unavailable</span>
        </div>
      )}

      {/* Close button */}
      <button
        type="button"
        onClick={onClose}
        className="absolute left-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
        aria-label="Close"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Download */}
      {image.signed_url ? (
        <button
          type="button"
          onClick={() => onDownload(image.signed_url!)}
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Download image"
          title="Download"
        >
          <Download className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}

      {/* Previous */}
      {hasPrev ? (
        <button
          type="button"
          onClick={() => onNavigate(currentIndex - 1)}
          className="absolute left-4 top-1/2 z-10 -translate-y-1/2 inline-flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Previous image"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
      ) : null}

      {/* Next */}
      {hasNext ? (
        <button
          type="button"
          onClick={() => onNavigate(currentIndex + 1)}
          className="absolute right-4 top-1/2 z-10 -translate-y-1/2 inline-flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Next image"
        >
          <ChevronRight className="h-6 w-6" aria-hidden="true" />
        </button>
      ) : null}

      {/* Counter */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs text-white/80">
        {currentIndex + 1} / {images.length}
      </div>
    </div>
  );
}
