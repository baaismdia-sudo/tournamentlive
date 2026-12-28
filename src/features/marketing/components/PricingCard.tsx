import { motion } from "framer-motion";
import { Button } from "./Button";

export interface PricingPlan {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
  duration: string;
  features: string[];
  addons?:Record<string,number>; addonMaxHours?:number;
  isPopular?: boolean;
  discountBadge?: string;
}

function formatPrice(cents: number, currency: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100); } catch { return `${currency} ${(cents/100).toFixed(2)}`; }
}

export function PricingCard({ plan, index = 0 }: { plan: PricingPlan; index?: number }) {
  const featureLabel=(value:string)=>/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(value) ? value.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()) : value;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.06, 0.4) }}
      className={`relative flex flex-col rounded-2xl border p-6 ${
        plan.isPopular
          ? "border-[var(--color-brand)] bg-[color:color-mix(in_srgb,var(--color-brand)_5%,transparent)] shadow-lg shadow-[color:color-mix(in_srgb,var(--color-brand)_10%,transparent)]"
          : "border-[var(--color-border)] bg-[var(--color-surface)]"
      }`}
    >
      {plan.isPopular && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--color-brand)] px-3 py-1 text-xs font-semibold text-[var(--color-on-primary)]">
          Most popular
        </span>
      )}
      {plan.discountBadge && (
        <span className="absolute -top-3 right-4 rounded-full bg-[var(--color-success)] px-2.5 py-1 text-xs font-semibold text-[var(--color-on-success)]">
          {plan.discountBadge}
        </span>
      )}
      <h3 className="font-semibold text-[var(--color-text)]">{plan.name}</h3>
      <p className="mt-3 text-3xl font-semibold text-[var(--color-text)]">
        {formatPrice(plan.priceCents, plan.currency)}
      </p>
      <p className="text-sm text-[var(--color-text-muted)]">per {plan.duration}</p>
      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {[...new Set(plan.features)].map((f) => (
          <li key={f} className="flex items-start gap-2 text-[var(--color-text-muted)]">
            <span className="mt-0.5 text-[var(--color-success)]">✓</span>
            {featureLabel(f)}
          </li>
        ))}
      </ul>
      {!!plan.addonMaxHours&&!!Object.keys(plan.addons??{}).length&&<div className="mt-4 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]"><p className="font-semibold">Extend an already rented tournament</p><p>{Object.entries(plan.addons??{}).map(([h,v])=>h+"h "+formatPrice(v,plan.currency)).join(" · ")}</p><p>Up to {plan.addonMaxHours} hours per tournament</p></div>}
      <Button to="/register" variant={plan.isPopular ? "primary" : "ghost"} className="mt-6 w-full">
        Get started
      </Button>
    </motion.div>
  );
}
