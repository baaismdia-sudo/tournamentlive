import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Radio, Eye, Gamepad2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { TournamentSelector } from "../../features/organizer/components/TournamentSelector";
import { useOrganizerTournaments } from "../../features/organizer/hooks/useOrganizerTournaments";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import { EmptyState } from "../../features/admin/components/EmptyState";
import { useScoringPermission } from "../../features/live/hooks/useScoringPermission";

interface MatchRow {
  id: string;
  status: string;
  home_score: number;
  away_score: number;
  home: { name: string } | null;
  away: { name: string } | null;
}

export default function LiveScoresOverviewPage() {
  const { tournaments, selectedId: defaultId, setSelectedId, isLoading: tournamentsLoading } = useOrganizerTournaments();
  const [params, setParams] = useSearchParams();
  const requestedId = params.get("tournament");
  const inPlayOnly=params.get("matchStatus")==="live";
  const selectedId = tournaments.some(t => t.id === requestedId) ? requestedId! : defaultId;
  const permission = useScoringPermission(selectedId);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setMatches([]);
    setError(null);
    if (!selectedId) { setIsLoading(false); return; }
    setIsLoading(true);
    let active = true;
    let sequence = 0;
    async function load() {
      const version = ++sequence;
      const { data, error } = await supabase.from("matches")
        .select("id, status, home_score, away_score, home:teams!matches_home_team_id_fkey(name), away:teams!matches_away_team_id_fkey(name)")
        .eq("tournament_id", selectedId)
        .in("status", [...(inPlayOnly?[]:["scheduled"]), "warm_up", "live", "half_time", "break", "extra_time", "penalty_shootout"])
        .order("scheduled_at", { ascending: true });
      if (!active || version !== sequence) return;
      setError(error?.message ?? null);
      setMatches((data ?? []) as unknown as MatchRow[]);
      setIsLoading(false);
    }
    void load();
    const channel = supabase.channel("organizer-scores:" + selectedId)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches", filter: "tournament_id=eq." + selectedId }, () => void load())
      .subscribe(status => { if (status === "SUBSCRIBED") void load(); });
    const timer = window.setInterval(load, 30000);
    return () => { active = false; window.clearInterval(timer); void supabase.removeChannel(channel); };
  }, [selectedId,inPlayOnly]);

  if (tournamentsLoading) return null;
  if (tournaments.length === 0) return <EmptyState icon={Radio} title="Create a tournament first" />;

  return (
    <div className="space-y-5 p-6">
      <title>Live Scores · Scorio</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-[var(--color-heading)]">Live Scores</h1>
          <p className="text-sm text-[var(--color-muted)]">Start matches, update scores, manage events and finish matches from your organizer account.</p>
        </div>
        <TournamentSelector tournaments={tournaments} selectedId={selectedId} onChange={(id) => { setSelectedId(id); setParams(p=>{const next=new URLSearchParams(p);next.set("tournament",id);return next;}); }} />
      </div>

      {inPlayOnly&&<button className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold" onClick={()=>setParams(p=>{const next=new URLSearchParams(p);next.delete("matchStatus");return next;})}>In play only · Show upcoming too</button>}
      {!permission.pending && !permission.allowed && <p className="rounded-lg border border-[var(--color-border)] p-3 text-sm text-[var(--color-muted)]">{permission.error ?? "Scoring access is unavailable. Check your tournament rental or staff permissions."}</p>}
      {error ? <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p> : isLoading ? (
        <PageLoader label="Loading matches..." />
      ) : matches.length === 0 ? (
        <EmptyState icon={Radio} title="No live or upcoming matches" />
      ) : (
        <div className="space-y-3">
          {matches.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
              <div>
                <p className="font-medium text-[var(--color-heading)]">{m.home?.name ?? "TBD"} vs {m.away?.name ?? "TBD"}</p>
                <p className="text-xs capitalize text-[var(--color-muted)]">{m.status.replace("_", " ")} {m.status !== "scheduled" && `· ${m.home_score} - ${m.away_score}`}</p>
              </div>
              <div className="flex gap-2">
                <Link to={`/live/${m.id}`} className="flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-secondary)]">
                  <Eye size={13} /> View live page
                </Link>
                {permission.allowed && <Link to={`/dashboard/live-scores/${m.id}`} className="flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]">
                  <Gamepad2 size={13} /> Control match
                </Link>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
