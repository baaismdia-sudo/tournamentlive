import { useEffect, useRef, useState } from "react";
import { Copy, Check, Instagram, MessageCircle, ArrowUpRight, X, Share2 } from "lucide-react";
import { QrCodeButton } from "../../shared/components/QrCodeButton";

const buttonClass="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--color-text)] transition hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-secondary)] sm:text-sm";
export function ShareBar({ url, text, qrLabel }: { url: string; text: string; qrLabel: string }) {
  const [copied,setCopied]=useState(false);
  const [instagram,setInstagram]=useState(false);
  const [error,setError]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  const copy=async()=>{
    try{await navigator.clipboard.writeText(url);setCopied(true);setError("");if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),2200);}
    catch{setError("Copy the link manually below.");}
  };
  return <div className="min-w-0 flex-1">
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <a href={`https://wa.me/?text=${encodeURIComponent(text+" "+url)}`} target="_blank" rel="noopener noreferrer" className={buttonClass}><MessageCircle size={17} className="text-emerald-500"/> WhatsApp</a>
      <button type="button" onClick={()=>{setInstagram(true);setError("");}} className={buttonClass}><Instagram size={17} className="text-pink-500"/> Instagram</button>
      <button type="button" onClick={()=>void copy()} className={buttonClass}>{copied?<Check size={17}/>:<Copy size={17}/>} {copied?"Copied":"Copy link"}</button>
      <div className="[&_button]:min-h-11 [&_button]:w-full [&_button]:justify-center [&_button]:rounded-xl [&_button]:text-xs sm:[&_button]:text-sm"><QrCodeButton value={url} label={qrLabel}/></div>
    </div>
    {error&&!instagram&&<div className="mt-2"><p role="alert" className="text-xs text-[var(--color-danger)]">{error}</p><input readOnly value={url} aria-label="Match link" onFocus={e=>e.currentTarget.select()} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-xs"/></div>}
    {instagram&&<div className="mt-3 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4">
      <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-semibold"><Instagram size={18} className="text-pink-500"/> Share on Instagram</span><button type="button" onClick={()=>setInstagram(false)} aria-label="Close Instagram sharing"><X size={18}/></button></div>
      <p className="text-xs text-[var(--color-muted)]">Copy the match link and paste it into an Instagram message or a Story link sticker. Instagram does not accept direct web link sharing.</p>
      <input readOnly value={url} aria-label="Instagram share link" onFocus={e=>e.currentTarget.select()} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs"/>
      {error&&<p role="alert" className="text-xs text-[var(--color-danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2"><button onClick={()=>void copy()} className={buttonClass}>{copied?<Check size={16}/>:<Copy size={16}/>} {copied?"Copied":"Copy link"}</button><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" className={buttonClass}>Open Instagram <ArrowUpRight size={16}/></a>{typeof navigator.share==="function"&&<button type="button" onClick={()=>void navigator.share({title:text,url}).catch(()=>{})} className={buttonClass}><Share2 size={16}/> Device share</button>}</div>
    </div>}
  </div>;
}
