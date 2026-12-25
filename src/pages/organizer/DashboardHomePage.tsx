import { useState } from "react";
import { Activity, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, CheckCircle2, ChevronRight, Clock, CreditCard, Globe2, Plus, Radio, RefreshCw, ShieldHalf, Trophy, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useOrganizerTournaments, type TournamentOption } from "../../features/organizer/hooks/useOrganizerTournaments";
import { useDashboardOverview, rentalOpen, type OverviewMatch } from "../../features/organizer/hooks/useDashboardOverview";
import { useScoringPermission } from "../../features/live/hooks/useScoringPermission";
import { StatCardSkeleton } from "../../features/admin/components/StatCardSkeleton";
import { PageLoader } from "../../components/ui/LoadingSpinner";

const panel = "rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]";
const interactive = "transition-all duration-150 hover:border-[var(--color-primary)] hover:shadow-[var(--shadow-md)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium transition-colors hover:bg-[var(--color-surface-secondary)]";
const format = (n:number)=>n.toLocaleString();
const statusText=(s:string)=>s.replaceAll("_"," ");
const when=(v:string|null)=>v?new Date(v).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"Time to be announced";
const statusTone=(s:string)=>["active","live"].includes(s)?"text-[var(--color-success)] bg-[color:color-mix(in_srgb,var(--color-success)_10%,transparent)]":s==="draft"||s==="scheduled"?"text-[var(--color-muted)] bg-[var(--color-surface-secondary)]":["archived","completed"].includes(s)?"text-[var(--color-muted)] bg-[var(--color-surface-secondary)]":"text-[var(--color-warning)] bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)]";
const scopes=(path:string,id:string)=>id==="all"?path:path+"?tournament="+encodeURIComponent(id);
function Status({value}:{value:string}){return <span className={"inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize "+statusTone(value)}>{statusText(value)}</span>;}
function Metric({label,value,icon:Icon,to,detail,tone="primary"}:{label:string;value:string;icon:LucideIcon;to:string;detail:string;tone?:string}){
  const ink=tone==="success"?"var(--color-success)":tone==="warning"?"var(--color-warning)":"var(--color-primary-ink)";
  return <Link to={to} className={panel+" "+interactive+" group flex min-w-0 flex-col p-4 sm:p-5"} aria-label={label+": "+value+", "+detail}>
    <div className="flex items-center justify-between gap-1"><span className="flex h-9 w-9 items-center justify-center rounded-xl sm:h-10 sm:w-10" style={{background:`color-mix(in srgb, ${ink} 12%, transparent)`,color:ink}}><Icon size={19}/></span><ArrowUpRight size={16} className="text-[var(--color-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"/></div>
    <p className="mt-4 min-h-9 text-xs font-medium leading-snug text-[var(--color-muted)] sm:min-h-0 sm:text-sm">{label}</p><p className="mt-1 font-heading text-2xl font-bold tabular-nums text-[var(--color-heading)] sm:text-[1.85rem]">{value}</p><p className="mt-2 text-xs font-medium text-[var(--color-primary-ink)]">{detail}</p>
  </Link>;
}
function SectionHeader({title,link,label,icon:Icon}:{title:string;link:string;label:string;icon:LucideIcon}){return <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-4 sm:px-5"><h2 className="flex items-center gap-2 font-heading text-base font-semibold text-[var(--color-heading)]"><Icon size={18} className="shrink-0 text-[var(--color-primary-ink)]"/>{title}</h2><Link to={link} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-primary-ink)] hover:underline">{label}<ArrowRight size={14}/></Link></div>;}
function TeamLabel({team}:{team:OverviewMatch["home"]}){return <span className="flex min-w-0 items-center gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--color-surface-secondary)]">{team?.logo_url?<img src={team.logo_url} alt="" loading="lazy" className="h-full w-full object-contain"/>:<ShieldHalf size={15} className="text-[var(--color-muted)]"/>}</span><span className="truncate text-sm font-semibold text-[var(--color-heading)]">{team?.name??"TBD"}</span></span>}
function MatchItem({m,tournament}:{m:OverviewMatch;tournament?:TournamentOption}) {
  const {allowed}=useScoringPermission(m.status==="completed"?undefined:m.tournament_id);
  const target=m.status==="completed"?"/live/"+m.id:allowed?"/dashboard/live-scores/"+m.id:"/dashboard/live-scores?tournament="+m.tournament_id;
  return <Link to={target} className="group block border-b border-[var(--color-border)] px-4 py-4 last:border-b-0 hover:bg-[var(--color-surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] sm:px-5">
    <div className="mb-3 flex items-center justify-between gap-2"><span className="truncate text-xs text-[var(--color-muted)]">{tournament?.name??"Tournament"}</span><Status value={m.status}/></div>
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><TeamLabel team={m.home}/><span className="rounded-lg bg-[var(--color-surface-secondary)] px-2.5 py-1.5 text-center font-mono text-sm font-bold tabular-nums text-[var(--color-heading)]">{m.status==="scheduled"?"VS":m.home_score+" – "+m.away_score}</span><TeamLabel team={m.away}/></div>
    <div className="mt-3 flex items-center justify-between gap-2 text-xs"><span className="text-[var(--color-muted)]">{m.status==="completed"?when(m.ended_at):when(m.scheduled_at)}</span><span className="flex items-center gap-1 font-semibold text-[var(--color-primary-ink)]">{m.status==="completed"?"View result":allowed?"Control match":"Match overview"}<ChevronRight size={14}/></span></div>
  </Link>;
}
function Empty({text,to,label}:{text:string;to:string;label:string}){return <div className="px-5 py-7 text-center"><p className="text-sm text-[var(--color-muted)]">{text}</p><Link to={to} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-ink)] hover:underline">{label}<ArrowRight size={14}/></Link></div>;}

export default function DashboardHomePage() {
  const {profile,roleName}=useAuth();
  const {tournaments,isLoading:loadingTournaments,error:tournamentError,refresh:refreshTournaments}=useOrganizerTournaments();
  const [focus,setFocus]=useState("all");
  const selected=tournaments.some(t=>t.id===focus)?focus:"all";
  const scoped=selected==="all"?tournaments:tournaments.filter(t=>t.id===selected);
  const {data,loading,error,refresh}=useDashboardOverview(scoped,loadingTournaments);
  const lookup=new Map(tournaments.map(t=>[t.id,t]));
  const active=scoped.filter(t=>["active","expiring"].includes(t.status)&&rentalOpen(t));
  const rental=active.filter(t=>t.subscription_id&&t.rental_ends_at);
  const expiry=[...rental].sort((a,b)=>Date.parse(a.rental_ends_at!)-Date.parse(b.rental_ends_at!))[0];
  const days=expiry?Math.max(0,Math.ceil((Date.parse(expiry.rental_ends_at!)-Date.now())/86400000)):null;
  const link=(p:string)=>scopes(p,selected);
  const filterLink=(p:string,key:string,value:string)=>link(p)+(selected==="all"?"?":"&")+key+"="+value;
  const count=(n:number|undefined)=>n===undefined?"—":format(n);
  const metrics=[
    {label:"Active tournaments",value:count(tournamentError?undefined:active.length),icon:Trophy,to:filterLink("/dashboard/tournaments","status","active"),detail:"Manage tournaments"},
    {label:"Live / in play",value:count(data?.live),icon:Radio,to:filterLink("/dashboard/live-scores","matchStatus","live"),detail:"Open control room",tone:"success"},
    {label:"Upcoming matches",value:count(data?.upcoming),icon:CalendarDays,to:filterLink("/dashboard/matches","matchStatus","scheduled"),detail:"View matches"},
    {label:"Completed matches",value:count(data?.completed),icon:CheckCircle2,to:link("/dashboard/results"),detail:"View results"},
    {label:"Teams",value:count(data?.teams),icon:ShieldHalf,to:link("/dashboard/teams"),detail:"Manage teams"},
    {label:"Players",value:count(data?.players),icon:Users,to:link("/dashboard/players"),detail:"Manage players"},
    {label:"Active rentals",value:count(tournamentError?undefined:rental.length),icon:CreditCard,to:"/dashboard/subscription",detail:"Manage rentals",tone:"success"},
    {label:"Nearest rental expiry",value:days===null?"—":format(days)+"d",icon:Clock,to:"/dashboard/subscription",detail:expiry?"View rental":"View rental plans",tone:days!==null&&days<=7?"warning":"primary"},
  ];
  const shortcuts=[
    {label:"Fixtures",sub:"Schedule rounds",icon:CalendarDays,to:link("/dashboard/fixtures")},
    {label:"Points table",sub:"League standings",icon:BarChart3,to:link("/dashboard/points-table")},
    {label:"Website builder",sub:"Customize your site",icon:Globe2,to:link("/dashboard/website")},
    {label:"Analytics",sub:"Website traffic",icon:Activity,to:link("/dashboard/analytics")},
  ];
  return <div className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-6 xl:p-8">
    <title>Organizer Dashboard · Scorio</title>
    <header className={panel+" relative overflow-hidden px-5 py-6 sm:px-7 sm:py-8"} style={{background:"linear-gradient(115deg,color-mix(in srgb,var(--color-primary) 9%,var(--color-surface)),var(--color-surface) 70%)"}}>
      <div className="flex flex-wrap items-center justify-between gap-5"><div className="min-w-0"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary-ink)]">Organizer dashboard</p><h1 className="font-heading text-2xl font-bold text-[var(--color-heading)] sm:text-3xl">Welcome back{profile?.full_name?", "+profile.full_name.split(" ")[0]:""}</h1><p className="mt-2 text-sm text-[var(--color-muted)]">Manage your competitions, match scores and tournament websites.</p></div><div className="flex flex-wrap gap-2"><Link to={link("/dashboard/live-scores")} className={secondary}><Radio size={17}/> Live scores</Link>{roleName==="organizer"&&<Link to="/dashboard/tournaments/new" className={primary}><Plus size={17}/> Create tournament</Link>}</div></div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4"><label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-medium text-[var(--color-muted)]">Showing <select aria-label="Dashboard tournament" value={selected} onChange={e=>setFocus(e.target.value)} className="max-w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium text-[var(--color-heading)]"><option value="all">All tournaments</option>{tournaments.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button onClick={()=>{refreshTournaments();refresh();}} disabled={loading} className={secondary+" text-xs disabled:opacity-60"}><RefreshCw size={14} className={loading?"animate-spin":""}/> Refresh overview</button></div>
    </header>
    {(error||tournamentError)&&<div role="alert" className="rounded-lg border border-[var(--color-danger)] p-3 text-sm text-[var(--color-danger)]">Unable to load all dashboard data. {error??tournamentError} <button onClick={()=>{refreshTournaments();refresh();}} className="ml-1 font-semibold underline">Retry</button></div>}
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{loading?Array.from({length:8},(_,i)=><StatCardSkeleton key={i}/>):metrics.map(m=><Metric key={m.label} {...m}/>)}</div>
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">{shortcuts.map(({label,sub,icon:Icon,to})=><Link to={to} key={label} className={panel+" "+interactive+" flex items-center gap-3 p-3 sm:p-4"}><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-secondary)] text-[var(--color-primary-ink)]"><Icon size={18}/></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[var(--color-heading)]">{label}</p><p className="text-xs text-[var(--color-muted)]">{sub}</p></div><ChevronRight size={16} className="hidden shrink-0 text-[var(--color-muted)] sm:block"/></Link>)}</section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className={panel+" min-w-0 overflow-hidden"}><SectionHeader title="Live match centre" icon={Radio} link={link("/dashboard/live-scores")} label="All live scores"/>{loading?<PageLoader label="Loading live matches..."/>:data?.inPlay.length?data.inPlay.map(m=><MatchItem key={m.id} m={m} tournament={lookup.get(m.tournament_id)}/>):<Empty text={error&&!data?"Live match data is unavailable.":"No matches in play."} to={link("/dashboard/live-scores")} label="Open scoring"/>}</section>
      <section className={panel+" min-w-0 overflow-hidden"}><SectionHeader title="Upcoming matches" icon={CalendarDays} link={link("/dashboard/matches")} label="All matches"/>{loading?<PageLoader label="Loading matches..."/>:data?.next.length?data.next.map(m=><MatchItem key={m.id} m={m} tournament={lookup.get(m.tournament_id)}/>):<Empty text={error&&!data?"Upcoming match data is unavailable.":"No upcoming matches."} to={link("/dashboard/matches")} label="Schedule a match"/>}</section>
    </div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className={panel+" min-w-0 overflow-hidden"}><SectionHeader title="Your tournaments" icon={Trophy} link="/dashboard/tournaments" label="View all"/>{loadingTournaments?<PageLoader/>:scoped.length?scoped.slice(0,5).map(t=><article key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-4 last:border-0 sm:px-5"><Link to={"/dashboard/tournaments/"+t.id} className="group flex min-w-0 flex-1 items-center gap-3 hover:text-[var(--color-primary-ink)]"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--color-surface-secondary)] text-[var(--color-primary-ink)]">{t.logo_url?<img src={t.logo_url} alt="" className="h-full w-full object-contain"/>:<Trophy size={20}/>}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-[var(--color-heading)] group-hover:text-[var(--color-primary-ink)]">{t.name}</p><p className="text-xs capitalize text-[var(--color-muted)]">{t.sport}</p></div><Status value={t.status}/></Link><Link to={"/dashboard/tournaments/"+t.id} aria-label={"Open "+t.name} className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]"><ChevronRight size={18}/></Link></article>):<Empty text={tournamentError?"Tournament data unavailable.":"You have no tournaments yet."} to={roleName==="organizer"?"/dashboard/tournaments/new":"/dashboard/tournaments"} label={roleName==="organizer"?"Create tournament":"View tournaments"}/>}</section>
      <section className={panel+" min-w-0 overflow-hidden"}><SectionHeader title="Recent results" icon={CheckCircle2} link={link("/dashboard/results")} label="All results"/>{loading?<PageLoader/>:data?.results.length?data.results.map(m=><MatchItem key={m.id} m={m} tournament={lookup.get(m.tournament_id)}/>):<Empty text={error&&!data?"Results data is unavailable.":"Completed matches will appear here."} to={link("/dashboard/results")} label="Open results"/>}</section>
    </div>
    <section className={panel+" flex flex-wrap items-center justify-between gap-4 p-5"}>
      <div className="flex min-w-0 items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-surface-secondary)] text-[var(--color-primary-ink)]"><CreditCard size={21}/></div><div className="min-w-0"><h2 className="font-heading text-base font-semibold text-[var(--color-heading)]">Rental management</h2><p className="mt-1 text-xs text-[var(--color-muted)]">{expiry?expiry.name+" · expires "+when(expiry.rental_ends_at):"Track activation, contract dates and renewals."}</p></div></div><div className="flex gap-2"><Link to="/dashboard/subscription" className={secondary}>My rentals<ArrowRight size={14}/></Link>{roleName==="organizer"&&<Link to={link("/dashboard/subscription/enquire")} className={primary}>Rent or renew</Link>}</div>
    </section>
  </div>;
}
