import type { CommentaryRow } from "../hooks/useRealtimeMatch";

export function CommentaryFeed({ items }: { items: CommentaryRow[] }) {
  const pinned = items.filter((c) => c.is_pinned);
  const rest = items.filter((c) => !c.is_pinned);

  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-[var(--color-muted)]">No commentary yet.</p>;
  }

  return (
    <div className="space-y-2.5">
      {pinned.map((c) => <CommentaryLine key={c.id} item={c} />)}
      {rest.map((c) => <CommentaryLine key={c.id} item={c} />)}
    </div>
  );
}

function renderMarkdown(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function CommentaryLine({ item }: { item: CommentaryRow }) {
  return (
    <div className={`rounded-lg border p-3 ${item.is_highlight ? "border-[var(--color-warning)] bg-[color:color-mix(in_srgb,var(--color-warning)_5%,transparent)]" : "border-[var(--color-border)] bg-[var(--color-surface)]"}`}>
      <div className="flex items-center gap-2 text-[10px] text-[var(--color-muted)]">
        {item.is_pinned && <span>📌 Pinned</span>}
        {item.is_highlight && <span>✨ Highlight</span>}
        {item.minute !== null && <span className="font-mono">{item.minute}'</span>}
        <span>{new Date(item.created_at).toLocaleTimeString()}</span>
      </div>
      <p className="mt-1 text-sm text-[var(--color-text)]" >{renderMarkdown(item.message)}</p>
    </div>
  );
}
