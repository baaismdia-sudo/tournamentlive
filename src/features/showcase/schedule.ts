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

/** Competition order takes precedence over time or alphabetical order. */
function canonicalRound(v:string){const match=v.trim().match(/^match\s*day\s*(\d+)$/i);return match?"Matchday "+Number(match[1]):v.trim();}
export function roundLabel(m:{round?:string|null;fixtures?:{round_name:string}|{round_name:string}[]|null}){return canonicalRound(m.round?.trim()||(Array.isArray(m.fixtures)?m.fixtures[0]:m.fixtures)?.round_name?.trim()||"Unassigned");}
const natural=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
export function isCupRound(r:string){return /knockout|play.?off|round of|quarter|semi|final|eliminat|qualifier|winners? (?:round|bracket)|losers? (?:round|bracket)|third.place/i.test(r);}
export function roundOrder(a:string,b:string){const rank=(v:string)=>{const s=canonicalRound(v).toLowerCase();if(/matchday|group|league|round robin/.test(s)&&!isCupRound(s))return 0;if(/round of (\d+)/.test(s))return 100-Number(s.match(/round of (\d+)/)![1]);if(/quarter|play.?off/.test(s))return 100;if(/qualifier 1|eliminator/.test(s))return 101;if(/semi|qualifier 2/.test(s))return 102;if(/third.place/.test(s))return 103;if(/final reset/.test(s))return 105;if(/final/.test(s))return 104;if(/winners?|losers?/.test(s))return 101;return 50;};return rank(a)-rank(b)||natural.compare(canonicalRound(a),canonicalRound(b));}

/** Only explicit winner/loser references can become bracket connectors. */
export function bracketSource(label:string):{round:string;number:number}|null{
 const m=label.match(/^(?:winner|loser) of (.+?)(?: (\d+))?$/i);if(!m)return null;
 // Qualifier 1/2 are named stages, not match indexes.
 if(/^qualifier [12]$/i.test(label.replace(/^(?:winner|loser) of /i,"")))return {round:label.replace(/^(?:winner|loser) of /i,"").toLowerCase(),number:1};
 return {round:m[1].toLowerCase(),number:m[2]?Number(m[2]):1};
}
