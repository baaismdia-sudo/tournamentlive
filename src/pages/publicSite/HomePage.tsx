import {useShowcase,ChampionshipHero,PublishedShowcase} from "../../features/showcase/ShowcasePublic";
import {tournamentRealtime} from "../../lib/observability/tournamentRealtime";
import {foregroundPolling} from "../../lib/observability/foregroundPolling";
import {loadCricketStats} from "../../features/live/cricket/tournamentStats";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useSiteContext } from "../../features/publicSite/hooks/useSiteContext";
import { PremiumHome, type HomeData } from "../../features/publicSite/components/PremiumHome";
import { getSportConfig } from "../../features/live/data/sportEventConfigs";
import { LEADERBOARDS_BY_SPORT } from "./StatisticsPage";

export default function HomePage() {
  const { tournament, siteSettings, theme, entitled=()=>true } = useSiteContext();
  const showcase=useShowcase(tournament.id);const championship=showcase.find(r=>r.kind==="hero"&&r.published);
  const [streams, setStreams] = useState<{id:string;title:string;stream_url:string;provider:string}[]>([]);
  const [stats, setStats] = useState<{ teams: number | null; matches: number | null }>({ teams: null, matches: null });
  const [liveMatches, setLiveMatches] = useState<any[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [galleryImages, setGalleryImages] = useState<any[]>([]);

  const [standings, setStandings] = useState<any[]>([]);
  const [rounds, setRounds] = useState<HomeData["rounds"]>([]);
  const [leaders, setLeaders] = useState<HomeData["leaders"]>([]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const config = LEADERBOARDS_BY_SPORT[getSportConfig(tournament.sport).key] ?? [];
      const cricketStats=getSportConfig(tournament.sport).key==="cricket"?await loadCricketStats(tournament.id):[];
      const [standingsRes, roundsRes, ...boards] = await Promise.all([
        supabase.from("standings").select("id,rank,played,won,drawn,lost,goal_difference,points,teams(name,logo_url),groups(name)").eq("tournament_id",tournament.id).order("rank",{ascending:true,nullsFirst:false}).limit(8),
        supabase.from("fixtures").select("id,round_name,scheduled_at").eq("tournament_id",tournament.id).order("scheduled_at",{ascending:true,nullsFirst:false}).limit(8),
        ...config.map(async cfg => {
          const {data} = await supabase.from("player_statistics").select("stat_value,players!player_statistics_player_id_fkey!inner(id,full_name,teams!players_team_id_fkey!inner(tournament_id)),match_events!source_event_id(undone)").eq("stat_key",cfg.statKey).eq("players.teams.tournament_id",tournament.id);
          const totals = new Map<string,{player_id:string;full_name:string;total:number}>();
          const derived=cricketStats.filter(r=>r.stat_key===cfg.statKey);
          for (const row of [...(data ?? []),...derived] as unknown as {stat_value:number;players:{id:string;full_name:string};match_events:{undone:boolean}|null}[]) {
            if (row.match_events?.undone || !row.players) continue;
            totals.set(row.players.id,{player_id:row.players.id,full_name:row.players.full_name,total:(totals.get(row.players.id)?.total??0)+row.stat_value});
          }
          return {label:cfg.label,rows:[...totals.values()].sort((a,b)=>b.total-a.total).slice(0,3)};
        })
      ] as const);
      if(!active)return;
      if(!standingsRes.error)setStandings(standingsRes.data??[]);
      if(!roundsRes.error)setRounds(roundsRes.data??[]);
      setLeaders(boards);
    };
    const stop=tournamentRealtime(tournament.id,"home-standings",["standings"],load,30000);
    return()=>{active=false;stop();};
  },[tournament.id,tournament.sport]);
  useEffect(() => {
    let active=true;
    const load=async()=>{
      const [teamRes,playerRes,newsRes,sponsorRes,galleryRes,teamsCount,matchesCount]=await Promise.all([
        supabase.from("teams").select("id, name, logo_url, coach_name, manager_name").eq("tournament_id", tournament.id).is("deleted_at", null).limit(8),
        supabase.from("players").select("id, full_name, photo_url, jersey_number, position, nationality, teams!players_team_id_fkey!inner(tournament_id)").eq("teams.tournament_id", tournament.id).is("deleted_at", null).limit(8),
        supabase.from("news").select("id, title, slug, excerpt, cover_image_url, published_at").eq("tournament_id", tournament.id).eq("is_published", true).is("deleted_at",null).order("published_at", { ascending: false }).limit(3),
        supabase.from("sponsors").select("id, name, logo_url, website_url, tier").eq("tournament_id", tournament.id).eq("homepage_visible",true),
        supabase.from("gallery").select("id, caption, media:media_library(file_url,deleted_at)").eq("tournament_id", tournament.id).order("sort_order").limit(8),
        supabase.from("teams").select("id", { count: "exact",head:true }).eq("tournament_id", tournament.id).is("deleted_at", null),
        supabase.from("matches").select("id", { count: "exact",head:true }).eq("tournament_id", tournament.id),
      ]);
      if(!active)return;
      if(!teamRes.error)setTeams(teamRes.data??[]);
      if(!playerRes.error)setPlayers(playerRes.data??[]);
      if(!newsRes.error)setNews(newsRes.data??[]);
      if(!sponsorRes.error)setSponsors(sponsorRes.data??[]);
      if(!galleryRes.error)setGalleryImages((galleryRes.data??[]).filter((r:any)=>r.media?.file_url&&!r.media.deleted_at));
      setStats(old=>({teams:teamsCount.error?old.teams:teamsCount.count,matches:matchesCount.error?old.matches:matchesCount.count}));
    };
    const stop=foregroundPolling(load,15000);return()=>{active=false;stop();};
  }, [tournament.id]);

  useEffect(() => {
    if (!siteSettings?.show_live_stream) { setStreams([]); return; }
    let active = true;
    const load = () => supabase.from("live_streams").select("id,title,stream_url,provider").eq("tournament_id",tournament.id).eq("is_active",true).order("created_at",{ascending:false}).limit(3).then(({data,error})=>{if(active&&!error)setStreams(data??[]);});
    const stop=foregroundPolling(load,15000);
    return () => { active=false;stop(); };
  }, [tournament.id, siteSettings?.show_live_stream]);

  useEffect(() => {
    let active = true;
    const matchSelect = "id, status, scheduled_at, home_score, away_score, home:teams!matches_home_team_id_fkey(name, logo_url), away:teams!matches_away_team_id_fkey(name, logo_url)";
    let pending:Promise<void>|null=null;
    const query = async () => {
      const [live, upcoming, completed] = await Promise.all([
        supabase.from("matches").select(matchSelect).eq("tournament_id", tournament.id).in("status", ["live","half_time","extra_time","penalty_shootout","warm_up"]),
        supabase.from("matches").select(matchSelect).eq("tournament_id", tournament.id).eq("status", "scheduled").order("scheduled_at").limit(4),
        supabase.from("matches").select(matchSelect).eq("tournament_id", tournament.id).eq("status", "completed").order("ended_at", {ascending:false}).limit(4)
      ]);
      if(!active)return;
      if(!live.error)setLiveMatches(live.data??[]);
      if(!upcoming.error)setUpcomingMatches(upcoming.data??[]);
      if(!completed.error)setResults(completed.data??[]);
    };
    const load=()=>pending??(pending=query().finally(()=>{pending=null;}));
    const stop=tournamentRealtime(tournament.id,"home-matches",["matches"],load,30000);
    return()=>{active=false;stop();};
  },[tournament.id]);

  return <><PremiumHome heroOverride={championship&&entitled("hero_image")?<ChampionshipHero row={championship} slug={tournament.slug}/>:undefined} tournament={tournament} theme={theme} settings={siteSettings} entitled={entitled} data={{streams,stats,liveMatches,upcomingMatches,results,teams,players,news,sponsors,galleryImages,standings,leaders,rounds}} />{entitled("standard_downloads")&&<PublishedShowcase rows={showcase}/>}</>;
}
