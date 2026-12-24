import { ErrorState } from "../../components/ui/ErrorState";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, WifiOff } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useRealtimeMatch } from "../../features/live/hooks/useRealtimeMatch";
import { useMatchPresence } from "../../features/live/hooks/useMatchPresence";
import { useAuth } from "../../contexts/AuthContext";
import { Scoreboard } from "../../features/live/components/Scoreboard";
import { MatchClockControl } from "../../features/live/components/MatchClockControl";
import { QuickActionButtons } from "../../features/live/components/QuickActionButtons";
import { Timeline } from "../../features/live/components/Timeline";
import { CricketScorerPanel } from "../../features/live/components/CricketScorerPanel";
import { getSportConfig, type QuickAction } from "../../features/live/data/sportEventConfigs";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import {
  startMatch, pauseClock, resumeClock, endMatch, logMatchEvent, undoEvent, setMatchStatus,
} from "../../services/supabase/matchControl";
import { getErrorMessage } from "../../lib/errors";

interface TeamInfo { id: string; name: string; logo_url: string | null }
interface PlayerOption { id: string; full_name: string }

export default function ScorekeeperMatchControlPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { match, liveScore, events, isConnected, isLoading, refetch } = useRealtimeMatch(id);
  const { presentUsers } = useMatchPresence(id, "scorekeeper");

  const [sport, setSport] = useState("football");
  const [homeTeam, setHomeTeam] = useState<TeamInfo | null>(null);
  const [awayTeam, setAwayTeam] = useState<TeamInfo | null>(null);
  const [homePlayers, setHomePlayers] = useState<PlayerOption[]>([]);
  const [awayPlayers, setAwayPlayers] = useState<PlayerOption[]>([]);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!match) return;
    supabase.from("tournaments").select("sport").eq("id", match.tournament_id).single().then(({ data }) => setSport(data?.sport ?? "football"));
    if (match.home_team_id) {
      supabase.from("teams").select("id, name, logo_url").eq("id", match.home_team_id).single().then(({ data }) => setHomeTeam(data));
      supabase.from("players").select("id, full_name").eq("team_id", match.home_team_id).is("deleted_at", null).then(({ data }) => setHomePlayers(data ?? []));
    }
    if (match.away_team_id) {
      supabase.from("teams").select("id, name, logo_url").eq("id", match.away_team_id).single().then(({ data }) => setAwayTeam(data));
      supabase.from("players").select("id, full_name").eq("team_id", match.away_team_id).is("deleted_at", null).then(({ data }) => setAwayPlayers(data ?? []));
    }
  }, [match]);

  if (isLoading) return <PageLoader label="Loading match control room..." />;
  if (!match) return <div className="p-6"><ErrorState title="Match unavailable" message="This match was not found or you do not have permission to view it." /></div>;

  const config = getSportConfig(sport);
  const isCricket = sport.toLowerCase() === "cricket";
  const otherScorekeepers = presentUsers.filter((u) => u.profileId !== profile?.id && u.role === "scorekeeper");

  const notify = (message: string, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => setToast(null), isError ? 5000 : 2500);
  };

  // Every control action goes through this: on failure, the person actually
  // sees why (RLS denial, network error, etc.) instead of tapping a button
  // that silently does nothing — the underlying cause of "nothing works."
  const runAction = async (label: string, action: () => Promise<void>) => {
    try {
      await action();
    } catch (err) {
      notify(`${label} failed: ${getErrorMessage(err)}`, true);
    }
  };

  const handleAction = async (action: QuickAction, team: "home" | "away", playerId?: string, value?: number) => {
    await runAction(action.label, () =>
      logMatchEvent({
        matchId: match.id,
        teamId: team === "home" ? match.home_team_id ?? undefined : match.away_team_id ?? undefined,
        playerId,
        eventType: action.eventType,
        minute: liveScore ? Math.floor(liveScore.clock_elapsed_seconds / 60) : undefined,
        value: value ?? 1,
        scoreDelta: action.scoreDelta,
        scoringTeam: action.scoreDelta ? (action.eventType === "own_goal" ? (team === "home" ? "away" : "home") : team) : undefined,
      })
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <title>Match Control · Scorio</title>
      {toast && (
        <div className={`fixed right-4 top-4 z-50 rounded-lg px-4 py-2 text-sm shadow-lg ${toast.isError ? "bg-[var(--color-danger)] text-white" : "bg-[var(--color-heading)] text-[var(--color-background)]"}`}>
          {toast.message}
        </div>
      )}
      <Link to="/scorekeeper" className="flex items-center gap-1.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-text)]">
        <ArrowLeft size={15} /> Back to matches
      </Link>

      {!isConnected && (
        <div className="flex items-center gap-2 rounded-lg bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)] px-3 py-2 text-sm text-[var(--color-warning)]">
          <WifiOff size={15} /> Reconnecting — wait for the latest score before recording another action.
        </div>
      )}
      {otherScorekeepers.length > 0 && (
        <div className="rounded-lg bg-[color:color-mix(in_srgb,var(--color-info)_10%,transparent)] px-3 py-2 text-sm text-[var(--color-info)]">
          {otherScorekeepers.map((u) => u.fullName).join(", ")} {otherScorekeepers.length === 1 ? "is" : "are"} also controlling this match right now.
        </div>
      )}

      {!isCricket && (
        <>
          <Scoreboard match={match} liveScore={liveScore} homeTeam={homeTeam} awayTeam={awayTeam} />

          <MatchClockControl
            liveScore={liveScore}
            onStart={() => runAction("Start", () => startMatch(match.id))}
            onPause={(elapsed) => runAction("Pause", () => pauseClock(match.id, elapsed))}
            onResume={() => runAction("Resume", () => resumeClock(match.id))}
            onEnd={() => runAction("End match", () => endMatch(match.id, liveScore?.home_score ?? match.home_score, liveScore?.away_score ?? match.away_score))}
          />

          <div className="flex flex-wrap gap-2">
            {config.periods.filter((p, i, arr) => arr.indexOf(p) === i).map((period) => (
              <button
                key={period}
                onClick={() => runAction("Update status", () => setMatchStatus(match.id, period))}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize ${
                  match.status === period ? "border-[var(--color-primary)] bg-[color:color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary-ink)]" : "border-[var(--color-border)] text-[var(--color-muted)]"
                }`}
              >
                {period.replace("_", " ")}
              </button>
            ))}
          </div>

          <section>
            <h2 className="mb-3 font-heading text-sm font-semibold text-[var(--color-heading)]">Quick actions</h2>
            <QuickActionButtons actions={config.quickActions} homePlayers={homePlayers} awayPlayers={awayPlayers} onAction={handleAction} />
          </section>

          <section>
            <h2 className="mb-3 font-heading text-sm font-semibold text-[var(--color-heading)]">Timeline</h2>
            <Timeline
              events={events}
              sport={sport}
              onUndo={(eventId) => runAction("Undo", () => undoEvent(eventId))}
              onChanged={refetch}
            />
          </section>
        </>
      )}

      {isCricket && (
        <CricketScorerPanel
          match={match}
          liveScore={liveScore}
          events={events}
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          homePlayers={homePlayers}
          awayPlayers={awayPlayers}
          notify={notify}
          refetch={refetch}
        />
      )}
    </div>
  );
}
