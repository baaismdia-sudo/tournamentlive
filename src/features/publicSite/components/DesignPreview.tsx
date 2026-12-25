import { Radio, Trophy, Menu, Search, Sun } from "lucide-react";
import { usePublicSiteTheme, getPublicThemeVars } from "../hooks/usePublicSiteTheme";
import type { SiteTheme, SiteTournament, SiteSettingsRow } from "../hooks/useTournamentSite";
import { getDesign, getStudio, getStudioNav, getFooterLinks, safeImageUrl } from "../design";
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
export function DesignPreview({theme, tournament, settings, mode, mobile, tablet}:{theme:SiteTheme;tournament:SiteTournament;settings:Pick<SiteSettingsRow,"site_title"|"tagline"|"show_sponsors"|"show_gallery"|"show_news"|"show_live_stream"|"homepage_sections"|"footer_text">;mode:"light"|"dark";mobile:boolean;tablet?:boolean}){
  usePublicSiteTheme(theme); // Load the same selected font families as the live site.
  const d=getDesign(theme),studio=getStudio(theme),logo=safeImageUrl(studio.logo_url)||tournament.logo_url;
  const nav=getStudioNav(theme).filter(n=>n.visible&&(n.key!=="sponsors"||settings.show_sponsors)&&(n.key!=="gallery"||settings.show_gallery)&&(n.key!=="news"||settings.show_news));
  return <div className={`scorio-public mx-auto overflow-hidden rounded-xl border transition-all ${mobile?"max-w-[390px]":tablet?"max-w-[768px]":"w-full"}`} data-preset={d.preset} data-layout={d.page_layout} data-width={d.content_width} data-card-style={d.card_style} data-nav-style={d.nav_style} data-public-theme={mode} style={{...getPublicThemeVars(theme,mode),background:"var(--color-background)",borderColor:"var(--color-border)"}}>
    <div className="flex items-center gap-2 border-b px-3 py-2 text-[10px]" style={{borderColor:"var(--color-border)"}}><span className="h-2 w-2 rounded-full bg-red-400"/><span className="h-2 w-2 rounded-full bg-yellow-400"/><span className="h-2 w-2 rounded-full bg-green-400"/><span className="truncate">{tournament.slug}</span></div>
    {studio.announcement&&<div className="bg-[var(--color-primary)] p-2 text-center text-xs font-semibold text-[var(--color-on-primary)]">{studio.announcement}</div>}
    <div className="border-b bg-[var(--color-surface)] p-3" style={{borderColor:"var(--color-border)"}}><div className="flex items-center justify-between gap-2"><div className={`flex min-w-0 items-center gap-2 ${studio.centered?"flex-1 justify-center":""}`}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)]">{logo?<img src={logo} alt="" className="h-9 w-9 object-contain"/>:<Trophy size={19}/>}</span><div className="min-w-0"><span className="block truncate font-bold text-[var(--color-heading)]">{settings.site_title||tournament.name}</span><span className="text-[10px] uppercase text-[var(--color-muted)]">{tournament.sport}</span></div></div><div className="flex items-center gap-2">{studio.show_live!==false&&!mobile&&<span className="sp-header-live flex"><Radio size={13}/> Live scores</span>}{studio.show_search!==false&&<Search size={16}/ >}{theme.dark_mode_enabled&&<Sun size={16}/ >}{mobile&&<Menu size={19}/>}</div></div><div className="sp-site-nav mt-3 flex overflow-x-auto">{nav.map(n=><span key={n.key} className={`sp-nav-link ${n.key==="home"?"sp-nav-active":""}`}>{n.label}</span>)}</div></div>
    <div className="p-3 sm:p-4" inert><PremiumHome tournament={tournament} theme={theme} settings={settings} data={data} preview/></div>
    <footer className="sp-footer border-t p-5" style={{borderColor:"var(--color-border)"}}><div className="sp-footer-grid"><div className="sp-footer-brand"><strong>{settings.site_title||tournament.name}</strong><p className="text-xs text-[var(--color-muted)]">{studio.footer_description||settings.tagline||tournament.sport}</p></div>{studio.footer_competition!==false&&<div><h3>Competition</h3>{nav.filter(n=>["live","fixtures","results","points-table","teams","players","statistics"].includes(n.key)).map(n=><span key={n.key}>{n.label}</span>)}</div>}{studio.footer_tournament!==false&&<div><h3>Tournament</h3>{nav.filter(n=>["news","gallery","sponsors"].includes(n.key)).map(n=><span key={n.key}>{n.label}</span>)}<span>About</span><span>Contact</span></div>}{getFooterLinks(theme).length>0&&<div><h3>Connect</h3>{getFooterLinks(theme).map((n,i)=><span key={i}>{n.label}</span>)}</div>}</div><div className="sp-footer-bottom text-xs">{settings.footer_text||`© ${new Date().getFullYear()} ${tournament.name}. Powered by Scorio.`}</div></footer>
  </div>;
}
