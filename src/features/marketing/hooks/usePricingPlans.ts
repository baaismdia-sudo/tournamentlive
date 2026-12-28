import {livePlatformPolling} from "../../../lib/observability/livePlatformPolling";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import type { PricingPlan } from "../components/PricingCard";

const DURATION_LABEL: Record<string, string> = {
  "1_day": "day",
  "3_day": "3 days",
  "1_week": "week",
  "2_week": "2 weeks",
  "1_month": "month",
  "3_month": "3 months",
  "6_month": "6 months",
  "1_year": "year",
  unlimited: "tournament",
};

/**
 * Pricing loads live from `rental_plans` (public RLS read for is_active=true,
 * set up in Prompt 2) rather than the static content file, since pricing is
 * explicitly required to be database-driven, not hardcoded in the landing page.
 */
export function usePricingPlans() {
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load=()=>supabase
      .from("rental_plans")
      .select("id, name, slug, duration, custom_duration_days, price_cents, currency, features, max_tournaments, tier, addon_prices, addon_max_hours")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .then(({ data, error: fetchError }) => {
        if (!mounted) return;
        if (fetchError) {
          setError(fetchError.message);
          setIsLoading(false);
          return;
        }
        const mapped: PricingPlan[] = (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          priceCents: row.price_cents,
          currency: row.currency,
          duration: row.duration === "custom" ? (row.custom_duration_days ? `${row.custom_duration_days} day${row.custom_duration_days===1?"":"s"}` : "custom period") : DURATION_LABEL[row.duration] ?? row.duration,
          features: [`${row.max_tournaments??1} tournament${(row.max_tournaments??1)>1?"s":""} per rental`,...(Array.isArray(row.features) ? row.features.filter((f): f is string => typeof f === "string") : [])],
          isPopular: row.slug === "scorio-essential-1_week",
          addons:row.addon_prices as Record<string,number>,addonMaxHours:row.addon_max_hours,
          discountBadge: row.duration === "unlimited" ? "Best value" : undefined,
        }));
        setPlans(mapped);setError(null);
        setIsLoading(false);
      });
    const stop=livePlatformPolling("rental_plans",load,15000);
    return () => {
      mounted = false;stop();
    };
  }, []);

  return { plans, isLoading, error };
}
