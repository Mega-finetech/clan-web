export function getApiEnv() {
  const explicitOrigin =
    process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_ORIGIN;
  // In the browser, default to same-origin (/api rewrites to the backend), so
  // HTTPS clients on phones never hit localhost or mixed-content URLs.
  const apiOrigin =
    explicitOrigin ??
    (typeof window === "undefined"
      ? process.env.API_ORIGIN ?? "http://localhost:4000"
      : "");
  const wsUrl =
    process.env.NEXT_PUBLIC_WS_URL ??
    (typeof window === "undefined"
      ? "ws://localhost:4000/ws"
      : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`);

  return { apiOrigin, apiBaseUrl: apiOrigin, wsUrl };
}

// Legacy export kept so untouched Supabase files still compile during migration.
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  return { url, anonKey };
}
