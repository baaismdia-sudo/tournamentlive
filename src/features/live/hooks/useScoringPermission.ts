import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../contexts/AuthContext";

// The database owns authorization, including staff assignment and rental expiry.
// Recheck while the control room is open; never treat a failed check as permission.
export function useScoringPermission(tournamentId?: string) {
  const { profile, roleName } = useAuth();
  const key = tournamentId && profile?.id ? tournamentId + ":" + profile.id + ":" + roleName : "";
  const [result, setResult] = useState<{ key: string; allowed: boolean; error: string | null } | null>(null);
  useEffect(() => {
    if (!key || !tournamentId) return;
    let active = true;
    let sequence = 0;
    async function check() {
      const version = ++sequence;
      try {
        const { data, error } = await supabase.rpc("is_tournament_scorekeeper", { p_tournament_id: tournamentId });
        if (active && version === sequence) setResult({ key, allowed: !error && data === true, error: error?.message ?? null });
      } catch {
        if (active && version === sequence) setResult({ key, allowed: false, error: "Unable to verify scoring access." });
      }
    }
    void check();
    const timer = window.setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [key, tournamentId]);
  return { allowed: !!key && result?.key === key && result.allowed, pending: !!key && result?.key !== key, error: result?.key === key ? result.error : null };
}
