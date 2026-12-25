import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown } from "lucide-react";

export function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  tone = "primary",
  to,
}: {
  to?: string;
  label: string;
  value: string;
  icon: LucideIcon;
  trend?: { direction: "up" | "down"; value: string };
  tone?: "primary" | "secondary" | "accent" | "success" | "warning" | "danger";
}) {
  const tones: Record<string, string> = {
    primary: "bg-[color:color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary-ink)]",
    secondary: "bg-[color:color-mix(in_srgb,var(--color-secondary)_10%,transparent)] text-[var(--color-secondary)]",
    accent: "bg-[color:color-mix(in_srgb,var(--color-accent)_10%,transparent)] text-[var(--color-accent)]",
    success: "bg-[color:color-mix(in_srgb,var(--color-success)_10%,transparent)] text-[var(--color-success)]",
    warning: "bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)] text-[var(--color-warning)]",
    danger: "bg-[color:color-mix(in_srgb,var(--color-danger)_10%,transparent)] text-[var(--color-danger)]",
  };

  const content = (
    <div className="rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-sm)] transition-shadow hover:shadow-[var(--shadow-md)]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--color-muted)]">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold text-[var(--color-heading)]">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon size={18} />
        </div>
      </div>
      {to && <span className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--color-muted)]">View details <ArrowUpRight size={12}/></span>}
      {trend && (
        <p className={`mt-3 flex items-center gap-1 text-xs font-medium ${trend.direction === "up" ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"}`}>
          {trend.direction === "up" ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
          {trend.value}
        </p>
      )}
    </div>
  );
  return to ? <Link to={to} className="block rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] hover:opacity-95">{content}</Link> : content;
}
