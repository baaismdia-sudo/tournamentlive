// Poll only when the user can consume the result. Never overlap scheduled reads.
export function foregroundPolling(task:()=>unknown|PromiseLike<unknown>,intervalMs:number,initial=true){
 let disposed=false,running=false;
 const available=()=>typeof document==="undefined"||document.visibilityState!=="hidden";
 const online=()=>typeof navigator==="undefined"||navigator.onLine!==false;
 const run=async()=>{if(disposed||running||!available()||!online())return;running=true;try{await task();}catch{/* The caller owns its error state. */}finally{running=false;}};
 const refresh=()=>{void run();};
 if(initial)refresh();
 const timer=globalThis.setInterval(refresh,intervalMs);
 if(typeof window!=="undefined"){window.addEventListener("online",refresh);window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);}
 return()=>{disposed=true;clearInterval(timer);if(typeof window!=="undefined"){window.removeEventListener("online",refresh);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);}};
}
