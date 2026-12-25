import {loadCricketStats} from "../../features/live/cricket/tournamentStats";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import { TournamentSelector } from "../../features/organizer/components/TournamentSelector";
import { useOrganizerTournaments } from "../../features/organizer/hooks/useOrganizerTournaments";
import { TextField, SelectField } from "../../features/admin/components/FormField";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import { getStreamEmbedUrl } from "../../features/live/components/StreamEmbed";

const card = "rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5";
const button = "rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-on-primary)] disabled:opacity-50";
const secondary = "rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm disabled:opacity-50";
function Shell({title, description, selector, children}: {title:string;description:string;selector?:ReactNode;children:ReactNode}) {
  return <div className="space-y-5 p-6"><title>{title} · Scorio</title><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-heading text-xl font-bold text-[var(--color-heading)]">{title}</h1><p className="text-sm text-[var(--color-muted)]">{description}</p></div>{selector}</header>{children}</div>;
}
function ErrorMessage({message}: {message:string}) { return message ? <p role="alert" className="text-sm text-[var(--color-danger)]">{message}</p> : null; }
function Picker({state}: {state:ReturnType<typeof useOrganizerTournaments>}) {return <TournamentSelector tournaments={state.tournaments} selectedId={state.selectedId} onChange={state.setSelectedId}/>;}
function NoTournament(){return <p className={card}>Create a tournament first.</p>;}
type Stats = {total_views:number;unique_sessions:number;by_device:Record<string,number>;top_pages:{path:string;cnt:number}[]};
export function OrganizerAnalyticsPage(){
  const state=useOrganizerTournaments();
  const [stats,setStats]=useState<Stats|null>(null);
  const [days,setDays]=useState("30");
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!state.selectedId)return;
    let active=true;setStats(null);setError("");
    supabase.rpc("get_page_view_stats",{p_tournament_id:state.selectedId,p_days:Number(days)}).then(({data,error})=>{if(active){if(error)setError(error.message);else setStats(data as Stats);}});
    return()=>{active=false;};
  },[state.selectedId,days]);
  return <Shell title="Analytics" description="Public tournament website traffic." selector={<Picker state={state}/>}>
    {state.isLoading?<PageLoader/>:!state.selectedId?<NoTournament/>:<>
      <SelectField label="Period" value={days} onChange={setDays} options={[{value:"7",label:"Last 7 days"},{value:"30",label:"Last 30 days"},{value:"90",label:"Last 90 days"}]}/>
      <ErrorMessage message={error}/>
      {stats?<><div className="grid gap-4 sm:grid-cols-2">{[["Page views",stats.total_views],["Browser sessions",stats.unique_sessions]].map(([label,value])=><div key={label} className={card}><p className="text-sm text-[var(--color-muted)]">{label}</p><p className="mt-2 font-heading text-3xl font-bold">{Number(value).toLocaleString()}</p></div>)}</div>
      <div className="grid gap-4 lg:grid-cols-2"><section className={card}><h2 className="mb-3 font-semibold">Top pages</h2>{stats.top_pages.length?stats.top_pages.map(p=><div key={p.path} className="flex justify-between gap-3 border-b border-[var(--color-border)] py-2 text-sm"><span className="break-all">{p.path}</span><span>{p.cnt}</span></div>):<p className="text-sm text-[var(--color-muted)]">No traffic recorded yet.</p>}</section><section className={card}><h2 className="mb-3 font-semibold">Devices</h2>{Object.entries(stats.by_device).map(([device,count])=><div key={device} className="flex justify-between py-2 text-sm capitalize"><span>{device}</span><span>{count}</span></div>)}{!Object.keys(stats.by_device).length&&<p className="text-sm text-[var(--color-muted)]">No device data yet.</p>}</section></div>
      <p className="text-xs text-[var(--color-muted)]">Sessions are anonymous browser sessions, not a count of individual people. Tracking begins with this release.</p></>:!error&&<PageLoader/>}
    </>}
  </Shell>;
}

type Notice={id:string;title:string;body:string|null;is_read:boolean;created_at:string};
export function OrganizerNotificationsPage(){
  const {profile}=useAuth();
  const [rows,setRows]=useState<Notice[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    if(!profile)return;
    let active=true;setLoading(true);setError("");
    supabase.from("notifications").select("id,title,body,is_read,created_at").eq("profile_id",profile.id).order("created_at",{ascending:false}).range(0,49).then(({data,error})=>{if(active){setLoading(false);if(error)setError(error.message);else{setRows(data??[]);setHasMore((data??[]).length===50);}}});
    const timer=window.setInterval(()=>setRefresh(n=>n+1),20000);return()=>{active=false;clearInterval(timer);};
  },[profile?.id,refresh]);
  async function more(){if(!profile)return;setLoadingMore(true);const {data,error}=await supabase.from("notifications").select("id,title,body,is_read,created_at").eq("profile_id",profile.id).order("created_at",{ascending:false}).range(rows.length,rows.length+49);setLoadingMore(false);if(error)setError(error.message);else{setRows(old=>[...old,...(data??[])]);setHasMore((data??[]).length===50);}}
  async function mark(id?:string){if(!profile)return;setBusy(true);setError("");let q=supabase.from("notifications").update({is_read:true}).eq("profile_id",profile.id);if(id)q=q.eq("id",id);const {error}=await q;setBusy(false);if(error)setError(error.message);else setRows(old=>old.map(r=>!id||id===r.id?{...r,is_read:true}:r));}
  return <Shell title="Notifications" description="Updates and messages sent to your account."><div className="flex gap-2"><button className={secondary} onClick={()=>setRefresh(n=>n+1)}>Refresh</button><button className={button} disabled={busy||!rows.some(r=>!r.is_read)} onClick={()=>mark()}>Mark all read</button></div><ErrorMessage message={error}/>{loading?<PageLoader/>:<div className={card}>{rows.length?rows.map(row=><article key={row.id} className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] py-3 last:border-0"><div><p className={row.is_read?"font-medium":"font-bold"}>{row.title}</p>{row.body&&<p className="mt-1 text-sm text-[var(--color-muted)]">{row.body}</p>}<p className="mt-1 text-xs text-[var(--color-muted)]">{new Date(row.created_at).toLocaleString()}</p></div>{!row.is_read&&<button className={secondary} disabled={busy} onClick={()=>mark(row.id)}>Mark read</button>}</article>):<p className="text-sm text-[var(--color-muted)]">No notifications yet.</p>}{hasMore&&<button className={secondary+" mt-3"} onClick={more} disabled={loadingMore}>Load more</button>}</div>}</Shell>;
}

type Stream={id:string;title:string;stream_url:string;provider:string;match_id:string|null;is_active:boolean};
type MatchOption={id:string;home:{name:string}|null;away:{name:string}|null};
export function OrganizerStreamingPage(){
  const state=useOrganizerTournaments();
  const [rows,setRows]=useState<Stream[]>([]);
  const [matches,setMatches]=useState<MatchOption[]>([]);
  const [form,setForm]=useState({title:"",stream_url:"",provider:"youtube",match_id:""});
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    if(!state.selectedId)return;let active=true;setLoading(true);setError("");setRows([]);setMatches([]);setForm(f=>({...f,match_id:""}));
    Promise.all([supabase.from("live_streams").select("id,title,stream_url,provider,match_id,is_active").eq("tournament_id",state.selectedId).order("created_at",{ascending:false}),supabase.from("matches").select("id,home:teams!matches_home_team_id_fkey(name),away:teams!matches_away_team_id_fkey(name)").eq("tournament_id",state.selectedId).order("scheduled_at",{ascending:false})]).then(([s,m])=>{if(active){setLoading(false);if(s.error||m.error)setError((s.error||m.error)!.message);else{setRows(s.data??[]);setMatches((m.data??[]) as unknown as MatchOption[]);}}});
    return()=>{active=false;};
  },[state.selectedId,refresh]);
  async function change(action:()=>PromiseLike<{error:{message:string}|null}>){setBusy(true);setError("");try{const {error}=await action();if(error)throw error;setRefresh(n=>n+1);}catch(e){setError((e as Error).message||"Unable to save stream.");}finally{setBusy(false);}}
  function add(){if(!form.title.trim()||!getStreamEmbedUrl(form.stream_url,form.provider)){setError("Enter a title and a valid HTTPS stream URL for the selected provider.");return;}void change(async()=>{const res=await supabase.from("live_streams").insert({...form,title:form.title.trim(),match_id:form.match_id||null,tournament_id:state.selectedId,is_active:false});if(!res.error)setForm({title:"",stream_url:"",provider:"youtube",match_id:""});return res;});}
  return <Shell title="Live streaming" description="Manage live video links for your tournament and matches." selector={<Picker state={state}/>}>
    <ErrorMessage message={error}/>{state.isLoading||loading&&state.selectedId?<PageLoader/>:!state.selectedId?<NoTournament/>:<>
      <div className={card+" space-y-3"}><h2 className="font-semibold">Add a stream</h2><div className="grid gap-3 sm:grid-cols-2"><TextField label="Title" value={form.title} onChange={v=>setForm(f=>({...f,title:v}))}/><SelectField label="Provider" value={form.provider} onChange={v=>setForm(f=>({...f,provider:v}))} options={[{value:"youtube",label:"YouTube"},{value:"vimeo",label:"Vimeo"},{value:"custom",label:"Custom HTTPS embed"}]}/><TextField label="Stream URL" value={form.stream_url} onChange={v=>setForm(f=>({...f,stream_url:v}))}/><SelectField label="Match" value={form.match_id} onChange={v=>setForm(f=>({...f,match_id:v}))} options={[{value:"",label:"Tournament homepage"},...matches.map(m=>({value:m.id,label:`${m.home?.name??"TBD"} vs ${m.away?.name??"TBD"}`}))]}/></div><button className={button} disabled={busy} onClick={add}>Add stream</button><p className="text-xs text-[var(--color-muted)]">Enable Show live stream in Website Settings to display active streams on the homepage. External providers must allow embedding.</p></div>
      <div className={card}><h2 className="mb-3 font-semibold">Streams</h2>{rows.length?rows.map(r=><article key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] py-3 last:border-0"><div className="min-w-0"><p className="font-medium">{r.title}</p><p className="text-xs text-[var(--color-muted)]">{r.provider} · {r.is_active?"Active":"Inactive"}</p></div><div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>change(()=>supabase.from("live_streams").update(r.is_active?{is_active:false,ended_at:new Date().toISOString()}:{is_active:true,started_at:new Date().toISOString(),ended_at:null}).eq("id",r.id).eq("tournament_id",state.selectedId))}>{r.is_active?"Stop":"Activate"}</button><button className={secondary} disabled={busy} onClick={()=>{if(window.confirm("Remove this stream?"))void change(()=>supabase.from("live_streams").delete().eq("id",r.id).eq("tournament_id",state.selectedId));}}>Remove</button></div></article>):<p className="text-sm text-[var(--color-muted)]">No streams configured.</p>}</div>
    </>}
  </Shell>;
}

type StatRow={stat_key:string;stat_value:number;players:{id:string;full_name:string};match_events:{undone:boolean}|null};
export function OrganizerStatisticsPage(){
  const state=useOrganizerTournaments();
  const [rows,setRows]=useState<{player:string;stat:string;total:number}[]>([]);
  const [error,setError]=useState(""),[loading,setLoading]=useState(true);
  useEffect(()=>{
    if(!state.selectedId)return;
    let active=true;setLoading(true);setError("");setRows([]);
    async function load(){
      const totals=new Map<string,{player:string;stat:string;total:number}>();
      for(let offset=0;;offset+=500){
        const {data,error}=await supabase.from("player_statistics").select("stat_key,stat_value,players!player_statistics_player_id_fkey!inner(id,full_name,teams!players_team_id_fkey!inner(tournament_id)),match_events!source_event_id(undone)").eq("players.teams.tournament_id",state.selectedId).order("id").range(offset,offset+499);
        if(!active)return;
        if(error)throw error;
        for(const r of (data??[]) as unknown as StatRow[]){if(r.match_events?.undone)continue;const key=r.players.id+":"+r.stat_key;const old=totals.get(key);totals.set(key,{player:r.players.full_name,stat:r.stat_key,total:(old?.total??0)+Number(r.stat_value)});}
        if((data??[]).length<500)break;
      }
      if(state.tournaments.find(t=>t.id===state.selectedId)?.sport.toLowerCase()==="cricket"){
        for(const r of await loadCricketStats(state.selectedId)){const key=r.players.id+":"+r.stat_key;const old=totals.get(key);totals.set(key,{player:r.players.full_name,stat:r.stat_key,total:(old?.total??0)+r.stat_value});}
      }
      if(active)setRows([...totals.values()].sort((a,b)=>a.stat.localeCompare(b.stat)||b.total-a.total));
    }
    const refresh=()=>load().catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    void refresh();const timer=window.setInterval(refresh,20000);
    return()=>{active=false;window.clearInterval(timer);};
  },[state.selectedId]);
  return <Shell title="Statistics" description="Player statistics recorded during tournament matches." selector={<Picker state={state}/>}>
    <ErrorMessage message={error}/>{state.isLoading||loading&&state.selectedId?<PageLoader/>:!state.selectedId?<NoTournament/>:<div className={card+" overflow-x-auto"}>{rows.length?<table className="w-full text-left text-sm"><thead><tr className="border-b border-[var(--color-border)]"><th className="p-2">Player</th><th className="p-2">Statistic</th><th className="p-2 text-right">Total</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i} className="border-b border-[var(--color-border)]"><td className="p-2">{r.player}</td><td className="p-2 capitalize">{r.stat.replaceAll("_"," ")}</td><td className="p-2 text-right">{r.total}</td></tr>)}</tbody></table>:<p className="text-sm text-[var(--color-muted)]">No player statistics recorded yet.</p>}</div>}
  </Shell>;
}
