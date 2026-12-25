import {newRequestId,sessionId,getLogUserId} from "./context";
import type {LogAttrs} from "./redact";
export type NativeLevel="info"|"warn"|"error";
const eventPattern=/^(auth|account|admin|scoring|rental|staff|offline|http|ui|monitoring|newsletter|contact|thirdparty)\.[a-z0-9_.]{1,85}$/;
const routes=new Set(["admin","dashboard","scorekeeper","commentator","account","tournament","live"]);
const anonymousEvents=new Set(["auth.login.failed","auth.signup.failed","ui.render_crash","ui.uncaught_error","ui.unhandled_rejection","http.supabase.server_error","http.supabase.network_error"]);
let authenticated=false;
export const setMonitoringAuthenticated=(value:boolean)=>{authenticated=value;};
export function nativePayload(level:NativeLevel,event:string,attrs?:LogAttrs){
 const first=typeof location==="undefined"?"":location.pathname.split("/")[1];
 const route=routes.has(first)?first:!first?"home":/^(login|register|forgot-password|reset-password|auth|verify-email)$/.test(first)?"auth":"other";
 const request=String(attrs?.requestId??"");
 const status=Number(attrs?.status??attrs?.httpStatus),elapsed=Number(attrs?.durationMs);
 return {level,event,session_id:sessionId,request_id:/^req_[a-f0-9]{8}$/.test(request)?request:newRequestId(),route,http_status:Number.isInteger(status)&&status>=100&&status<=599?status:null,duration_ms:Number.isInteger(elapsed)&&elapsed>=0&&elapsed<=3600000?elapsed:null};
}
type Item={payload:ReturnType<typeof nativePayload>;account:string|null;queued:number;done:(value:boolean)=>void};
const queue:Item[]=[];let timer:ReturnType<typeof setTimeout>|null=null, flushing=false;
let recent:number[]=[];
const online=()=>typeof navigator==="undefined"||navigator.onLine!==false;
function schedule(){if(timer!==null||flushing||!online()||!queue.length)return;timer=setTimeout(()=>{timer=null;void flush();},180);}
async function flush(){
 if(flushing||!online()||!queue.length)return;flushing=true;
 const batch=queue.splice(0,25);
 try{
   // Resolve current identity outside auth callbacks. Never attribute a previous account's
   // queued records to a newly signed-in user, and never reuse an expired session.
   const {supabase}=await import("../supabaseClient");
   const {data,error:sessionError}=await supabase.auth.getSession();
   const account=data.session?.user.id??null;
   if(sessionError|| (data.session?.expires_at!=null&&data.session.expires_at<=Date.now()/1000)){batch.forEach(i=>i.done(false));return;}
   const valid=batch.filter(i=>Date.now()-i.queued<=300000&&i.account===account&&(!!account||anonymousEvents.has(i.payload.event)));
   batch.filter(i=>!valid.includes(i)).forEach(i=>i.done(false));
   if(valid.length){
     if(getLogUserId()!==account){valid.forEach(i=>i.done(false));return;}
     const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string;
     const headers:Record<string,string>={apikey:key,"Content-Type":"application/json",Prefer:"return=minimal"};
     if(data.session?.access_token)headers.Authorization="Bearer "+data.session.access_token;
     else if(key.split(".").length===3)headers.Authorization="Bearer "+key;
     const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),10000);
     try {
       const res=await fetch(String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/,"")+"/rest/v1/monitoring_events",{method:"POST",headers,body:JSON.stringify(valid.map(i=>i.payload)),signal:controller.signal});
       valid.forEach(i=>i.done(res.ok));
     }finally{clearTimeout(timeout);}
   }
 }catch{batch.forEach(i=>i.done(false));}
 finally{flushing=false;schedule();}
}
export async function recordNative(level:NativeLevel,event:string,attrs?:LogAttrs):Promise<boolean>{
 if(!eventPattern.test(event)||(!authenticated&&!anonymousEvents.has(event)))return false;
 const now=Date.now();recent=recent.filter(t=>now-t<60000);if(recent.length>=25)return false;recent.push(now);
 const payload=nativePayload(level,event,attrs),account=getLogUserId();
 while(queue.length>=100)queue.shift()?.done(false);
 return new Promise(resolve=>{
   const done=(value:boolean)=>resolve(value);
   queue.push({payload,account,queued:now,done});
   if(!online())resolve(false); // Keep the bounded, redacted record for reconnect.
   else {schedule();setTimeout(()=>resolve(false),20000);}
 });
}
let installed=false;
export function installNativeCrashHandlers(){
 if(typeof window==="undefined"||installed)return;installed=true;
 window.addEventListener("online",schedule);
 window.addEventListener("error",e=>{if(e.error||e.message)void recordNative("error","ui.uncaught_error");});
 window.addEventListener("unhandledrejection",e=>{if(e.reason?.name!=="AbortError")void recordNative("error","ui.unhandled_rejection");});
}
