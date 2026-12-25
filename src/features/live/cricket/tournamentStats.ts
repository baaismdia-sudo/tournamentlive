import { supabase } from "../../../lib/supabaseClient";

export type CricketStat = { playerId:string; key:string; value:number };
type Delivery = { player_id:string|null; metadata?:{ delivery_type?:string; runs?:number; is_wicket?:boolean; wicket_type?:string; fielder_id?:string|null; previous_state?:{striker_id?:string;bowler_id?:string} } };
export function aggregateCricketDeliveries(deliveries:Delivery[]):CricketStat[] {
 const totals=new Map<string,CricketStat>();
 const add=(id:string|null|undefined,key:string,value:number)=>{if(!id||!Number.isFinite(value))return;const k=id+":"+key;totals.set(k,{playerId:id,key,value:(totals.get(k)?.value??0)+value});};
 for(const e of deliveries){const m=e.metadata;if(!m)continue;const type=m.delivery_type,r=Number(m.runs??0);if(!["run","wide","no_ball","bye","leg_bye"].includes(type??"")||!Number.isFinite(r)||r<0)continue;
  const batter=m.previous_state?.striker_id??e.player_id,bowler=m.previous_state?.bowler_id;
  if(type==="run"||type==="no_ball"){add(batter,"runs",r);if(r===4)add(batter,"fours",1);if(r===6)add(batter,"sixes",1);}
  if(type!=="wide")add(batter,"balls_faced",1);
  if(type!=="wide"&&type!=="no_ball")add(bowler,"balls_bowled",1);
  if(type==="run"||type==="wide"||type==="no_ball")add(bowler,"runs_conceded",r+(type==="run"?0:1));
  if(m.is_wicket){if(["bowled","caught","lbw","stumped","hit_wicket"].includes(m.wicket_type??""))add(bowler,"wickets_taken",1);if(m.wicket_type==="caught")add(m.fielder_id,"catches",1);if(m.wicket_type==="run_out")add(m.fielder_id,"run_outs",1);if(m.wicket_type==="stumped")add(m.fielder_id,"stumpings",1);}
 }
 return [...totals.values()];
}
export async function loadCricketStats(tournamentId:string){
 const events:Delivery[]=[];
 for(let offset=0;;offset+=500){const {data,error}=await supabase.from("match_events").select("id,player_id,metadata,matches!inner(tournament_id)").eq("matches.tournament_id",tournamentId).eq("event_type","cricket_delivery").eq("undone",false).order("id").range(offset,offset+499);if(error)throw error;events.push(...(data??[]) as Delivery[]);if((data??[]).length<500)break;}
 const {data,error}=await supabase.from("players").select("id,full_name,photo_url,teams!players_team_id_fkey!inner(id,name,logo_url,tournament_id)").eq("teams.tournament_id",tournamentId).is("deleted_at",null).is("teams.deleted_at",null);if(error)throw error;
 const players=new Map((data??[]).map(p=>[p.id,p]));
 return aggregateCricketDeliveries(events).flatMap(s=>{const p=players.get(s.playerId);return p?[{stat_key:s.key,stat_value:s.value,players:p,match_events:null}]:[];});
}
