import {foregroundPolling} from "../../lib/observability/foregroundPolling";
import { ErrorState } from "../../components/ui/ErrorState";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { MapPin, Cloud, Users as UsersIcon, ArrowLeft, Trophy, Share2, CalendarDays } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { aggregateCricketDeliveries } from "../../features/live/cricket/tournamentStats";
import { useRealtimeMatch, type MatchEventRow } from "../../features/live/hooks/useRealtimeMatch";
import { Scoreboard } from "../../features/live/components/Scoreboard";
import { CricketUmpireView } from "../../features/live/components/CricketUmpireView";
import { Timeline } from "../../features/live/components/Timeline";
import { CommentaryFeed } from "../../features/live/components/CommentaryFeed";
import { ShareBar } from "../../features/live/components/ShareBar";
import { StreamEmbed } from "../../features/live/components/StreamEmbed";
import { MatchReportButton } from "../../features/live/components/MatchReportButton";
import { isTournamentArchive } from "../../features/publicSite/design";
import { getSportConfig } from "../../features/live/data/sportEventConfigs";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import { Seo } from "../../components/seo/Seo";

interface TeamInfo { id: string; name: string; logo_url: string | null }
interface LineupRow { player_id: string; is_starting: boolean; position: string | null; team_id: string; players: { full_name: string } | null }
interface StreamInfo { stream_url: string; provider: string; is_active: boolean }

type Tab = "summary" | "timeline" | "commentary" | "stats" | "lineups";

export default function LiveMatchPage() {
  const { id } = useParams<{ id: string }>();
  const { match, liveScore, events, commentary, isLoading } = useRealtimeMatch(id);
  const [tab, setTab] = useState<Tab>("summary");
  const [sport, setSport] = useState("football");
  const [tournamentAccess,setTournamentAccess]=useState<{status:string;rental_ends_at:string|null}|null>(null);
  const [now,setNow]=useState(Date.now());
  const [accessDenied,setAccessDenied]=useState(false);
  const archived=!!tournamentAccess&&isTournamentArchive(tournamentAccess,now);
  const [tournamentName, setTournamentName] = useState("");
  const [tournamentSlug,setTournamentSlug]=useState("");
  const [tournamentLogo,setTournamentLogo]=useState<string|null>(null);
  const [homeTeam, setHomeTeam] = useState<TeamInfo | null>(null);
  const [awayTeam, setAwayTeam] = useState<TeamInfo | null>(null);
  const [lineups, setLineups] = useState<LineupRow[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<{ id: string; full_name: string }[]>([]);
  const [stream, setStream] = useState<StreamInfo | null>(null);
  const [venueDetail, setVenueDetail] = useState<{ name: string; city: string | null; google_maps_url: string | null } | null>(null);

  useEffect(() => {
    setHomeTeam(null); setAwayTeam(null); setLineups([]); setStream(null); setTeamPlayers([]);
    if (!match) return;
    let active = true;
    const teamIds = [match.home_team_id, match.away_team_id].filter(Boolean) as string[];
    const load = async () => {
      const [teams, lineup, streams, players] = await Promise.all([
        teamIds.length ? supabase.from("teams").select("id, name, logo_url").in("id", teamIds) : Promise.resolve({data: [], error: null}),
        supabase.from("match_lineups").select("player_id, is_starting, position, team_id, players(full_name)").eq("match_id", match.id),
        supabase.from("live_streams").select("stream_url, provider, is_active").eq("match_id", match.id).eq("is_active", true).order("created_at", {ascending:false}).limit(1).maybeSingle(),
        teamIds.length ? supabase.from("players").select("id, full_name").in("team_id", teamIds) : Promise.resolve({data: [], error: null}),
      ]);
      if (!active) return;
      if (!teams.error) {
        setHomeTeam(teams.data?.find(t => t.id === match.home_team_id) ?? null);
        setAwayTeam(teams.data?.find(t => t.id === match.away_team_id) ?? null);
      }
      if (!lineup.error) setLineups((lineup.data ?? []) as unknown as LineupRow[]);
      if (!streams.error) setStream(streams.data);
      if (!players.error) setTeamPlayers(players.data ?? []);
    };
    const stop = foregroundPolling(load, 30000);
    return () => { active = false; stop(); };
  }, [match?.id, match?.home_team_id, match?.away_team_id, match?.tournament_id]);

  useEffect(()=>{
    setAccessDenied(false);if(!match?.tournament_id)return;let active=true;
    const load=()=>supabase.from("tournaments").select("sport,name,slug,status,rental_ends_at,logo_url").eq("id",match.tournament_id).maybeSingle().then(({data,error})=>{if(!active||error)return;if(!data){setAccessDenied(true);return;}setAccessDenied(false);if(data){setSport(data.sport);setTournamentName(data.name);setTournamentSlug(data.slug);setTournamentLogo(data.logo_url);setTournamentAccess(data);setNow(Date.now());}});
    const stop=foregroundPolling(load,15000);const channel=supabase.channel(`live-rental:${match.tournament_id}`).on("postgres_changes",{event:"UPDATE",schema:"public",table:"tournaments",filter:`id=eq.${match.tournament_id}`},()=>void load()).subscribe();
    return()=>{active=false;stop();void supabase.removeChannel(channel);};
  },[match?.tournament_id]);

  const venueId=(match as unknown as {venue_id?:string}|null)?.venue_id;
  useEffect(()=>{let active=true;setVenueDetail(null);if(venueId)supabase.from("venues").select("name, city, google_maps_url").eq("id",venueId).maybeSingle().then(({data,error})=>{if(active&&!error)setVenueDetail(data);});return()=>{active=false;};},[venueId]);

  if (isLoading) return <PageLoader label="Loading match..." />;
  if (!match || accessDenied) return <div className="p-6"><ErrorState title="Match unavailable" message="This match was not found or you do not have permission to view it." /></div>;

  const config = getSportConfig(sport);
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `${homeTeam?.name ?? "Home"} vs ${awayTeam?.name ?? "Away"} — ${archived?"archived score":match.status==="completed"?"match result":match.status==="live"?"live":"match details"} on Scorio`;

  const TABS: { key: Tab; label: string }[] = [
    { key: "summary", label: "Summary" },
    { key: "timeline", label: "Timeline" },
    { key: "commentary", label: "Commentary" },
    { key: "stats", label: "Statistics" },
    { key: "lineups", label: "Lineups" },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-4xl space-y-5 px-4 py-5 sm:space-y-7 sm:px-6 sm:py-8">
      <Seo title={shareText} description={`${shareText} in ${tournamentName}`} path={`/live/${match.id}`} />

      <header className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3">{tournamentSlug&&<Link to={`/tournament/${tournamentSlug}`} aria-label="Back to tournament" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"><ArrowLeft size={18}/></Link>}<div className="min-w-0"><p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[var(--color-muted)]"><Trophy size={13}/> {tournamentName||"Tournament"}</p><h1 className="truncate font-heading text-lg font-extrabold text-[var(--color-heading)] sm:text-2xl">{match.round||"Match centre"}</h1></div></div><span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold capitalize text-[var(--color-muted)]">{sport}</span></header>

      {archived&&<p role="status" className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-muted)]">Archived tournament · Last recorded scores and match events. Live updates have ended.</p>}
      {sport.toLowerCase() === "cricket" ? (
        <CricketUmpireView liveScore={liveScore} homeTeam={homeTeam} awayTeam={awayTeam} players={teamPlayers} archived={archived}/>
      ) : (
        <Scoreboard match={match} liveScore={liveScore} homeTeam={homeTeam} awayTeam={awayTeam} archived={archived} premium/>
      )}

      {!archived&&stream?.is_active && <StreamEmbed streamUrl={stream.stream_url} provider={stream.provider} />}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-xs text-[var(--color-muted)]">
        {match.scheduled_at&&<span className="flex items-center gap-1.5"><CalendarDays size={14}/>{new Date(match.scheduled_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</span>}{venueDetail && (
          <a href={venueDetail.google_maps_url ?? "#"} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-[var(--color-primary-ink)]">
            <MapPin size={13} /> {venueDetail.name}{venueDetail.city && `, ${venueDetail.city}`}
          </a>
        )}
        {match.weather && <span className="flex items-center gap-1"><Cloud size={13} /> {match.weather}</span>}
        {match.attendance && <span className="flex items-center gap-1"><UsersIcon size={13} /> {match.attendance.toLocaleString()} attendance</span>}
      </div>

      <section className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5"><h2 className="flex items-center gap-2 text-sm font-bold text-[var(--color-heading)]"><Share2 size={16}/> Share match</h2><div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <ShareBar url={shareUrl} text={shareText} qrLabel={shareText} />
        <MatchReportButton
          data={{
            match, liveScore, events,
            homeTeamName: homeTeam?.name ?? "Home", awayTeamName: awayTeam?.name ?? "Away",
            tournamentName, tournamentLogo, venueName: venueDetail?.name, attendance: match.attendance,
          }}
        />
      </div></section>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 [scrollbar-width:none]" role="tablist" aria-label="Match details">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)} role="tab" aria-selected={tab===t.key}
            className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === t.key ? "bg-[var(--color-primary)] text-[var(--color-on-primary)]" : "text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)] hover:text-[var(--color-text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section role="tabpanel" className="min-h-[180px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6">
        {tab === "summary" && (
          <div className="space-y-3 text-sm text-[var(--color-text)]">
            <h2 className="font-heading text-base font-bold text-[var(--color-heading)]">Match overview</h2><p>{homeTeam?.name??"Home"} vs {awayTeam?.name??"Away"} · {tournamentName}</p>
            {events.filter((e) => !e.undone).length > 0 && (
              <div>
                <p className="mb-2 font-medium text-[var(--color-heading)]">Key moments</p>
                <Timeline events={events.filter(e=>!e.undone).slice(-5)} sport={sport} />
              </div>
            )}
            {!events.some(e=>!e.undone)&&<p className="rounded-xl bg-[var(--color-surface-secondary)] px-4 py-3 text-xs text-[var(--color-muted)]">Match events will appear here when recorded.</p>}
          </div>
        )}
        {tab === "timeline" && <Timeline events={events} sport={sport} />}
        {tab === "commentary" && <CommentaryFeed items={commentary} />}
        {tab === "stats" && <StatsPanel sport={sport} matchId={match.id} statLabels={config.statLabels} events={events} />}
        {tab === "lineups" && <LineupsPanel lineups={lineups} homeTeamId={match.home_team_id} awayTeamId={match.away_team_id} />}
      </section>
    </div>
  );
}

// TeamInfo here is a superset of what Scoreboard's local team prop type needs
// (name/logo_url), so it's passed straight through with no adapter.

function LineupsPanel({ lineups, homeTeamId, awayTeamId }: { lineups: LineupRow[]; homeTeamId: string | null; awayTeamId: string | null }) {
  const homeLineup = lineups.filter((l) => l.team_id === homeTeamId);
  const awayLineup = lineups.filter((l) => l.team_id === awayTeamId);

  if (lineups.length === 0) {
    return <p className="py-8 text-center text-sm text-[var(--color-muted)]">Lineups haven't been published yet.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      {[homeLineup, awayLineup].map((lineup, i) => (
        <div key={i}>
          <p className="mb-2 text-xs font-semibold uppercase text-[var(--color-muted)]">{i === 0 ? "Home" : "Away"}</p>
          <p className="mb-1 text-xs font-medium text-[var(--color-text)]">Starting XI</p>
          <ul className="space-y-1 text-sm text-[var(--color-text)]">
            {lineup.filter((l) => l.is_starting).map((l) => <li key={l.player_id}>{l.players?.full_name} {l.position && <span className="text-xs text-[var(--color-muted)]">({l.position})</span>}</li>)}
          </ul>
          {lineup.some((l) => !l.is_starting) && (
            <>
              <p className="mb-1 mt-3 text-xs font-medium text-[var(--color-text)]">Substitutes</p>
              <ul className="space-y-1 text-sm text-[var(--color-muted)]">
                {lineup.filter((l) => !l.is_starting).map((l) => <li key={l.player_id}>{l.players?.full_name}</li>)}
              </ul>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function StatsPanel({ matchId, statLabels, sport, events }: { sport: string; matchId: string; statLabels: Record<string, string>; events: MatchEventRow[] }) {
  const [rows, setRows] = useState<{ stat_key: string; total: number }[]>([]);

  useEffect(() => {
    let active = true; setRows([]);
    if (sport.toLowerCase() === "cricket") return;
    const load = () => supabase
      .from("player_statistics")
      .select("stat_key, stat_value, match_events!source_event_id(undone)")
      .eq("match_id", matchId)
      .then(({ data, error }) => {
        if (!active || error) return;
        const totals: Record<string, number> = {};
        ((data ?? []) as unknown as { stat_key: string; stat_value: number; match_events: { undone: boolean } | null }[]).forEach((r) => {
          if (r.match_events?.undone) return;
          totals[r.stat_key] = (totals[r.stat_key] ?? 0) + r.stat_value;
        });
        setRows(Object.entries(totals).map(([stat_key, total]) => ({ stat_key, total })));
      });
    const stop = foregroundPolling(load, 15000);
    return () => { active = false; stop(); };
  }, [matchId, sport]);
  const cricket = sport.toLowerCase() === "cricket";
  const totals = new Map<string, number>();
  if (cricket) {
    for (const row of aggregateCricketDeliveries(events.filter(e => e.event_type === "cricket_delivery" && !e.undone))) {
      totals.set(row.key, (totals.get(row.key) ?? 0) + row.value);
    }
  }
  const shownRows = cricket ? [...totals].map(([stat_key, total]) => ({stat_key,total})) : rows;
  const cricketLabels:Record<string,string> = {runs:"Batting runs",fours:"Fours",sixes:"Sixes",balls_faced:"Balls faced",balls_bowled:"Legal balls bowled",runs_conceded:"Runs conceded",wickets_taken:"Bowler wickets",catches:"Catches",run_outs:"Run outs",stumpings:"Stumpings"};
  if (shownRows.length === 0) {
    return <p className="py-8 text-center text-sm text-[var(--color-muted)]">Statistics will appear as the match progresses.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {shownRows.map((r) => (
        <div key={r.stat_key} className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center">
          <p className="text-lg font-semibold text-[var(--color-heading)]">{r.total}</p>
          <p className="text-xs text-[var(--color-muted)]">{(cricket ? cricketLabels[r.stat_key] : statLabels[r.stat_key]) ?? r.stat_key}</p>
        </div>
      ))}
    </div>
  );
}
