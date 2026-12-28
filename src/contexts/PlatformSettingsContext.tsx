import {livePlatformPolling,notifyPlatformUpdate} from "../lib/observability/livePlatformPolling";
import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {supabase} from "../lib/supabaseClient";
import {safeImageUrl} from "../features/publicSite/design";
const C=createContext<Record<string,any>>({});
export const usePlatformSettings=()=>useContext(C);
export function PlatformSettingsProvider({children}:{children:ReactNode}){
 const [settings,setSettings]=useState<Record<string,any>>({});
 useEffect(()=>{
  let active=true, revision=-1;
  const accept=(row:Record<string,unknown>)=>{
   const next=Number(row.revision), value=row.public_settings;
   if(!active||!Number.isSafeInteger(next)||next<=revision||!value||typeof value!=="object"||Array.isArray(value))return false;
   revision=next;setSettings(value as Record<string,any>);return true;
  };
  const load=async()=>{
   const {data,error}=await supabase.from("platform_update_signals").select("revision,public_settings").eq("scope","settings").maybeSingle();
   if(active&&!error&&data)accept(data);
  };
  const stop=livePlatformPolling("settings-snapshot",load,15000);
  const channel=supabase.channel("scorio-platform-revisions")
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"platform_update_signals"},({new:row})=>{
    if(!active||typeof row.scope!=="string")return;
    if(row.scope==="settings"){if(!accept(row)&&Number(row.revision)>revision)notifyPlatformUpdate("settings-snapshot");notifyPlatformUpdate("settings");}
    else notifyPlatformUpdate(row.scope);
   }).subscribe(status=>{if(active&&status==="SUBSCRIBED")notifyPlatformUpdate("*");});
  return()=>{active=false;stop();void supabase.removeChannel(channel);};
 },[]);
 const brand=settings.brand_overrides??{};useEffect(()=>{const style=document.createElement("style");const colors=["primary","secondary","accent"].flatMap(k=>/^#[0-9a-f]{6}$/i.test(brand[k+"_color"]??"")?["--color-"+k+":"+brand[k+"_color"]+";"]:[]);style.textContent=":root, :root[data-theme='dark'], :root[data-theme='light']{"+colors.join("")+"}";document.head.appendChild(style);const url=safeImageUrl(brand.favicon_url);const icon=url?document.createElement("link"):null;if(icon&&url){icon.rel="icon";icon.href=url;document.head.appendChild(icon);}return()=>{style.remove();icon?.remove();};},[brand.primary_color,brand.secondary_color,brand.accent_color,brand.favicon_url]);return <C.Provider value={settings}>{children}</C.Provider>;}
