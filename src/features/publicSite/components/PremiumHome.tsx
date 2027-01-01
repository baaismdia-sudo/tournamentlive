import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Trophy, Radio, Users, Shield, ChevronRight, Image as ImageIcon, Newspaper, ChartNoAxesColumn, Flag } from "lucide-react";
import type { SiteTournament, SiteSettingsRow, SiteTheme } from "../hooks/useTournamentSite";
import { getDesign, getStudio, resolveSections, safeImageUrl, isTournamentArchive, type HomepageSection } from "../design";
import { CountdownTimer } from "./CountdownTimer";
import { MatchCard } from "./MatchCard";
import { TeamCard } from "./TeamCard";
import { PlayerCard } from "./PlayerCard";
import { NewsCard } from "./NewsCard";
import { SponsorStrip } from "./SponsorStrip";
import { StreamEmbed } from "../../live/components/StreamEmbed";
import "../premium.css";

export type HomeData = {
  liveMatches: any[]; upcomingMatches: any[]; results: any[]; teams: any[]; players: any[];
  news: any[]; sponsors: any[]; galleryImages: any[]; standings: any[]; leaders: { label: string; rows: {player_id:string; full_name:string; total:number}[] }[];
  rounds: {id:string; round_name:string; scheduled_at:string|null}[];
  streams: {id:string;title:string;stream_url:string;provider:string}[];
  stats: {teams:number|null;matches:number|null};
};
type Settings = Pick<SiteSettingsRow,"site_title"|"tagline"|"show_sponsors"|"show_gallery"|"show_news"|"show_live_stream"|"homepage_sections">;
export function PremiumHome({tournament,theme,settings,data,preview=false,entitled=()=>true,heroOverride}: {tournament: SiteTournament;theme: SiteTheme|null;settings: Settings|null;data:HomeData;preview?:boolean;heroOverride?:React.ReactNode;entitled?:(key:string)=>boolean}) {
  const slug = tournament.slug, base = `/tournament/${slug}`, name = settings?.site_title || tournament.name;
  const design = getDesign(theme);
  const archived=!preview&&isTournamentArchive(tournament);
  if(archived)data={...data,liveMatches:data.liveMatches.map(m=>({...m,status:"archived"})),streams:[]};
  const cover = design.banner_url || safeImageUrl(tournament.cover_image_url);
  const keys:Record<string,string>={live_matches:"live_scoring",live:"live_scoring",upcoming:"fixtures",upcoming_fixtures:"fixtures",upcoming_matches:"fixtures",latest_results:"results",results:"results",standings:"points_table",featured_teams:"teams_players",featured_players:"teams_players",leaders:"statistics",rounds:"fixtures",news:"news",gallery:"gallery",sponsors:"sponsors",streams:"live_streaming",custom_content:"advanced_website_studio"};
  const visible = resolveSections(settings?.homepage_sections).filter(s=>s.visible&&(!keys[s.key]||entitled(keys[s.key])));
  const featured = (entitled("live_scoring")?data.liveMatches[0]:undefined) ?? (entitled("fixtures")?data.upcomingMatches[0]:undefined) ?? (entitled("results")?data.results[0]:undefined);
  const link = (path:string) => `${base}/${path}`;
  const studio=getStudio(theme);
  function section(s:HomepageSection) {
    const key=s.key;
  const heading = (label:string, path?:string, icon?:React.ReactNode) => <div className="sp-section-head"><div><h2>{icon}{s.title || label}</h2>{s.description&&<p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-muted)]">{s.description}</p>}</div>{path&&<Link to={link(path)} className="sp-view">View all <ArrowUpRight size={15}/></Link>}</div>;
  const empty = (label:string, path:string, icon:React.ReactNode) => <Link to={link(path)} className="sp-empty">{icon}<span>{label}</span><ChevronRight size={16}/></Link>;
  const matches = (rows:any[],label:string,path:string,showEmpty=false) => rows.length ? <section>{heading(label,path,path==="live"?<Radio size={21}/>:<CalendarDays size={21}/>)}<div className="sp-two">{rows.map(m=><MatchCard key={m.id} match={m}/>)}</div></section> : showEmpty ? <section>{heading(label,path,<CalendarDays size={21}/>)}{empty("Fixtures will appear when announced.",path,<CalendarDays size={18}/>)}</section> : null;

    switch(key) {
      case "hero": return heroOverride??<section className="sp-hero" data-hero={design.hero_style}>
        {cover&&<img className="sp-cover" style={{objectPosition:design.hero_position}} src={cover} alt="" onError={e=>{e.currentTarget.style.display="none";}}/>}
        <div className="sp-hero-shade" style={cover&&theme?.design_options?.hero_shade!==undefined?{background:`linear-gradient(90deg,rgba(7,18,30,${design.hero_shade/100}),rgba(7,18,30,${design.hero_shade/200}) 65%,rgba(7,18,30,${design.hero_shade/300}))`}:undefined}/>
        <div className="sp-hero-copy">
          <div className="sp-kicker"><span className="sp-dot"/>{tournament.sport || "Tournament"}{tournament.season&&<span> / {tournament.season}</span>}</div>
          <h1>{s.title||name}</h1>
          {(s.description||settings?.tagline||tournament.description)&&<p>{s.description||settings?.tagline || tournament.description}</p>}
          {!archived&&tournament.starts_at&&new Date(tournament.starts_at)>new Date()&&<div className="sp-countdown"><CountdownTimer target={tournament.starts_at}/></div>}
          <div className="sp-actions"><Link to={link("fixtures")} className="sp-action-primary">Fixtures <ArrowUpRight size={16}/></Link><Link to={link("live")} className="sp-action-secondary"><Radio size={16}/> {archived?"Score archive":"Live scores"}</Link></div>
        </div>
        <aside className="sp-feature">
          {featured ? <><div className="sp-feature-top"><span>{data.liveMatches.length?(archived?"LAST RECORDED SCORE":<><span className="sp-live-dot"/> LIVE NOW</>):data.upcomingMatches.length?"NEXT MATCH":"LATEST RESULT"}</span><Trophy size={16}/></div><MatchCard match={featured}/></> : <div className="sp-feature-empty"><div className="sp-emblem">{(safeImageUrl(studio.logo_url)||tournament.logo_url)?<img src={safeImageUrl(studio.logo_url)||tournament.logo_url||""} alt=""/>:<Trophy size={41}/>}</div><strong>{name}</strong><span>{tournament.season || tournament.sport}</span><Link to={link("teams")}>Explore teams <ArrowUpRight size={15}/></Link></div>}
        </aside>
      </section>;
      case "quick_stats": return <section className="sp-overview">{[{label:"Teams",value:data.stats.teams,icon:Users,path:"teams"},{label:"Matches",value:data.stats.matches,icon:CalendarDays,path:"fixtures"},{label:archived?"Last recorded":"Live now",value:data.liveMatches.length,icon:Radio,path:"live"},{label:"Sponsors",value:data.sponsors.length,icon:Shield,path:"sponsors"}].filter(v=>(v.path!=="sponsors"||settings?.show_sponsors!==false)&&entitled(({teams:"teams_players",fixtures:"fixtures",live:"live_scoring",sponsors:"sponsors"} as Record<string,string>)[v.path])).map(({label,value,icon:Icon,path})=><Link key={label} to={link(path)}><span className="sp-stat-icon"><Icon size={19}/></span><div><strong>{value??"—"}</strong><span>{label}</span></div><ChevronRight className="sp-stat-arrow" size={15}/></Link>)}</section>;
      case "live_matches": return matches(data.liveMatches,archived?"Last recorded scores":"Live scores","live");
      case "upcoming_matches": return matches(data.upcomingMatches,"Upcoming fixtures","fixtures",true);
      case "latest_results": return matches(data.results,"Latest results","results");
      case "standings": return data.standings.length>0?<section>{heading("Standings","points-table",<ChartNoAxesColumn size={21}/>)}<div className="sp-table-wrap"><table><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Pts</th></tr></thead><tbody>{data.standings.map(r=><tr key={r.id}><td>{r.rank??"—"}</td><td><span className="sp-table-team">{r.teams?.logo_url&&<img src={r.teams.logo_url} alt=""/>}{r.teams?.name??"—"}</span>{r.groups?.name&&<small>{r.groups.name}</small>}</td><td>{r.played}</td><td>{r.won}</td><td>{r.drawn??0}</td><td>{r.lost}</td><td><b>{r.points}</b></td></tr>)}</tbody></table></div></section>:null;
      case "featured_teams": return <section>{heading("Teams","teams",<Users size={21}/>)}{data.teams.length?<div className="sp-four">{data.teams.map((t,i)=><TeamCard key={t.id} team={t} slug={slug} index={i}/>)}</div>:empty("Teams will appear when registered.","teams",<Shield size={18}/>)}</section>;
      case "leaders": return data.leaders.some(b=>b.rows.length)?<section>{heading("Player leaders","statistics",<Trophy size={21}/>)}<div className="sp-two">{data.leaders.filter(b=>b.rows.length).map(b=><div className="sp-panel" key={b.label}><h3>{b.label}</h3>{b.rows.map((r,i)=><Link key={r.player_id} to={link(`players/${r.player_id}`)} className="sp-rank"><span>{i+1}</span><strong>{r.full_name}</strong><b>{r.total}</b></Link>)}</div>)}</div></section>:null;
      case "featured_players": return data.players.length?<section>{heading("Players","players",<Users size={21}/>)}<div className="sp-four">{data.players.map((p,i)=><PlayerCard key={p.id} player={p} slug={slug} index={i}/>)}</div></section>:null;
      case "rounds": return data.rounds.length?<section>{heading("Tournament rounds","fixtures",<Flag size={21}/>)}<div className="sp-two">{data.rounds.map(r=><Link key={r.id} className="sp-panel sp-round" to={link("fixtures")}><Flag size={18}/><div><strong>{r.round_name}</strong>{r.scheduled_at&&<small>{new Date(r.scheduled_at).toLocaleDateString()}</small>}</div><ChevronRight size={16}/></Link>)}</div></section>:null;
      case "news": return settings?.show_news!==false&&data.news.length?<section>{heading("Latest news","news",<Newspaper size={21}/>)}<div className="sp-three">{data.news.map(n=><NewsCard key={n.id} article={n} slug={slug}/>)}</div></section>:null;
      case "gallery": return settings?.show_gallery!==false&&data.galleryImages.length?<section>{heading("Gallery","gallery",<ImageIcon size={21}/>)}<div className="sp-four">{data.galleryImages.filter(g=>g.media?.file_url).slice(0,8).map(g=><Link className="sp-gallery" key={g.id} to={link("gallery")}><img src={g.media.file_url} alt={g.caption??"Tournament photo"} loading="lazy"/></Link>)}</div></section>:null;
      case "sponsors": return settings?.show_sponsors!==false&&data.sponsors.length?<section>{heading("Our sponsors","sponsors",<Shield size={21}/>)}<div className="sp-panel"><SponsorStrip sponsors={data.sponsors}/></div></section>:null;
      case "streams": return settings?.show_live_stream&&data.streams.length?<section>{heading("Watch live","live",<Radio size={21}/>)}{data.streams.map(s=><div className="sp-panel" key={s.id}><h3>{s.title}</h3><StreamEmbed streamUrl={s.stream_url} provider={s.provider}/></div>)}</section>:null;
      case "announcement":
      case "custom_content": return <section className="sp-panel space-y-3">{heading(key==="announcement"?"Announcement":"About the tournament")}{safeImageUrl(s.image_url)&&<img className="max-h-96 w-full rounded-xl object-cover" src={safeImageUrl(s.image_url)} alt="" loading="lazy"/>}</section>;
      default:return null;
    }
  }
  const rendered=visible.map(s=>({key:s.key,content:section(s)})).filter(s=>s.content!==null);
  const pairs=new Set<string>();
  const pairable=new Set(["live_matches:upcoming_matches","upcoming_matches:standings","standings:latest_results"]);
  for(let i=0;i<rendered.length-1;i++){if(pairable.has(rendered[i].key+":"+rendered[i+1].key)){pairs.add(rendered[i].key);pairs.add(rendered[i+1].key);i++;}}
  return <div className="sp-home" data-preset={design.preset} data-layout={design.page_layout} data-card-style={design.card_style} data-preview={preview?"true":undefined}>{rendered.map(s=><div className="sp-section" key={s.key} data-section={s.key} data-pair={pairs.has(s.key)}>{s.content}</div>)}</div>;
}
