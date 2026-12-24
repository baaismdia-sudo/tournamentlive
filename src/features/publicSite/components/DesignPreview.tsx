import { Radio, Trophy, Menu } from "lucide-react";
import { usePublicSiteTheme, getPublicThemeVars } from "../hooks/usePublicSiteTheme";
import type { SiteTheme, SiteTournament, SiteSettingsRow } from "../hooks/useTournamentSite";
import { getDesign } from "../design";
import { PremiumHome, type HomeData } from "./PremiumHome";

const makeTeam = (id:string,name:string) => ({id,name,logo_url:null,coach_name:null,manager_name:null});
const teams=[makeTeam("demo-1","Northside FC"),makeTeam("demo-2","City United"),makeTeam("demo-3","Eastfield"),makeTeam("demo-4","Coastal Club")];
const sampleMatch=(id:string,status:string,home:number,away:number,hs:number,as:number)=>({id,status,home:teams[home],away:teams[away],home_score:hs,away_score:as,scheduled_at:null});
const data:HomeData={
  teams, stats:{teams:8,matches:16}, liveMatches:[sampleMatch("preview-1","live",0,1,2,1)], upcomingMatches:[sampleMatch("preview-2","scheduled",2,3,0,0)], results:[sampleMatch("preview-3","completed",0,2,3,0)],
  standings:teams.map((t,i)=>({id:t.id,rank:i+1,teams:t,played:4,won:4-i,lost:i,points:(4-i)*3})),
  leaders:[{label:"Top scorers",rows:[{player_id:"demo-a",full_name:"Alex Morgan",total:5},{player_id:"demo-b",full_name:"Jordan Lee",total:4}]}],
  players:[{id:"demo-a",full_name:"Alex Morgan",photo_url:null,jersey_number:10,position:"",nationality:null},{id:"demo-b",full_name:"Jordan Lee",photo_url:null,jersey_number:9,position:"",nationality:null}],
  rounds:[{id:"demo-round",round_name:"Round 1",scheduled_at:null},{id:"demo-round2",round_name:"Round 2",scheduled_at:null}],
  news:[{id:"demo-news",title:"Tournament opening day",slug:"demo",excerpt:"Preview of a news story.",cover_image_url:null,published_at:null}],
  sponsors:[{id:"demo-sponsor",name:"Sponsor example",logo_url:null,website_url:null,tier:"gold"}], galleryImages:[], streams:[],
};
export function DesignPreview({theme, tournament, settings, mode, mobile}:{theme:SiteTheme;tournament:SiteTournament;settings:Pick<SiteSettingsRow,"site_title"|"tagline"|"show_sponsors"|"show_gallery"|"show_news"|"show_live_stream"|"homepage_sections">;mode:"light"|"dark";mobile:boolean}){
  usePublicSiteTheme(theme); // Load the same selected font families as the live site.
  const d=getDesign(theme);
  return <div className={`scorio-public mx-auto overflow-hidden rounded-xl border transition-all ${mobile?"max-w-[340px]":"w-full"}`} data-preset={d.preset} data-layout={d.page_layout} data-width={d.content_width} data-card-style={d.card_style} data-nav-style={d.nav_style} data-public-theme={mode} style={{...getPublicThemeVars(theme,mode),background:"var(--color-background)",borderColor:"var(--color-border)"}}>
    <div className="flex items-center gap-2 border-b px-3 py-2 text-[10px]" style={{borderColor:"var(--color-border)"}}><span className="h-2 w-2 rounded-full bg-red-400"/><span className="h-2 w-2 rounded-full bg-yellow-400"/><span className="h-2 w-2 rounded-full bg-green-400"/><span className="truncate">{tournament.slug}</span></div>
    <div className="border-b bg-[var(--color-surface)] p-3" style={{borderColor:"var(--color-border)"}}><div className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)]">{tournament.logo_url?<img src={tournament.logo_url} alt="" className="h-9 w-9 object-contain"/>:<Trophy size={19}/>}</span><div className="min-w-0"><span className="block truncate font-bold text-[var(--color-heading)]">{settings.site_title||tournament.name}</span><span className="text-[10px] uppercase text-[var(--color-muted)]">{tournament.sport}</span></div></div>{mobile?<Menu size={19}/>:<span className="sp-header-live flex"><Radio size={13}/> Live scores</span>}</div>{!mobile&&<div className="sp-site-nav mt-3 flex overflow-hidden"><span className="sp-nav-link sp-nav-active">Home</span><span className="sp-nav-link">Live Scores</span><span className="sp-nav-link">Fixtures</span><span className="sp-nav-link">Results</span><span className="sp-nav-link">Teams</span></div>}</div>
    <div className="p-3 sm:p-4" inert><PremiumHome tournament={tournament} theme={theme} settings={settings} data={data} preview/></div>
  </div>;
}
