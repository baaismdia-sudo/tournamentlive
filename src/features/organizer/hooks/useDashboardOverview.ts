import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getErrorMessage } from "../../../lib/errors";
import type { TournamentOption } from "./useOrganizerTournaments";

export const IN_PLAY = ["warm_up","live","half_time","break","extra_time","penalty_shootout"];
export type OverviewMatch = {id:string;tournament_id:string;status:string;home_score:number;away_score:number;scheduled_at:string|null;ended_at:string|null;home:{name:string;logo_url:string|null}|null;away:{name:string;logo_url:string|null}|null};
export type DashboardOverview = { upcoming:number;live:number;completed:number;teams:number;players:number;inPlay:OverviewMatch[];next:OverviewMatch[];results:OverviewMatch[] };
const EMPTY:DashboardOverview={upcoming:0,live:0,completed:0,teams:0,players:0,inPlay:[],next:[],results:[]};
const columns="id,tournament_id,status,home_score,away_score,scheduled_at,ended_at,home:teams!matches_home_team_id_fkey(name,logo_url),away:teams!matches_away_team_id_fkey(name,logo_url)";
export function rentalOpen(t:TournamentOption, now=Date.now()) {
  return !["archived","suspended","completed"].includes(t.status) && (!t.rental_ends_at || new Date(t.rental_ends_at).getTime()>now);
}
export function useDashboardOverview(tournaments:TournamentOption[], loading:boolean) {
  const ids=tournaments.map(t=>t.id).join(",");
  const liveIds=tournaments.filter(t=>rentalOpen(t)).map(t=>t.id).join(",");
  const key=ids+"|"+liveIds;
  const [snapshot,setSnapshot]=useState<{key:string;data:DashboardOverview|null;error:string|null}|null>(null);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    if(loading)return;
    let active=true,sequence=0;
    const all=ids?ids.split(","):[], open=liveIds?liveIds.split(","):[];
    async function load(){
      const seq=++sequence;
      if(!all.length){if(active)setSnapshot({key,data:EMPTY,error:null});return;}
      try{
        // Restrict even publicly readable rows to the user's explicitly owned/assigned tournaments.
        const liveCount=open.length?supabase.from("matches").select("id",{count:"exact",head:true}).in("tournament_id",open).in("status",IN_PLAY):Promise.resolve({count:0,error:null});
        const nextCount=open.length?supabase.from("matches").select("id",{count:"exact",head:true}).in("tournament_id",open).eq("status","scheduled"):Promise.resolve({count:0,error:null});
        const inPlay=open.length?supabase.from("matches").select(columns).in("tournament_id",open).in("status",IN_PLAY).order("scheduled_at",{ascending:true,nullsFirst:false}).limit(4):Promise.resolve({data:[],error:null});
        const next=open.length?supabase.from("matches").select(columns).in("tournament_id",open).eq("status","scheduled").order("scheduled_at",{ascending:true,nullsFirst:false}).limit(4):Promise.resolve({data:[],error:null});
        const [l,n,c,t,p,liveRows,nextRows,resultRows]=await Promise.all([
          liveCount,nextCount,supabase.from("matches").select("id",{count:"exact",head:true}).in("tournament_id",all).eq("status","completed"),
          supabase.from("teams").select("id",{count:"exact",head:true}).in("tournament_id",all).is("deleted_at",null),
          supabase.from("players").select("id,teams!players_team_id_fkey!inner(tournament_id,deleted_at)",{count:"exact",head:true}).in("teams.tournament_id",all).is("teams.deleted_at",null).is("deleted_at",null),
          inPlay,next,supabase.from("matches").select(columns).in("tournament_id",all).eq("status","completed").order("ended_at",{ascending:false,nullsFirst:false}).limit(4),
        ]);
        const error=[l,n,c,t,p,liveRows,nextRows,resultRows].find(r=>r.error)?.error;
        if(error)throw error;
        if(active&&seq===sequence)setSnapshot({key,error:null,data:{live:l.count??0,upcoming:n.count??0,completed:c.count??0,teams:t.count??0,players:p.count??0,inPlay:(liveRows.data??[]) as unknown as OverviewMatch[],next:(nextRows.data??[]) as unknown as OverviewMatch[],results:(resultRows.data??[]) as unknown as OverviewMatch[]}});
      }catch(e){if(active&&seq===sequence)setSnapshot(prev=>({key,data:prev?.key===key?prev.data:null,error:getErrorMessage(e)}));}
    }
    void load();
    const timer=window.setInterval(load,20000);
    window.addEventListener("focus",load);
    return()=>{active=false;window.clearInterval(timer);window.removeEventListener("focus",load);};
  },[key,ids,liveIds,refresh,loading]);
  return { data: snapshot?.key===key?snapshot.data:null, error:snapshot?.key===key?snapshot.error:null, loading:loading||snapshot?.key!==key, refresh:()=>setRefresh(n=>n+1) };
}
