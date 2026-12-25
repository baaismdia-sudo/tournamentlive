import type { MatchRow, LiveScoreRow } from "../hooks/useRealtimeMatch";
import { Shield, Radio } from "lucide-react";
import { useMatchClock } from "../hooks/useMatchClock";

interface TeamInfo { name: string; logo_url: string | null }

export function Scoreboard({
  match, liveScore, homeTeam, awayTeam, archived=false, premium=false,
}: {
  archived?:boolean; premium?:boolean; match: MatchRow; liveScore: LiveScoreRow | null; homeTeam: TeamInfo | null; awayTeam: TeamInfo | null;
}) {
  const clock = useMatchClock(archived?null:liveScore);
  const shootoutHome = Number(liveScore?.sport_state?.shootout_home ?? 0);
  const shootoutAway = Number(liveScore?.sport_state?.shootout_away ?? 0);
  const showShootout = match.status === "penalty_shootout" || !!(shootoutHome || shootoutAway);
  const staleClock = clock.displaySeconds > 24 * 60 * 60;
  const isLive = !archived && ["live","half_time","extra_time","penalty_shootout","warm_up"].includes(match.status);

  if(premium){
    const state=archived?"Archived":match.status.replace(/_/g," ");
    const period=liveScore?.period?.replace(/_/g," ");
    return <div className="relative isolate overflow-hidden rounded-[26px] border border-white/10 bg-[#101a27] px-4 pb-6 pt-5 text-white shadow-[0_14px_38px_#0b142329] sm:px-8 sm:pb-9 sm:pt-7">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,#17694c55,transparent_60%),radial-gradient(ellipse_at_bottom_right,#3c588c55,transparent_50%)]"/>
      <div className="mb-5 flex justify-center sm:mb-7"><span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${isLive?"border-emerald-400/30 bg-emerald-400/10 text-emerald-300":"border-white/15 bg-white/5 text-white/70"}`}>{isLive&&<Radio size={12}/ >}{state}{isLive&&!staleClock&&match.status!=="penalty_shootout"&&<span className="tabular-nums">· {clock.formatted}{clock.addedTimeFormatted?" "+clock.addedTimeFormatted:""}</span>}</span></div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
        {[homeTeam,awayTeam].map((team,i)=><div key={i} className={`flex min-w-0 flex-col items-center gap-2 text-center ${i===0?"col-start-1 row-start-1":"col-start-3 row-start-1"}`}><div className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl border border-white/15 bg-white/5 p-1 sm:h-24 sm:w-24">{team?.logo_url?<img src={team.logo_url} alt="" className="h-full w-full rounded-xl object-contain"/>:<Shield className="text-white/40" size={30}/>}</div><p className="max-w-full break-words text-sm font-bold leading-tight sm:text-lg">{team?.name??"TBD"}</p><span className="text-[10px] font-semibold uppercase tracking-widest text-white/50">{i===0?"Home":"Away"}</span></div>)}
        <div className="col-start-2 row-start-1 min-w-0 text-center">
          <div className="whitespace-nowrap font-heading text-[clamp(2rem,9vw,4.5rem)] font-black leading-none tracking-tight tabular-nums">{liveScore?.home_score??match.home_score}<span className="mx-1.5 text-white/35 sm:mx-3">–</span>{liveScore?.away_score??match.away_score}</div>
          {showShootout&&<div className="mt-2 rounded-full border border-white/10 bg-white/10 px-3 py-1 text-xs font-bold text-emerald-300">Pens {shootoutHome} – {shootoutAway}</div>}
          <p className="mt-2 text-[10px] font-medium capitalize text-white/65 sm:text-xs">{archived?"Recorded score":period||state}</p>
        </div>
      </div>
    </div>;
  }

  return (
    <div className="rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
      {isLive && (
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-semibold text-[var(--color-danger)]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-danger)]" />
          LIVE · {staleClock ? "Clock unavailable" : clock.formatted}
          {!staleClock && clock.addedTimeFormatted && <span className="text-[var(--color-warning)]">{clock.addedTimeFormatted}</span>}
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-4">
        <TeamBlock team={homeTeam} />
        <div className="px-1 text-center">
          <p className="whitespace-nowrap text-3xl font-bold text-[var(--color-heading)] sm:text-5xl">
            {liveScore?.home_score ?? match.home_score} – {liveScore?.away_score ?? match.away_score}
          </p>
          {showShootout && <p className="mt-1 text-sm font-semibold text-[var(--color-primary-ink)]">Pens: {shootoutHome} – {shootoutAway}</p>}
          <p className="mt-1.5 text-xs capitalize text-[var(--color-muted)]">{archived?"Recorded score":liveScore?.period ?? match.status.replace("_", " ")}</p>
        </div>
        <TeamBlock team={awayTeam} align="right" />
      </div>
    </div>
  );
}

function TeamBlock({ team, align = "left" }: { team: TeamInfo | null; align?: "left" | "right" }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 sm:gap-3 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--color-surface-secondary)] sm:h-12 sm:w-12">
        {team?.logo_url ? <img src={team.logo_url} alt="" className="h-full w-full object-contain" /> : "🏳️"}
      </div>
      <p className="min-w-0 break-words text-xs font-medium sm:text-sm text-[var(--color-heading)] sm:text-base">{team?.name ?? "TBD"}</p>
    </div>
  );
}
