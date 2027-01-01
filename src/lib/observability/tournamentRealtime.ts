import {supabase} from "../supabaseClient";
import {foregroundPolling} from "./foregroundPolling";

/** One scoped subscription and at most one in-flight refresh per page. */
export function tournamentRealtime(tournamentId:string, name:string, tables:readonly ("matches"|"standings"|"tournament_showcase")[], task:()=>unknown|PromiseLike<unknown>, intervalMs=30000){
 let active=true, running=false, pending=false;
 let timer:ReturnType<typeof setTimeout>|undefined;
 const run=async()=>{
  if(!active||running||!pending||document.visibilityState==="hidden"||navigator.onLine===false)return;
  running=true;pending=false;
  try{await task();}catch{/* Caller handles errors. */}finally{running=false;if(pending&&active)void run();}
 };
 const refresh=()=>{pending=true;return run();};
 // Fixed short coalescing window; constant score traffic cannot defer refresh forever.
 const changed=()=>{if(!active||timer)return;timer=setTimeout(()=>{timer=undefined;void refresh();},35);};
 let channel=supabase.channel(`${name}:${tournamentId}`);
 for(const table of tables)channel=channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`tournament_id=eq.${tournamentId}`},changed);
 channel.subscribe(status=>{if(status==="SUBSCRIBED")changed();});
 const stop=foregroundPolling(refresh,intervalMs);
 return()=>{active=false;clearTimeout(timer);stop();void supabase.removeChannel(channel);};
}
