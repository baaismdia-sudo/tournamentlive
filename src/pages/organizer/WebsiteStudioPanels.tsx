import { useState } from "react";
import { Link } from "react-router-dom";
import { Upload, Image as ImageIcon, ArrowUpRight, ChevronUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { TextField, TextAreaField, CheckboxField } from "../../features/admin/components/FormField";
import { getStudio, getStudioNav, PUBLIC_PAGES, safeImageUrl, type StudioOptions } from "../../features/publicSite/design";
import type { SiteTheme } from "../../features/publicSite/hooks/useTournamentSite";
import { getErrorMessage } from "../../lib/errors";

export type StudioTab="branding"|"identity"|"sections"|"pages"|"navigation"|"header"|"footer"|"content"|"themes"|"seo"|"history";
type AssetProps={tournamentId:string;ownerId:string;userId:string;onBusy:(busy:boolean)=>void;onError:(message:string)=>void};
export function StudioImageField({label,value,onChange,asset}: {label:string;value:string;onChange:(url:string)=>void;asset:AssetProps}) {
  const [busy,setBusy]=useState(false);
  const upload=async(file?:File)=>{
    if(!file||busy)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024){asset.onError("Choose a JPG, PNG or WebP image up to 10 MB.");return;}
    setBusy(true);asset.onBusy(true);
    try {
      const permission=await supabase.rpc("can_manage_tournament",{p_tournament_id:asset.tournamentId});
      if(permission.error||permission.data!==true)throw new Error("This tournament cannot be edited.");
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext("2d");if(!ctx){bitmap.close();throw new Error("Image processing unavailable.");}
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.86));if(!blob||blob.type!=="image/webp")throw new Error("Image conversion failed.");
      const path=`${asset.ownerId}/studio/${asset.tournamentId}/${crypto.randomUUID()}.webp`;
      const bucket=supabase.storage.from("public-files");
      const res=await bucket.upload(path,blob,{contentType:"image/webp",upsert:false});if(res.error)throw res.error;
      const url=bucket.getPublicUrl(path).data.publicUrl;
      onChange(url);
      const record=await supabase.from("media_library").insert({organizer_id:asset.ownerId,uploaded_by:asset.userId,file_url:url,file_type:"image",file_size_bytes:blob.size,folder:"Images"});
      if(record.error)asset.onError("Image uploaded and selected, but the media library entry could not be added.");
    }catch(err){asset.onError(getErrorMessage(err));}finally{setBusy(false);asset.onBusy(false);}
  };
  return <div className="space-y-2">
    <label className="block text-sm font-medium">{label}</label>
    <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-3">
      {safeImageUrl(value)?<img src={safeImageUrl(value)} alt={label} className="h-14 w-20 rounded-lg object-contain" onError={e=>e.currentTarget.style.opacity="0"}/>:<div className="grid h-14 w-20 shrink-0 place-items-center rounded-lg border border-dashed border-[var(--color-border)] text-[var(--color-muted)]"><ImageIcon size={23}/></div>}
      <div className="min-w-0 flex-1"><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold"><Upload size={14}/>{busy?"Uploading…":"Upload image"}<input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>{void upload(e.target.files?.[0]);e.target.value="";}}/></label><p className="mt-1 text-[10px] text-[var(--color-muted)]">JPG, PNG, WebP · 10 MB max · public asset</p></div>
      {value&&<button type="button" title="Remove image" aria-label="Remove image" onClick={()=>onChange("")} className="p-2 text-[var(--color-muted)]"><Trash2 size={15}/></button>}
    </div>
    <TextField label="Or paste image URL" value={value} onChange={onChange}/>
  </div>;
}
export function WebsiteStudioPanels({tab,theme,onStudio,asset,selectedId}: {tab:StudioTab;theme:SiteTheme;onStudio:(s:StudioOptions)=>void;asset:AssetProps;selectedId:string}) {
  const studio=getStudio(theme),nav=getStudioNav(theme);
  const [page,setPage]=useState("about");
  const change=<K extends keyof StudioOptions>(key:K,value:StudioOptions[K])=>onStudio({...studio,[key]:value});
  const image=(label:string,key:"logo_url"|"favicon_url"|"share_image_url")=><StudioImageField label={label} value={studio[key]||""} onChange={v=>change(key,v)} asset={asset}/>;
  const move=(i:number,by:number)=>{const next=[...nav];if(i+by<0||i+by>=next.length)return;[next[i],next[i+by]]=[next[i+by],next[i]];change("navigation",next);};
  const panel=(title:string,description:string,children:React.ReactNode)=><section className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"><div><h2 className="font-heading text-base font-bold">{title}</h2><p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">{description}</p></div>{children}</section>;
  const links=(studio.footer_links??[]);
  if(tab==="identity")return panel("Website identity","Override the website logo without changing the tournament record. Use a wide image for social sharing.",<>{image("Website logo","logo_url")}{image("Browser favicon","favicon_url")}{image("Social sharing image","share_image_url")}</>);
  if(tab==="header")return panel("Header & announcement","Choose what visitors see at the top of every page.",<><TextAreaField label="Announcement bar (optional)" value={studio.announcement||""} onChange={v=>change("announcement",v)}/><CheckboxField label="Centre brand" checked={studio.centered===true} onChange={v=>change("centered",v)}/><CheckboxField label="Sticky header" checked={studio.sticky!==false} onChange={v=>change("sticky",v)}/><CheckboxField label="Show search" checked={studio.show_search!==false} onChange={v=>change("show_search",v)}/><CheckboxField label="Show live scores shortcut" checked={studio.show_live!==false} onChange={v=>change("show_live",v)}/></>);
  if(tab==="navigation")return panel("Main navigation","Rename, reorder or hide built-in menu links. Home always remains visible. Custom pages and external menus are managed in Content.",<div className="space-y-2">{nav.map((n,i)=><div key={n.key} className="rounded-xl border border-[var(--color-border)] p-3"><div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold text-[var(--color-muted)]">{PUBLIC_PAGES.find(p=>p[0]===n.key)?.[1]}</span><div className="flex gap-1"><button title="Move up" disabled={i===0} onClick={()=>move(i,-1)} className="p-1 disabled:opacity-30"><ChevronUp size={16}/></button><button title="Move down" disabled={i===nav.length-1} onClick={()=>move(i,1)} className="p-1 disabled:opacity-30"><ChevronDown size={16}/></button></div></div><TextField label="Menu label" value={studio.navigation?.find(x=>x.key===n.key)?.label??n.label} onChange={v=>change("navigation",nav.map(x=>x.key===n.key?{...x,label:v}:x))}/>{n.key!=="home"&&<CheckboxField label="Visible in navigation" checked={n.visible} onChange={v=>change("navigation",nav.map(x=>x.key===n.key?{...x,visible:v}:x))}/>}</div>)}</div>);
  if(tab==="pages")return panel("Page content","Customize titles and introductions on the built-in public pages. Match data and standings stay connected to the tournament.",<><label className="block text-sm font-medium">Select page<select className="mt-2 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2" value={page} onChange={e=>setPage(e.target.value)}>{PUBLIC_PAGES.filter(p=>p[0]!=="home").map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><TextField label="Page heading" value={studio.pages?.[page]?.title||""} onChange={v=>change("pages",{...studio.pages,[page]:{...studio.pages?.[page],title:v}})}/><TextAreaField label="Page introduction" value={studio.pages?.[page]?.intro||""} onChange={v=>change("pages",{...studio.pages,[page]:{...studio.pages?.[page],intro:v}})}/>{page==="about"&&<TextAreaField label="About the tournament" value={studio.about_body||""} onChange={v=>change("about_body",v)}/ >}{page==="contact"&&<TextField label="Contact email" value={studio.contact_email||""} onChange={v=>change("contact_email",v)}/>}</>);
  if(tab==="footer")return panel("Footer & social links","Build a polished footer with competition links, a short introduction and external or social links.",<><TextAreaField label="Footer description" value={studio.footer_description||""} onChange={v=>change("footer_description",v)}/><CheckboxField label="Show competition links" checked={studio.footer_competition!==false} onChange={v=>change("footer_competition",v)}/><CheckboxField label="Show tournament links" checked={studio.footer_tournament!==false} onChange={v=>change("footer_tournament",v)}/>{links.map((l,i)=><div key={i} className="space-y-2 rounded-xl border border-[var(--color-border)] p-3"><div className="flex justify-between"><span className="text-xs font-semibold">Link {i+1}</span><button aria-label="Remove link" onClick={()=>change("footer_links",links.filter((_,j)=>j!==i))}><Trash2 size={15}/></button></div><TextField label="Label" value={l.label} onChange={v=>change("footer_links",links.map((x,j)=>j===i?{...x,label:v}:x))}/><TextField label="HTTPS URL" value={l.url} onChange={v=>change("footer_links",links.map((x,j)=>j===i?{...x,url:v}:x))}/></div>)}<button disabled={links.length>=12} className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm disabled:opacity-50" onClick={()=>change("footer_links",[...links,{label:"",url:""}])}><Plus size={15}/> Add link</button></>);
  if(tab==="content")return panel("Website content manager","Open the existing full-featured tournament tools. These changes are saved separately from the design draft.",<div className="grid gap-2">{[["Teams & logos","teams"],["Players & profiles","players"],["Fixtures","fixtures"],["Live scores","live-scores"],["News & reports","news"],["Photo gallery","gallery"],["Sponsors","sponsors"],["Live streams","streaming"],["Custom pages","pages"],["Custom menu links","navigation"],["Media library","media"],["Advanced branding","branding"],["Custom domain","domain"],["Rental & renewal","subscription"]].map(([label,path])=><Link key={path} to={`/dashboard/${path}?tournament=${encodeURIComponent(selectedId)}`} className="flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3 text-sm font-medium hover:border-[var(--color-primary)]">{label}<ArrowUpRight size={16}/></Link>)}</div>);
  return null;
}
