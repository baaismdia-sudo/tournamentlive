import { useEffect, useId, useRef, useState } from "react";
import { Image as ImageIcon, Upload, Trash2, AlertCircle } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import { getErrorMessage } from "../../lib/errors";
import { safeImageUrl, isTournamentArchive } from "../../features/publicSite/design";

type Props = {
  label: string;
  value: string;
  onChange: (url:string)=>void;
  tournamentId?: string;
  onBusy?: (busy:boolean)=>void;
  disabled?: boolean;
  wide?: boolean;
  fallbackUrl?: string | null;
};

/** Public image assets only. Existing storage RLS remains authoritative. */
export async function uploadPublicImage(file:File, ownerId:string, tournamentId?:string) {
  const allowed=["image/jpeg","image/png","image/webp"];
  if(!allowed.includes(file.type)||file.size>10*1024*1024)throw new Error("Choose a JPG, PNG or WebP image up to 10 MB.");
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  try {
    const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Image processing is unavailable on this device.");
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  } finally {bitmap.close();}
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.87));
  if(!blob||blob.type!=="image/webp")throw new Error("Image conversion failed. Try another photo.");
  const bucket=supabase.storage.from("public-files");
  const path=`${ownerId}/images/${tournamentId||"shared"}/${crypto.randomUUID()}.webp`;
  const {error}=await bucket.upload(path,blob,{contentType:"image/webp",upsert:false});
  if(error)throw error;
  return {url:bucket.getPublicUrl(path).data.publicUrl,size:blob.size};
}

export function ImageUploadField({label,value,onChange,tournamentId,onBusy,disabled,wide,fallbackUrl}:Props) {
  const {profile,roleName}=useAuth();
  const id=useId();
  const input=useRef<HTMLInputElement>(null);
  const mounted=useRef(true);
  const inFlight=useRef(false);
  const callback=useRef(onChange);
  callback.current=onChange;
  const scope=useRef(tournamentId);scope.current=tournamentId;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [broken,setBroken]=useState(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{setBroken(false);},[value,fallbackUrl]);
  const image=safeImageUrl(value)||safeImageUrl(fallbackUrl);
  const upload=async(file?:File)=>{
    if(!file||inFlight.current||disabled)return;
    if(!profile||profile.status!=="active"||!["organizer","manager","super_admin"].includes(roleName||"")){setError("An active organizer or administrator account is required.");return;}
    inFlight.current=true;setBusy(true);setError("");onBusy?.(true);
    const target=tournamentId;
    try {
      let ownerId=roleName==="manager"?(profile.organizer_id||profile.id):profile.id;
      if(target){
        const [permission,tournament]=await Promise.all([
          supabase.rpc("can_manage_tournament",{p_tournament_id:target}),
          supabase.from("tournaments").select("organizer_id,status,rental_ends_at").eq("id",target).single()
        ]);
        if(permission.error||permission.data!==true||tournament.error||!tournament.data||isTournamentArchive(tournament.data))throw new Error("This tournament is read-only or you do not have editing access.");
        ownerId=tournament.data.organizer_id;
      }
      const asset=await uploadPublicImage(file,ownerId,target);
      if(!mounted.current||scope.current!==target)return;
      callback.current(asset.url);
      if(roleName!=="super_admin"||target){
        const record=await supabase.from("media_library").insert({organizer_id:ownerId,uploaded_by:profile.id,file_url:asset.url,file_type:"image",file_size_bytes:asset.size,folder:"Images",...(target?{tournament_id:target}:{})});
        if(record.error&&mounted.current)setError("Image uploaded successfully. It could not be indexed in the media library.");
      }
    }catch(err){if(mounted.current)setError(getErrorMessage(err));}
    finally{inFlight.current=false;if(mounted.current)setBusy(false);onBusy?.(false);}
  };
  return <div className="min-w-0 space-y-2">
    <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text)]">{label}</label>
    <div className={`rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-3 ${wide?"space-y-3":"flex flex-wrap items-center gap-3"}`}>
      <div className={`grid shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] ${wide?"aspect-[16/7] w-full":"h-16 w-20"}`}>
        {image&&!broken?<img src={image} alt={label+" preview"} onError={()=>setBroken(true)} className={`h-full w-full ${wide?"object-cover":"object-contain"}`}/>:<ImageIcon size={24}/>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>input.current?.click()} disabled={disabled||busy} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-[var(--color-on-primary)] disabled:opacity-50"><Upload size={15}/>{busy?"Uploading…":value?"Replace image":"Upload image"}</button>
        {value&&<button type="button" title="Remove image" aria-label={"Remove "+label} disabled={disabled||busy} onClick={()=>{onChange("");setError("");}} className="rounded-lg border border-[var(--color-border)] px-2 py-2 text-[var(--color-muted)] disabled:opacity-50"><Trash2 size={15}/></button>}</div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={"Upload "+label} disabled={disabled||busy} className="sr-only" onChange={e=>{void upload(e.target.files?.[0]);e.target.value="";}}/>
        <p className="mt-2 text-[11px] text-[var(--color-muted)]">JPG, PNG or WebP · Up to 10 MB</p>
        {!value&&fallbackUrl&&<p className="mt-1 text-xs text-[var(--color-muted)]">Using tournament cover image.</p>}
      </div>
    </div>
    <label htmlFor={id} className="text-xs text-[var(--color-muted)]">Or paste an image URL</label>
    <input id={id} type="url" value={value} onChange={e=>{onChange(e.target.value);setError("");}} disabled={disabled||busy} placeholder="https://…" className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] disabled:opacity-50"/>
    {error&&<p role="alert" className="flex items-start gap-2 text-xs text-[var(--color-danger)]"><AlertCircle size={15} className="shrink-0"/>{error}</p>}
    {value&&!safeImageUrl(value)&&<p role="alert" className="text-xs text-[var(--color-danger)]">Enter a valid HTTP or HTTPS image URL.</p>}
    {broken&&<p className="text-xs text-[var(--color-muted)]">The image could not be displayed. Replace it or upload a new one.</p>}
  </div>;
}
