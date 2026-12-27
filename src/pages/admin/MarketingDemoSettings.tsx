import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { DEFAULT_DEMO, parseDemo, parseDemoPreview, tournamentSlugFromLink, lookupPublicDemoTournament, type DemoConfig, type DemoPreview, type PublicDemoTournament } from "../../features/marketing/hooks/marketingDemo";
import { getBaseUrl, getTournamentUrl } from "../../lib/publicUrls";
const input="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 text-sm";
export default function MarketingDemoSettings(){
 const [draft,setDraft]=useState<DemoConfig>(DEFAULT_DEMO),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [preview,setPreview]=useState<DemoPreview>({slug:"",label:"",embed:true}),[published,setPublished]=useState<DemoPreview>({slug:"",label:"",embed:true});
 const [source,setSource]=useState<"sample"|"tournament">("sample"),[link,setLink]=useState(""),[options,setOptions]=useState<PublicDemoTournament[]>([]),[listError,setListError]=useState("");
 const origins=[window.location.origin,new URL(getBaseUrl(),window.location.origin).origin];
 const readSlug=tournamentSlugFromLink(link,origins);
 useEffect(()=>{let alive=true;async function load(){
   const {data,error}=await supabase.from("system_settings").select("value").eq("key","marketing_demo").single();
   if(!alive)return;if(error){setMessage(error.message);return;}
   const config=parseDemo(data.value), p=parseDemoPreview(config.preview);
   setDraft(config);setPreview(p);setPublished(p);setSource(p.slug?"tournament":"sample");setLink(p.slug?getTournamentUrl(p.slug):"");setReady(true);
   const {data:rows,error:listFailure}=await supabase.from("tournaments").select("id,name,slug,season,status").eq("is_public",true).is("deleted_at",null).in("status",["active","expiring","archived"]).order("name");
   if(!alive)return;if(listFailure){setListError("Unable to list tournaments. Paste a public URL instead.");return;}
   setOptions(rows??[]);
 }void load();return()=>{alive=false;};},[]);
 async function save(e:React.FormEvent){e.preventDefault();
   if(parseDemo(draft)!==draft&&draft!==DEFAULT_DEMO){setMessage("Complete all fields and choose different clubs for each match.");return;}
   if(source==="tournament"&&!readSlug){setMessage("Choose a tournament or enter its public Scorio tournament URL.");return;}
   setBusy(true);setMessage("");
   try{
     if(source==="tournament"&&!(await lookupPublicDemoTournament(readSlug!)))throw new Error("This tournament is not publicly available. Choose an active public rental or a public archive.");
     const next={...preview,slug:source==="tournament"?readSlug!:"",label:preview.label.trim()};
     const value={...draft,preview:next};
     const {error,data}=await supabase.from("system_settings").update({value}).eq("key","marketing_demo").select("key").single();
     if(error||!data)throw new Error(error?.message||"Unable to save");
     setPublished(next);setPreview(next);setDraft(value);window.dispatchEvent(new Event("scorio-settings-updated"));setMessage("Demo settings published. Visitors will receive the change automatically.");
   }catch(err){setMessage(err instanceof Error?err.message:"Unable to verify or save demo settings.");}finally{setBusy(false);}
 }
 return <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-bold">Marketing tournament demo</h2><p className="text-xs text-[var(--color-muted)]">Choose the interactive marketing demo and edit the separate hero sample.</p></div><a href={published.slug?"/tournament/"+encodeURIComponent(published.slug):"/demo/tournament"} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[var(--color-primary-ink)]">Open demo ↗</a></div>
 <form className="mt-4 space-y-5" onSubmit={save}><fieldset disabled={!ready||busy} className="space-y-5"><div className="space-y-4 rounded-xl border border-[var(--color-border)] p-4">
 <h3 className="font-semibold">Public demo website</h3>
 <label className="block space-y-1 text-sm"><span>Demo source</span><select className={input} value={source} onChange={e=>setSource(e.target.value as "sample"|"tournament")}><option value="sample">Built-in sample (ISL)</option><option value="tournament">Existing tournament website</option></select></label>
 {source==="tournament"&&<><label className="block space-y-1 text-sm"><span>Select tournament</span><select className={input} value={options.some(t=>t.slug===readSlug)?readSlug!:""} onChange={e=>setLink(e.target.value?getTournamentUrl(e.target.value):"")}><option value="">Choose a tournament</option>{options.map(t=><option key={t.id} value={t.slug}>{t.name} {t.season?("· "+t.season):""} · {t.status}</option>)}</select></label>
 {listError&&<p className="text-xs text-[var(--color-muted)]">{listError}</p>}
 <label className="block space-y-1 text-sm"><span>Or paste public tournament URL</span><input className={input} type="text" placeholder={getTournamentUrl("your-tournament")} value={link} onChange={e=>setLink(e.target.value)}/></label>
 <p className="text-xs text-[var(--color-muted)]">Only publicly accessible tournaments and published read-only archives can be used. A private or unavailable tournament cannot be published as a demo.</p>
 {readSlug&&<a href={"/tournament/"+encodeURIComponent(readSlug)} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm font-semibold text-[var(--color-primary-ink)]">Preview selected website ↗</a>}</>}
 <label className="block space-y-1 text-sm"><span>Preview title (optional)</span><input className={input} maxLength={80} placeholder="Use tournament name automatically" value={preview.label} onChange={e=>setPreview(p=>({...p,label:e.target.value}))}/></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={preview.embed} onChange={e=>setPreview(p=>({...p,embed:e.target.checked}))}/> Show interactive desktop, tablet and mobile preview</label>
 <p className="text-xs text-[var(--color-muted)]">Turn off the preview to keep only the open-demo button. Hero sample settings below remain independent.</p>
 <p className="text-xs text-[var(--color-muted)]">Currently published: {published.slug?"/tournament/"+published.slug:"Built-in sample"}</p>
 </div><h3 className="font-semibold">Hero & built-in sample</h3><div className="grid gap-3 sm:grid-cols-2">{(["title","shortTitle","season","subtitle"] as const).map((key,i)=><label key={key} className="space-y-1 text-sm"><span>{["League name","Short name","Season","Subtitle"][i]}</span><input className={input} maxLength={key==="subtitle"?160:60} required value={draft[key]} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}/></label>)}</div>
 <h3 className="font-semibold">Teams & standings</h3><div className="grid gap-3 sm:grid-cols-2">{draft.clubs.map((club,i)=><div key={i} className="space-y-2 rounded-xl border border-[var(--color-border)] p-3"><label className="block text-xs">Team name<input required maxLength={60} className={input} value={club.name} onChange={e=>setDraft(d=>({...d,clubs:d.clubs.map((c,j)=>j===i?{...c,name:e.target.value}:c)}))}/></label><div className="grid grid-cols-2 gap-2"><label className="text-xs">Abbreviation<input required maxLength={8} className={input} value={club.short} onChange={e=>setDraft(d=>({...d,clubs:d.clubs.map((c,j)=>j===i?{...c,short:e.target.value}:c)}))}/></label><label className="text-xs">Colour<input type="color" className={input+" h-10"} value={club.color} onChange={e=>setDraft(d=>({...d,clubs:d.clubs.map((c,j)=>j===i?{...c,color:e.target.value}:c)}))}/></label>{(["played","points"] as const).map(k=><label key={k} className="text-xs capitalize">{k}<input required type="number" min={0} max={999} className={input} value={draft.standings[i][k]} onChange={e=>setDraft(d=>({...d,standings:d.standings.map((s,j)=>j===i?{...s,[k]:Number(e.target.value)}:s)}))}/></label>)}</div></div>)}</div>
 <h3 className="font-semibold">Featured match & fixtures</h3><div className="grid gap-3 sm:grid-cols-3">{draft.matches.map((m,i)=><div key={i} className="space-y-2 rounded-xl border border-[var(--color-border)] p-3"><b className="text-sm">{i===0?"Featured match":`Fixture ${i}`}</b>{(["home","away"] as const).map(k=><label key={k} className="block text-xs capitalize">{k}<select className={input} value={m[k]} onChange={e=>setDraft(d=>({...d,matches:d.matches.map((v,j)=>j===i?{...v,[k]:Number(e.target.value)}:v)}))}>{draft.clubs.map((c,j)=><option key={j} value={j}>{c.name}</option>)}</select></label>)}{(["score","detail"] as const).map(k=><label key={k} className="block text-xs capitalize">{k}<input required maxLength={60} className={input} value={m[k]} onChange={e=>setDraft(d=>({...d,matches:d.matches.map((v,j)=>j===i?{...v,[k]:e.target.value}:v)}))}/></label>)}</div>)}</div>
 <button className="rounded-lg bg-[var(--color-primary)] px-4 py-2 font-semibold text-[var(--color-on-primary)] disabled:opacity-50" disabled={!ready||busy}>{busy?"Saving…":"Save demo settings"}</button></fieldset>{message&&<p role="status" className="text-sm">{message}</p>}</form></section>
}
