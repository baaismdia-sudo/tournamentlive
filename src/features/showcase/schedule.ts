import {knockout,type Config,type Round} from "../organizer/fixtureEngine";
export type Slot={round:string;home:string;away:string};
export function projectedSchedule(config:Partial<Config>,rounds:Round[],teamNames:Record<string,string>,groups:string[],actualRounds:string[]):Slot[]{
 const out:Slot[]=[];const exists=(n:string)=>actualRounds.some(r=>r.toLowerCase()===n.toLowerCase());
 const emit=(round:string,home:string,away:string)=>{if(!exists(round))out.push({round,home,away});};
 const stage=(ids:string[])=>{let guard=0;while(ids.length>1&&guard++<8){const r=knockout(ids);r.pairs.forEach(p=>emit(r.name,p.home,p.away));if(r.name==="Semi-final"&&config.thirdPlace)emit("Third-place match","Loser of semi-final 1","Loser of semi-final 2");ids=[...(r.byes??[]),...r.pairs.map((_,i)=>"Winner of "+r.name.toLowerCase()+" "+(i+1))];}};
 if(config.format==="league_playoffs"){const n=config.qualifiers??6;stage(Array.from({length:n},(_,i)=>"Rank "+(i+1)));}
 else if(config.format==="groups_knockout"){const n=config.qualifiers??2;stage(Array.from({length:n},(_,i)=>groups.map(g=>g+" · Rank "+(i+1))).flat());}
 else if(config.format==="knockout"){stage((config.seeds?.length?config.seeds:Object.keys(teamNames)).map(id=>teamNames[id]??"TBD"));}
 else if(config.format==="ipl_playoffs"){emit("Qualifier 1","Rank 1","Rank 2");emit("Eliminator","Rank 3","Rank 4");emit("Qualifier 2","Loser of qualifier 1","Winner of eliminator");emit("Final","Winner of qualifier 1","Winner of qualifier 2");}
 else if(config.format==="double_elimination"&&!actualRounds.some(r=>/^grand final/.test(r.toLowerCase()))){emit("Winners bracket","Undefeated qualifiers","Undefeated qualifiers");emit("Losers bracket","One-loss qualifiers","One-loss qualifiers");emit("Grand final","Winners bracket winner","Losers bracket winner");}
 // Generated round definitions retain the original seed/bye structure; existing match records take precedence.
 if(rounds.some(r=>r.name==="Final")&&exists("Final"))return out.filter(r=>r.round!=="Final");
 return out;
}
