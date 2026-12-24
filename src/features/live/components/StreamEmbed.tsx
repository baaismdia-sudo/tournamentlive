export function getStreamEmbedUrl(streamUrl: string, provider: string): string | null {
  try {
    const url = new URL(streamUrl);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (provider === "youtube") {
      const host = url.hostname.toLowerCase();
      if (!["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(host)) return null;
      const id = host === "youtu.be" ? url.pathname.split("/")[1] : url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]+)$/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (provider === "vimeo") {
      if (!["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)) return null;
      const id = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
    if (provider === "custom" && url.origin !== window.location.origin) return url.href;
    return null;
  } catch { return null; }
}

export function StreamEmbed({ streamUrl, provider }: { streamUrl: string; provider: string }) {
  const embedSrc = getStreamEmbedUrl(streamUrl, provider);
  if (!embedSrc) return <p className="text-sm text-[var(--color-muted)]">This stream is unavailable.</p>;
  return (
    <div className="aspect-video overflow-hidden rounded-card border border-[var(--color-border)]">
      <iframe src={embedSrc} title="Live stream" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        sandbox={provider === "custom" ? "allow-scripts allow-presentation" : "allow-scripts allow-same-origin allow-presentation"}
        referrerPolicy="strict-origin-when-cross-origin" allowFullScreen loading="lazy" className="h-full w-full" />
    </div>
  );
}
