// Shared invalidation events from the root Supabase subscription. Every consumer
// still rereads its own authorized query; event payloads never contain settings.
export const PLATFORM_UPDATE_EVENT = "scorio-platform-update";
export const notifyPlatformUpdate = (scope: string) => {
  window.dispatchEvent(new CustomEvent(PLATFORM_UPDATE_EVENT, { detail: scope }));
};

export function livePlatformPolling(scope: string, task: () => unknown | PromiseLike<unknown>, intervalMs = 15000) {
  let disposed = false, running = false, pending = false;
  const available = () => document.visibilityState !== "hidden" && navigator.onLine !== false;
  const run = async () => {
    if (disposed || running || !pending || !available()) return;
    running = true;
    pending = false;
    try { await task(); } catch { /* Consumer owns its error state. */ }
    finally {
      running = false;
      if (pending) void run();
    }
  };
  const refresh = () => { if (!disposed) { pending = true; void run(); } };
  const onSignal = (event: Event) => {
    const changed = (event as CustomEvent<string>).detail;
    if (changed === scope || changed === "*") refresh();
  };
  window.addEventListener(PLATFORM_UPDATE_EVENT, onSignal);
  window.addEventListener("scorio-settings-updated", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  const timer = window.setInterval(refresh, intervalMs);
  refresh();
  return () => {
    disposed = true;
    window.clearInterval(timer);
    window.removeEventListener(PLATFORM_UPDATE_EVENT, onSignal);
    window.removeEventListener("scorio-settings-updated", refresh);
    window.removeEventListener("online", refresh);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
