"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { clsx } from "clsx";
import { ArrowDown, Download, Images, Loader2, Mic, Plus, Send, Trash2 } from "lucide-react";
import { sendMessageAction, softDeleteMessageAction } from "@/app/actions";
import { apiFetch, uploadWithProgress } from "@/lib/api/client";
import { subscribe as wsSubscribe } from "@/lib/realtime/socket";
import type { ActionState, Clan, Invite, Membership, Message } from "@/lib/types";
import { AttachmentMenu } from "@/components/image/AttachmentMenu";
import { CameraCapture } from "@/components/image/CameraCapture";
import { GalleryLightbox } from "@/components/image/GalleryLightbox";
import { ImagePreview } from "@/components/image/ImagePreview";
import { MediaGallery } from "@/components/gallery/MediaGallery";
import { MemberManagementDashboard } from "@/components/members/MemberManagementDashboard";
import { VoiceNotePlayer } from "@/components/voice/VoiceNotePlayer";
import { VoiceRecorderOverlay } from "@/components/voice/VoiceRecorderOverlay";
import { SignOutButton } from "@/components/SignOutButton";

type ClanClientProps = {
  userId: string;
  clan: Clan;
  membership: Membership;
  members: Membership[];
  invites: Invite[];
  initialMessages: Message[];
};

export function ClanClient({
  userId,
  clan,
  membership,
  members,
  invites,
  initialMessages
}: ClanClientProps) {
  const [view, setView] = useState<"chat" | "gallery">("chat");
  const initialImages = useMemo(
    () =>
      initialMessages.filter(
        (m) => m.media_type === "image" && m.media_url && !m.deleted_at
      ),
    [initialMessages]
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-4 sm:px-6">
      <header className="sticky top-0 z-20 -mx-4 border-b border-border bg-background/92 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">CLAN</p>
            <h1 className="truncate font-headline text-4xl font-bold uppercase leading-none text-primary">{clan.name}</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView(view === "chat" ? "gallery" : "chat")}
              className={clsx(
                "inline-flex h-9 items-center gap-1.5 rounded-clan px-3 text-xs font-bold uppercase tracking-[0.12em] transition focus:outline-none focus:ring-2 focus:ring-ring/40",
                view === "gallery"
                  ? "bg-accent text-background"
                  : "border border-border bg-card text-primary hover:border-accent"
              )}
            >
              {view === "gallery" ? (
                <>
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Chat
                </>
              ) : (
                <>
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Gallery
                </>
              )}
            </button>
            <SignOutButton />
          </div>
        </div>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-foreground/62">{clan.context}</p>
      </header>

      <section className="grid gap-4 py-4">
        <MemberManagementDashboard
          clan={clan}
          currentUserId={userId}
          currentUserRole={membership.role}
          members={members}
          invites={invites}
        />
        {view === "chat" ? (
          <MessageFeed userId={userId} clanId={clan.id} initialMessages={initialMessages} />
        ) : (
          <MediaGallery clanId={clan.id} initialImages={initialImages} />
        )}
      </section>
    </main>
  );
}

function MessageFeed({ userId, clanId, initialMessages }: { userId: string; clanId: string; initialMessages: Message[] }) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [hasNew, setHasNew] = useState(false);
  const prevMessageIdsRef = useRef(new Set(initialMessages.map((m) => m.id)));
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const lastSeenIdRef = useRef<string | null>(initialMessages.length > 0 ? initialMessages[initialMessages.length - 1].id : null);
  const didInitRef = useRef(false);

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 50;
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "instant" });
    setHasNew(false);
  }, []);

  const mergeMessages = useCallback((incoming: Message[]) => {
    if (incoming.length === 0) return;
    setMessages((current) => {
      const byId = new Map(current.map((m) => [m.id, m]));
      for (const m of incoming) {
        const existing = byId.get(m.id);
        byId.set(m.id, existing ? { ...existing, ...m } : m);
      }
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id)
      );
      return merged;
    });
  }, []);

  const mapBackendMessage = useCallback((m: any): Message => ({
    id: m.id,
    clan_id: m.clanId ?? m.clan_id,
    sender_id: m.senderId ?? m.sender_id,
    sender_name: m.senderName ?? m.sender_name ?? null,
    content: m.content ?? null,
    media_url: m.mediaUrl ?? m.media_url ?? null,
    media_type: m.mediaType ?? m.media_type ?? null,
    duration: m.duration ?? null,
    file_size: m.fileSize ?? m.file_size ?? null,
    created_at: m.createdAt ?? m.created_at,
    deleted_at: m.deletedAt ?? m.deleted_at ?? null,
    signed_url: (m.mediaUrl ?? m.media_url ?? null),
  }), []);

  // Subscribe to realtime WS events
  useEffect(() => {
    let cancelled = false;

    async function catchUp() {
      const afterId = lastSeenIdRef.current;
      try {
        const url = afterId
          ? `/api/clans/${clanId}/messages?afterId=${encodeURIComponent(afterId)}&limit=100`
          : `/api/clans/${clanId}/messages?limit=100`;
        const data = await apiFetch<{ messages: any[]; hasMore: boolean }>(url);
        if (cancelled) return;
        const mapped = (data.messages ?? []).map(mapBackendMessage);
        if (mapped.length > 0) mergeMessages(mapped);
      } catch {
        // ignore; next reconnect/ready will retry
      }
    }

    const unsubs = [
      wsSubscribe("message.created", (payload: any) => {
        if (payload?.message?.clanId !== clanId && payload?.message?.clan_id !== clanId) return;
        mergeMessages([mapBackendMessage(payload.message)]);
      }),
      wsSubscribe("message.deleted", (payload: any) => {
        if (payload?.message?.clanId !== clanId && payload?.message?.clan_id !== clanId) return;
        mergeMessages([mapBackendMessage(payload.message)]);
      }),
      wsSubscribe("ready", (payload: any) => {
        if (payload?.clanId !== clanId) return;
        if (didInitRef.current) {
          void catchUp();
        } else {
          didInitRef.current = true;
          // Initial ready: catch up in case messages arrived between SSR and WS connect.
          void catchUp();
        }
      }),
      wsSubscribe("socket.disconnected", () => {
        // will catch up on next ready
      }),
    ];

    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [clanId, mapBackendMessage, mergeMessages]);

  // Track last seen id
  useEffect(() => {
    if (messages.length > 0) {
      lastSeenIdRef.current = messages[messages.length - 1].id;
    }
  }, [messages]);

  // Auto-scroll on new messages when near bottom
  useEffect(() => {
    if (messages.length === 0) return;

    const latestId = messages[messages.length - 1].id;
    const isOwnInsert = !prevMessageIdsRef.current.has(latestId);
    prevMessageIdsRef.current = new Set(messages.map((m) => m.id));

    if (isOwnInsert || isNearBottom()) {
      scrollToBottom(!isOwnInsert);
      setHasNew(false);
    } else {
      setHasNew(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  // Scroll listener to dismiss badge when user manually scrolls down
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    function onScroll() {
      if (isNearBottom()) {
        setHasNew(false);
      }
    }

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [isNearBottom]);

  // Insert an optimistic message into state
  const insertOptimistic = useCallback((message: Message) => {
    setMessages((current) => {
      if (current.some((m) => m.id === message.id)) return current;
      return [...current, message].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
    });
  }, []);

  // Remove a failed optimistic message
  const removeOptimistic = useCallback((optimisticId: string) => {
    setMessages((current) => current.filter((m) => m.id !== optimisticId));
  }, []);

  const handleSend = useCallback(
    async (content: string): Promise<boolean> => {
      const clientId = crypto.randomUUID();
      const optimistic: Message = {
        id: clientId,
        clan_id: clanId,
        sender_id: userId,
        content,
        media_url: null,
        media_type: null,
        duration: null,
        file_size: null,
        created_at: new Date().toISOString(),
        deleted_at: null
      };

      insertOptimistic(optimistic);

      const formData = new FormData();
      formData.append("clanId", clanId);
      formData.append("content", content);
      formData.append("id", clientId);

      const result = await sendMessageAction({ success: false }, formData);

      if (result.success) {
        // The real-time subscription will insert the server-confirmed message,
        // so we just remove the optimistic one.
        removeOptimistic(clientId);
        return true;
      } else {
        removeOptimistic(clientId);
        return false;
      }
    },
    [clanId, userId, insertOptimistic, removeOptimistic]
  );

  // Group messages for display
  const grouped = useMemo(() => {
    return messages.map((message, index) => {
      const prev = index > 0 ? messages[index - 1] : null;
      let compact = false;

      if (prev && prev.sender_id === message.sender_id && !prev.deleted_at && !message.deleted_at) {
        const gap = new Date(message.created_at).getTime() - new Date(prev.created_at).getTime();
        if (gap < 120_000) {
          compact = true;
        }
      }

      return { message, compact };
    });
  }, [messages]);

  return (
    <section className="relative grid min-h-[62vh] grid-rows-[1fr_auto] gap-4">
      <div
        ref={scrollRef}
        className="grid content-end gap-0 overflow-y-auto overscroll-contain"
      >
        {grouped.length === 0 ? (
          <div className="mx-4 mb-4 rounded-clan border border-border bg-card p-6 text-center">
            <h3 className="font-headline text-2xl font-bold uppercase text-primary">Welcome</h3>
            <p className="mt-2 text-sm leading-6 text-foreground/62">
              Welcome to your new Clan! Start the conversation below.
            </p>
          </div>
        ) : (
          grouped.map(({ message, compact }) => (
            <MessageBubble
              key={message.id}
              message={message}
              isOwn={message.sender_id === userId}
              clanId={clanId}
              compact={compact}
              onImageClick={message.media_type === "image" && message.signed_url ? () => setLightboxSrc(message.signed_url!) : undefined}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {hasNew ? (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-20 left-1/2 z-10 -translate-x-1/2 rounded-full border border-accent/40 bg-accent px-4 py-2 text-xs font-bold text-background shadow-lg shadow-black/30 transition hover:bg-primary"
        >
          <ArrowDown className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" />
          New Messages
        </button>
      ) : null}

      <MessageComposer clanId={clanId} onSend={handleSend} />

      {lightboxSrc ? (
        <GalleryLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
      ) : null}
    </section>
  );
}

function MessageBubble({
  message,
  isOwn,
  clanId,
  compact,
  onImageClick
}: {
  message: Message;
  isOwn: boolean;
  clanId: string;
  compact: boolean;
  onImageClick?: () => void;
}) {
  const deleted = Boolean(message.deleted_at);

  return (
    <article className={clsx("flex", isOwn ? "justify-end" : "justify-start", compact ? "mt-1" : "mt-3")}>
      <div
        className={clsx(
          "max-w-[82%] rounded-clan border px-3 py-2",
          isOwn ? "border-accent/50 bg-accent text-background" : "border-border bg-card text-foreground"
        )}
      >
        {!compact ? (
          <p
            className={clsx(
              "mb-1 text-[11px] font-bold uppercase tracking-[0.16em]",
              isOwn ? "text-background/70" : "text-foreground/62"
            )}
          >
            {isOwn ? "You" : (message.sender_name || message.sender_id.slice(0, 8))}
          </p>
        ) : null}
        {deleted ? (
          <p className={clsx("text-sm italic", isOwn ? "text-background/70" : "text-foreground/62")}>
            This message was deleted
          </p>
        ) : (
          <>
            {message.content ? <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p> : null}
            {message.media_url ? <MediaPreview message={message} isOwn={isOwn} onImageClick={message.media_type === "image" ? onImageClick : undefined} /> : null}
          </>
        )}
        <div className="mt-2 flex items-center justify-between gap-2">
          <time
            className={clsx("text-[11px]", isOwn ? "text-background/65" : "text-foreground/62")}
            dateTime={message.created_at}
          >
            {new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(message.created_at))}
          </time>
          {isOwn && !deleted ? <DeleteMessageForm messageId={message.id} clanId={clanId} /> : null}
        </div>
      </div>
    </article>
  );
}

function downloadUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}download=1`;
}

function MediaPreview({ message, isOwn, onImageClick }: { message: Message; isOwn: boolean; onImageClick?: () => void }) {
  if (!message.signed_url) {
    return <p className={clsx("mt-2 text-xs", isOwn ? "text-background/70" : "text-foreground/62")}>Media unavailable</p>;
  }

  if (message.media_type === "image") {
    return (
      <div className="group relative mt-2">
        <button
          type="button"
          onClick={onImageClick}
          className="block w-full cursor-pointer text-left focus:outline-none"
        >
          <img src={message.signed_url} alt="" className="max-h-72 w-full rounded-clan object-cover" />
        </button>
        <a
          href={downloadUrl(message.signed_url)}
          download
          target="_blank"
          rel="noreferrer"
          className="absolute right-2 top-2 hidden rounded-full bg-black/50 p-1.5 text-white opacity-0 transition hover:bg-black/70 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 sm:block"
          aria-label="Download image"
          title="Download"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    );
  }

  if (message.media_type === "video") {
    return <video src={message.signed_url} controls className="mt-2 max-h-72 w-full rounded-clan" />;
  }

  if (message.media_type === "voice_note" || message.media_type === "audio") {
    const player = message.duration ? (
      <VoiceNotePlayer src={message.signed_url} duration={message.duration} />
    ) : (
      <audio src={message.signed_url} controls className="mt-2 w-full" />
    );

    if (message.media_type === "voice_note") {
      return (
        <div className="group relative mt-2">
          {player}
          <a
            href={downloadUrl(message.signed_url)}
            download
            target="_blank"
            rel="noreferrer"
            className="absolute right-2 top-2 hidden rounded-full bg-black/50 p-1.5 text-white opacity-0 transition hover:bg-black/70 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 sm:block"
            aria-label="Download voice note"
            title="Download"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      );
    }
    return player;
  }

  return null;
}

function DeleteMessageForm({ messageId, clanId }: { messageId: string; clanId: string }) {
  return (
    <form
      action={async (formData) => {
        await softDeleteMessageAction(formData);
      }}
      onSubmit={(event) => {
        if (!window.confirm("Delete this message?")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="messageId" value={messageId} />
      <input type="hidden" name="clanId" value={clanId} />
      <DeleteButton />
    </form>
  );
}

function DeleteButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={clsx(
        "inline-flex h-8 w-8 items-center justify-center rounded-clan transition focus:outline-none focus:ring-2",
        "text-background/75 hover:bg-background/10 focus:ring-background/40"
      )}
      aria-label="Delete message"
      title="Delete message"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

function MessageComposer({ clanId, onSend }: { clanId: string; onSend: (content: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [pendingImageBlob, setPendingImageBlob] = useState<Blob | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(id);
    }
  }, [toast]);

  async function handleSubmit() {
    const content = text.trim();
    if (!content || sending || content.length > 2000) return;

    setSending(true);
    const ok = await onSend(content);
    setSending(false);

    if (ok) {
      setText("");
    } else {
      setToast("Failed to send. Tap Retry to try again.");
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  }

  async function handleVoiceSend(
    blob: Blob,
    duration: number,
    onProgress?: (percent: number) => void
  ): Promise<boolean> {
    const formData = new FormData();
    formData.append("id", crypto.randomUUID());
    formData.append("duration", String(duration));
    formData.append("file", blob, "voice.webm");

    try {
      const res = await uploadWithProgress(`/api/clans/${clanId}/voice-notes`, formData, onProgress);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setToast(err?.error?.message ?? "Failed to upload voice note. Tap Retry to try again.");
        return false;
      }
      return true;
    } catch {
      setToast("Failed to upload voice note. Tap Retry to try again.");
      return false;
    }
  }

  async function handleImageSend(blob: Blob, onProgress?: (percent: number) => void): Promise<boolean> {
    if (blob.size > 5 * 1024 * 1024) {
      setToast("Image exceeds the 5MB limit. Please select a smaller file.");
      return false;
    }

    const formData = new FormData();
    formData.append("id", crypto.randomUUID());
    formData.append("file", blob, "image.jpg");

    try {
      const res = await uploadWithProgress(`/api/clans/${clanId}/images`, formData, onProgress);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setToast(err?.error?.message ?? "Failed to upload image. Tap Retry to try again.");
        return false;
      }
      return true;
    } catch {
      setToast("Failed to upload image. Tap Retry to try again.");
      return false;
    }
  }

  function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setToast("Image exceeds the 5MB limit. Please select a smaller file.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setPendingImageBlob(file);
    if (fileRef.current) fileRef.current.value = "";
    return;
  }

  if (showCamera) {
    return (
      <CameraCapture
        onCapture={(blob) => {
          setShowCamera(false);
          setPendingImageBlob(blob);
        }}
        onClose={() => setShowCamera(false)}
      />
    );
  }

  if (pendingImageBlob) {
    return (
      <ImagePreview
        blob={pendingImageBlob}
        onSend={handleImageSend}
        onClose={() => setPendingImageBlob(null)}
      />
    );
  }

  if (showRecorder) {
    return (
      <VoiceRecorderOverlay
        clanId={clanId}
        onCancel={() => setShowRecorder(false)}
        onSend={handleVoiceSend}
      />
    );
  }

  return (
    <div className="relative sticky bottom-0 grid gap-2 rounded-clan border border-border bg-card p-3 shadow-2xl shadow-black/30">
      {showMenu ? (
        <AttachmentMenu
          onTakePhoto={() => setShowCamera(true)}
          onUpload={() => fileRef.current?.click()}
          onClose={() => setShowMenu(false)}
        />
      ) : null}

      <textarea
        ref={textRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={2}
        maxLength={2000}
        disabled={sending}
        className="resize-none rounded-clan border border-border bg-input px-3 py-3 text-base text-foreground outline-none focus:border-accent disabled:opacity-50"
        placeholder="Message"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowMenu((v) => !v)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-clan border border-border bg-background text-primary transition hover:border-accent focus:outline-none focus:ring-2 focus:ring-ring/40"
          aria-label="Attach"
          title="Attach"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={handleFileSelect}
        />

        <button
          type="button"
          onClick={() => setShowRecorder(true)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-clan border border-border bg-background text-primary transition hover:border-accent hover:text-accent focus:outline-none focus:ring-2 focus:ring-ring/40"
          aria-label="Record voice note"
          title="Record voice note"
        >
          <Mic className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={!text.trim() || sending}
          onClick={handleSubmit}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-clan bg-accent px-4 py-2 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-accent/60 disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
          Send
        </button>
      </div>
      {text.length > 1900 ? (
        <p className="text-right text-xs text-foreground/58">{text.length}/2000</p>
      ) : null}
      {toast ? <p className="text-sm text-danger">{toast}</p> : null}
    </div>
  );
}
