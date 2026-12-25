import {newRequestId,sessionId} from "./context";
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
let recent:number[]=[];
export async function recordNative(level:NativeLevel,event:string,attrs?:LogAttrs):Promise<boolean>{
 if(!eventPattern.test(event)||(!authenticated&&!anonymousEvents.has(event)))return false;
 const now=Date.now();recent=recent.filter(t=>now-t<60000);if(recent.length>=25)return false;recent.push(now);
 const payload=nativePayload(level,event,attrs);
 try{
   // Defer outside auth callbacks, avoiding the auth-lock deadlock.
   await new Promise(resolve=>setTimeout(resolve,0));
   const {supabase}=await import("../supabaseClient");
   const {error}=await supabase.from("monitoring_events").insert(payload);
   return !error;
 }catch{return false;}
}
export function installNativeCrashHandlers(){
 if(typeof window==="undefined")return;
 window.addEventListener("error",e=>{if(e.error||e.message)void recordNative("error","ui.uncaught_error");});
 window.addEventListener("unhandledrejection",()=>{void recordNative("error","ui.unhandled_rejection");});
}
