import {livePlatformPolling} from "../../../lib/observability/livePlatformPolling";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
export type DemoClub = { name: string; short: string; color: string };
export type DemoMatch = { home: number; away: number; score: string; detail: string };
export type DemoPreview = { slug: string; label: string; embed: boolean };
export type DemoConfig = { preview?: DemoPreview; title: string; shortTitle: string; season: string; subtitle: string; clubs: DemoClub[]; matches: DemoMatch[]; standings: { played: number; points: number }[] };
export const DEFAULT_DEMO: DemoConfig = {
  title: "Indian Super League", shortTitle: "ISL", season: "2026–27", subtitle: "The beautiful game. Every match, every moment.",
  clubs: [
    {name:"Kerala Blasters FC",short:"KBFC",color:"#FFD43B"},{name:"Mohun Bagan SG",short:"MBSG",color:"#24B67A"},
    {name:"Bengaluru FC",short:"BFC",color:"#4DA3FF"},{name:"Mumbai City FC",short:"MCFC",color:"#72C7F1"},
    {name:"FC Goa",short:"FCG",color:"#FF8D48"},{name:"East Bengal FC",short:"EBFC",color:"#F96E60"},
  ],
  matches:[{home:0,away:1,score:"2 – 1",detail:"Second half · 67′"},{home:2,away:3,score:"17:30",detail:"Upcoming"},{home:4,away:5,score:"19:30",detail:"Upcoming"}],
  standings:[{played:3,points:7},{played:3,points:6},{played:3,points:4},{played:3,points:2},{played:3,points:3},{played:3,points:1}],
};
export function parseDemo(value: unknown): DemoConfig {
  if (!value || typeof value !== "object") return DEFAULT_DEMO;
  const d=value as DemoConfig;
  if (![d.title,d.shortTitle,d.season,d.subtitle].every(v=>typeof v==="string"&&v.trim())||!Array.isArray(d.clubs)||d.clubs.length!==6||!d.clubs.every(c=>c&&typeof c.name==="string"&&c.name.trim()&&typeof c.short==="string"&&c.short.trim()&&/^#[0-9a-f]{6}$/i.test(c.color))||!Array.isArray(d.matches)||d.matches.length!==3||!d.matches.every(m=>m&&Number.isInteger(m.home)&&m.home>=0&&m.home<6&&Number.isInteger(m.away)&&m.away>=0&&m.away<6&&m.home!==m.away&&typeof m.score==="string"&&m.score.trim()&&typeof m.detail==="string"&&m.detail.trim())||!Array.isArray(d.standings)||d.standings.length!==6||!d.standings.every(s=>s&&Number.isInteger(s.played)&&s.played>=0&&Number.isInteger(s.points)&&s.points>=0))return DEFAULT_DEMO;
  return d;
}
export function useMarketingDemo(){
  const [config,setConfig]=useState(DEFAULT_DEMO);
  useEffect(()=>{let alive=true;const load=async()=>{const {data}=await supabase.from("system_settings").select("value").eq("key","marketing_demo").maybeSingle();if(alive&&data)setConfig(parseDemo(data.value));};const stop=livePlatformPolling("settings",load,30000);return()=>{alive=false;stop();};},[]);
  return config;
}

export function parseDemoPreview(value: unknown): DemoPreview {
  const empty = {slug:"",label:"",embed:true};
  if (!value || typeof value !== "object") return empty;
  const p = value as Partial<DemoPreview>;
  return {slug:typeof p.slug==="string" && /^[a-z0-9][a-z0-9_-]{0,119}$/i.test(p.slug)?p.slug:"",label:typeof p.label==="string"?p.label.trim().slice(0,80):"",embed:p.embed!==false};
}

// Only accept canonical internal public tournament routes (not arbitrary iframe URLs).
export function tournamentSlugFromLink(text:string, origins:string[]):string|null {
  try {
    const url=new URL(text.trim(),origins[0]);
    if(!origins.includes(url.origin)||url.username||url.password||url.search||url.hash)return null;
    return /^\/tournament\/([a-z0-9][a-z0-9_-]{0,119})\/?$/i.exec(url.pathname)?.[1]??null;
  }catch{return null;}
}

export type PublicDemoTournament = {id:string;name:string;slug:string;season:string|null;status:string};
export async function lookupPublicDemoTournament(slug:string):Promise<PublicDemoTournament|null>{
  const {data,error}=await supabase.from("tournaments").select("id,name,slug,season,status").eq("slug",slug).eq("is_public",true).is("deleted_at",null).maybeSingle();
  if(error)throw error;
  if(!data)return null;
  // Logged-in staff may be authorized to read private/expired rows. Verify the
  // same visibility rule used for anonymous visitors before offering a demo.
  const {data:visible,error:visibilityError}=await supabase.rpc("is_publicly_visible_tournament",{p_tournament_id:data.id});
  if(visibilityError)throw visibilityError;
  return visible===true?data:null;
}

export function useResolvedDemoPreview(config:DemoConfig){
  const preview=parseDemoPreview(config.preview);
  const [result,setResult]=useState<{slug:string;tournament:PublicDemoTournament|null}|null>(null);
  useEffect(()=>{
    if(!preview.slug)return;
    let alive=true;
    const load=async()=>{
      try{
        const tournament=await lookupPublicDemoTournament(preview.slug);
        if(alive)setResult({slug:preview.slug,tournament});
      }catch{if(alive)setResult({slug:preview.slug,tournament:null});}
    };
    const stop=livePlatformPolling("settings",load,15000);
    return()=>{alive=false;stop();};
  },[preview.slug]);
  const tournament=preview.slug&&result?.slug===preview.slug?result.tournament:null;
  const pending=Boolean(preview.slug&&result?.slug!==preview.slug);
  return {pending,url:tournament?"/tournament/"+encodeURIComponent(tournament.slug):"/demo/tournament",label:(!preview.slug||tournament?preview.label:"")||(tournament?[tournament.name,tournament.season].filter(Boolean).join(" · "):config.shortTitle+" "+config.season),embed:preview.embed,tournament};
}
