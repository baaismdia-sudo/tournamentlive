import {tournamentRealtime} from "../../lib/observability/tournamentRealtime";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useSiteContext } from "../../features/publicSite/hooks/useSiteContext";
import { SectionHeading } from "../../features/publicSite/components/FadeInSection";
import { MatchCard } from "../../features/publicSite/components/MatchCard";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import { EmptyState } from "../../features/admin/components/EmptyState";
import { isTournamentArchive } from "../../features/publicSite/design";
import { Radio } from "lucide-react";

export default function LiveIndexPage() {
  const { tournament } = useSiteContext();
  const archived=isTournamentArchive(tournament);
  const [matches, setMatches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active=true;
    const load=async()=>{
    await supabase
      .from("matches")
      .select("id, status, scheduled_at, home_score, away_score, home:teams!matches_home_team_id_fkey(name, logo_url), away:teams!matches_away_team_id_fkey(name, logo_url)")
      .eq("tournament_id", tournament.id)
      .in("status", archived?["live","half_time","extra_time","penalty_shootout","warm_up","scheduled","completed"]:["live", "half_time", "extra_time", "penalty_shootout", "warm_up", "scheduled"])
      .order("scheduled_at")
      .then(({ data,error }) => {
        if(!active)return;
        if(error){setIsLoading(false);return;}
        setMatches(data ?? []);
        setIsLoading(false);
      });
    };
    const stop=tournamentRealtime(tournament.id,"LiveIndexPage",["matches"],load);
    return()=>{active=false;stop();};
  }, [tournament.id, archived]);

  return (
    <div>
      <SectionHeading title={archived?"Score archive":"Live Scores"} subtitle={archived?"Recorded score snapshots":"Live and upcoming matches"}/>
      {isLoading ? <PageLoader label="Loading matches..." /> : matches.length === 0 ? <EmptyState icon={Radio} title={archived?"No recorded matches":"No live matches right now"} /> : (
        <div className="grid gap-3 sm:grid-cols-2">{matches.map((m) => <MatchCard key={m.id} match={archived&&!["scheduled","completed"].includes(m.status)?{...m,status:"archived"}:m}/>)}</div>
      )}
      <p className="mt-4 text-xs text-[var(--color-muted)]">{archived?"Tap a match to view its recorded score.":"Tap a match to open its full realtime live score page."}</p>
    </div>
  );
}
