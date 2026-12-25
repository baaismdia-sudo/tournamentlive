import { log } from "./logger";
import { newRequestId } from "./context";
import { scrubUrl } from "./redact";
const SLOW_MS=4000, READ_TIMEOUT=15000;
export function classifySupabasePath(pathname:string):{service:string;target:string}{
 const [area,,first,second]=pathname.split("/").filter(Boolean);
 if(area==="auth")return {service:"auth",target:first??"unknown"};
 if(area==="rest")return first==="rpc"?{service:"rpc",target:second??"unknown"}:{service:"rest",target:first??"unknown"};
 if(area==="storage")return {service:"storage",target:[first,second].filter(Boolean).join("/")||"unknown"};
 if(area==="functions")return {service:"function",target:first??"unknown"};
 return {service:area??"other",target:first??"unknown"};
}
const online=()=>typeof navigator==="undefined"||navigator.onLine!==false;
const visible=()=>typeof document==="undefined"||document.visibilityState!=="hidden";
const aborted=(err:unknown,signal?:AbortSignal|null)=>!!signal?.aborted||(typeof err==="object"&&err!==null&&"name" in err&&err.name==="AbortError");
export function isSafeRead(method:string,service:string,target?:string){return (method==="GET"||method==="HEAD")&&(service==="rest"||(service==="rpc"&&target==="monitoring_summary"));}
async function boundedRead(input:RequestInfo|URL,init:RequestInit|undefined,signal?:AbortSignal|null){
 const controller=new AbortController();let timedOut=false;
 const cancel=()=>controller.abort(signal?.reason);
 if(signal?.aborted)cancel();else signal?.addEventListener("abort",cancel,{once:true});
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},READ_TIMEOUT);
 try{return await fetch(input,{...init,signal:controller.signal});}
 catch(err){if(timedOut&&!signal?.aborted)throw new Error("Read request timed out");throw err;}
 finally{clearTimeout(timer);signal?.removeEventListener("abort",cancel);}
}
async function delay(signal?:AbortSignal|null){
 if(signal?.aborted)throw signal.reason;
 await new Promise<void>((resolve,reject)=>{const cancel=()=>{clearTimeout(timer);signal?.removeEventListener("abort",cancel);reject(signal?.reason??new DOMException("Aborted","AbortError"));};const timer=setTimeout(()=>{signal?.removeEventListener("abort",cancel);resolve();},400);signal?.addEventListener("abort",cancel,{once:true});});
}
async function readErrorCode(res:Response){
 try{if(!(res.headers.get("content-type")??"").includes("json"))return undefined;const body=await res.clone().json();const code=body.code??body.error_code;return typeof code==="string"&&/^[a-zA-Z0-9_]{1,40}$/.test(code)?code:undefined;}catch{return undefined;}
}
export const instrumentedFetch:typeof fetch=async(input,init)=>{
 const started=performance.now(), requestId=newRequestId(),req=input instanceof Request?input:null;
 const method=(init?.method??req?.method??"GET").toUpperCase();
 const {service,target}=classifySupabasePath(new URL(scrubUrl(typeof input==="string"?input:input instanceof URL?input.href:req?.url??""),typeof location==="undefined"?"http://localhost":location.origin).pathname);
 const signal=init?.signal??req?.signal;
 // Telemetry cannot recursively report its own delivery failures.
 if(service==="rest"&&target==="monitoring_events"&&!["GET","HEAD"].includes(method))return fetch(input,init);
 const safe=isSafeRead(method,service,target);let retry=false;
 try{
   let res:Response;
   try {res=await (safe?boundedRead(input,init,signal):fetch(input,init));}
   catch(err){if(!safe||aborted(err,signal)||!online()||!visible())throw err;retry=true;await delay(signal);res=await boundedRead(input,init,signal);}
   if(safe&&!retry&&[502,503,504].includes(res.status)&&online()&&visible()&&!signal?.aborted){retry=true;await res.body?.cancel().catch(()=>{});await delay(signal);res=await boundedRead(input,init,signal);}
   const attrs={requestId,method,service,target,status:res.status,durationMs:Math.round(performance.now()-started)};
   if(res.status>=500)log.fail("http.supabase.server_error",{name:"SupabaseServerError",message:"HTTP "+res.status,code:await readErrorCode(res)??String(res.status)},attrs);
   else if(res.status>=400&&service!=="auth")log.warn(res.status===429?"http.supabase.rate_limited":res.status===401||res.status===403?"http.supabase.denied":"http.supabase.rejected",{...attrs,pgCode:await readErrorCode(res)});
   else if(retry)log.info("http.supabase.read_recovered",attrs);
   else if(attrs.durationMs>SLOW_MS)log.warn("http.supabase.slow",attrs);
   return res;
 }catch(err){
   if(aborted(err,signal))throw err;
   const attrs={requestId,method,service,target,durationMs:Math.round(performance.now()-started)};
   if(!online())log.warn("http.supabase.network_offline",attrs);
   else if(!visible()&&safe)log.warn("http.supabase.network_background",attrs);
   else log.error("http.supabase.network_error",attrs);
   throw err;
 }
};
