export type Format = "league"|"round_robin"|"groups_knockout"|"knockout"|"double_elimination"|"league_playoffs"|"ipl_playoffs"|"custom";
export type Team = {id:string;name:string;group_id:string|null};
export type Pair = {home:string;away:string};
export type Round = {name:string;stage:string;groupId?:string; pairs:Pair[];byes?:string[]};
export type Game = {home_team_id:string;away_team_id:string;winner_team_id:string|null;status:string;round:string;fixture_id:string;competition_stage:string|null;home_score:number;away_score:number};
export type Config = {format:Format;legs:number;qualifiers:number;thirdPlace:boolean;seeds:string[];win:number;draw:number;loss:number;tieBreak:"difference"|"head_to_head"|"manual";start:string;minutes:number;gap:number;venue:string};
export const defaults:Config={format:"league",legs:1,qualifiers:6,thirdPlace:false,seeds:[],win:3,draw:1,loss:0,tieBreak:"difference",start:"",minutes:60,gap:15,venue:""};
export const formats:Record<Format,string>={league:"League",round_robin:"Round robin",groups_knockout:"Group stage + knockout",knockout:"Knockout",double_elimination:"Double elimination",league_playoffs:"League + playoffs (Top 4/6/8)",ipl_playoffs:"Cricket playoffs (IPL-style)",custom:"Custom stages"};
export function robin(ids:string[],legs=1,prefix="Matchday",groupId?:string):Round[]{
 let a=[...ids];if(a.length<2)return [];if(a.length%2)a.push("");const out:Round[]=[];
 for(let i=0;i<a.length-1;i++){const pairs:Pair[]=[];for(let j=0;j<a.length/2;j++){let h=a[j],v=a[a.length-1-j];if((i+j)%2)[h,v]=[v,h];if(h&&v)pairs.push({home:h,away:v});}out.push({name:prefix+" "+(i+1),stage:"league",groupId,pairs});a=[a[0],a[a.length-1],...a.slice(1,-1)];}
 return legs===2?[...out,...out.map((r,i)=>({...r,name:prefix+" "+(out.length+i+1),pairs:r.pairs.map(p=>({home:p.away,away:p.home}))}))]:out;
}
export function knockout(ids:string[],name?:string,stage="knockout"):Round{
 const count=ids.length;const byeCount=count>1?2**Math.ceil(Math.log2(count))-count:0;const play=ids.slice(byeCount);
 return {name:name??(count<=2?"Final":count<=4?"Semi-final":count<=8?"Quarter-final":"Round of "+2**Math.ceil(Math.log2(count))),stage,pairs:play.slice(0,play.length/2).map((home,i)=>({home,away:play[play.length-1-i]})),byes:ids.slice(0,byeCount)};
}
const loser=(g:Game)=>g.winner_team_id===g.home_team_id?g.away_team_id:g.home_team_id;
const winners=(games:Game[])=>games.map(g=>g.winner_team_id!);
function requireComplete(games:Game[],winner=false){if(!games.length||games.some(g=>g.status!=="completed"||(winner&&(!g.winner_team_id||![g.home_team_id,g.away_team_id].includes(g.winner_team_id)))))throw new Error(winner?"Finish every match in the previous stage with a winner.":"Complete all league matches before qualifying teams.");}
export function ranking(ids:string[],games:Game[],c:Config){
 const rows=ids.map(id=>({id,p:0,gf:0,ga:0}));for(const m of games){if(m.status!=="completed")continue;for(const [id,gf,ga] of [[m.home_team_id,m.home_score,m.away_score],[m.away_team_id,m.away_score,m.home_score]] as [string,number,number][]){const r=rows.find(r=>r.id===id);if(!r)continue;r.gf+=gf;r.ga+=ga;r.p+=m.winner_team_id?m.winner_team_id===id?c.win:c.loss:gf>ga?c.win:gf===ga?c.draw:c.loss;}}
 const head=(id:string,peers:string[])=>games.filter(m=>m.status==="completed"&&peers.includes(m.home_team_id)&&peers.includes(m.away_team_id)&&[m.home_team_id,m.away_team_id].includes(id)).reduce((v,m)=>{const home=m.home_team_id===id;return v+(m.winner_team_id?m.winner_team_id===id?c.win:c.loss:m.home_score===m.away_score?c.draw:(home?m.home_score>m.away_score:m.away_score>m.home_score)?c.win:c.loss);},0);
 return rows.sort((a,b)=>b.p-a.p||(c.tieBreak==="head_to_head"?head(b.id,rows.filter(r=>r.p===b.p).map(r=>r.id))-head(a.id,rows.filter(r=>r.p===a.p).map(r=>r.id)):0)||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||ids.indexOf(a.id)-ids.indexOf(b.id)).map(r=>r.id);
}
export function initial(c:Config,teams:Team[]):Round[]{
 const ids=c.seeds;if(ids.length<2)throw new Error("Select at least two teams.");
 if(c.format==="knockout")return [knockout(ids)];
 if(c.format==="double_elimination")return [knockout(ids,"Winners round 1","double")];
 if(c.format==="groups_knockout"){
  if(teams.some(t=>ids.includes(t.id)&&!t.group_id))throw new Error("Assign every selected team to a group first.");
  const groups=[...new Set(teams.filter(t=>ids.includes(t.id)).map(t=>t.group_id!))];if(groups.length<2)throw new Error("Create at least two groups.");
  return groups.flatMap((g,i)=>{const group=ids.filter(id=>teams.find(t=>t.id===id)?.group_id===g);if(group.length<2||c.qualifiers>group.length)throw new Error("Each group needs enough teams for its qualification count.");return robin(group,c.legs,"Group "+(i+1)+" · Matchday",g);});
 }
 if(c.format==="custom")throw new Error("Use the qualification/manual round builder below.");
 return robin(ids,c.legs);
}
export function nextRounds(c:Config,teams:Team[],games:Game[],rounds:Round[],override?:string[]):Round[]{
 const league=games.filter(g=>g.competition_stage==="league"), cup=games.filter(g=>g.competition_stage&&g.competition_stage!=="league");
 const last=rounds.filter(r=>r.stage!=="league").at(-1);
 const get=(stage:string)=>cup.filter(g=>g.competition_stage===stage);
 if(c.format==="double_elimination"){
  requireComplete(cup,true);const losses=new Map(c.seeds.map(id=>[id,0]));for(const g of cup)losses.set(loser(g),(losses.get(loser(g))??0)+1);
  const zero=c.seeds.filter(id=>losses.get(id)===0),one=c.seeds.filter(id=>losses.get(id)===1);
  if(zero.length+one.length<=1)return [];
  const pair=(ids:string[])=>knockout(ids, "", "double").pairs;
  const n=rounds.length+1;
  if(zero.length===1&&one.length===1)return [{name:"Grand final "+(get("double_final").length+1),stage:"double_final",pairs:[{home:zero[0],away:one[0]}]}];
  if(zero.length>=2)return [{name:"Winners round "+n,stage:"double",pairs:pair(zero)}];
  if(one.length>=2)return [{name:one.length===2&&get("double_final").length?"Grand final reset":"Losers round "+n,stage:one.length===2&&get("double_final").length?"double_final":"double",pairs:pair(one)}];
  return [];
 }
 if(c.format==="league"||c.format==="round_robin"||c.format==="custom")return [];
 if(!last){
  requireComplete(league);let ids=override;
  if(!ids){if(c.tieBreak==="manual")throw new Error("Select qualified teams manually in seed order.");if(c.format==="groups_knockout"){const gs=[...new Set(teams.filter(t=>c.seeds.includes(t.id)).map(t=>t.group_id))];const lists=gs.map(g=>ranking(c.seeds.filter(id=>teams.find(t=>t.id===id)?.group_id===g),league,c).slice(0,c.qualifiers));ids=Array.from({length:c.qualifiers},(_,i)=>lists.map(x=>x[i]).filter(Boolean)).flat();}else ids=ranking(c.seeds,league,c).slice(0,c.format==="ipl_playoffs"?4:c.qualifiers);}
  const expected=c.format==="groups_knockout"?new Set(teams.filter(t=>c.seeds.includes(t.id)).map(t=>t.group_id)).size*c.qualifiers:c.format==="ipl_playoffs"?4:c.qualifiers;
  if(ids.length!==expected||new Set(ids).size!==ids.length||ids.some(id=>!c.seeds.includes(id)))throw new Error("Invalid qualification selection.");
  if(c.format==="ipl_playoffs"){if(ids.length!==4)throw new Error("Select exactly four qualifiers.");return [{name:"Qualifier 1",stage:"ipl_q1",pairs:[{home:ids[0],away:ids[1]}]},{name:"Eliminator",stage:"ipl_elim",pairs:[{home:ids[2],away:ids[3]}]}];}
  return [knockout(ids)];
 }
 if(c.format==="ipl_playoffs"){
  const q1=get("ipl_q1"),el=get("ipl_elim"),q2=get("ipl_q2"),fin=get("ipl_final");if(fin.length){requireComplete(fin,true);return [];}if(q2.length){requireComplete(q2,true);return [{name:"Final",stage:"ipl_final",pairs:[{home:winners(q1)[0],away:winners(q2)[0]}]}];}requireComplete(q1,true);requireComplete(el,true);return [{name:"Qualifier 2",stage:"ipl_q2",pairs:[{home:loser(q1[0]),away:winners(el)[0]}]}];
 }
 const previous=last.pairs.map(p=>cup.find(g=>g.round===last.name&&g.home_team_id===p.home&&g.away_team_id===p.away)).filter((g):g is Game=>!!g);if(previous.length!==last.pairs.length)throw new Error("A generated match was changed or removed. Use custom rounds to continue.");requireComplete(previous,true);
 if(last.stage==="third_place"||last.name==="Final")return [];
 const ids=[...(last.byes??[]),...winners(previous)];if(ids.length<=1)return [];
 const next=knockout(ids);
 if(c.thirdPlace&&next.name==="Final"&&previous.length===2&&!(last.byes?.length))return [{name:"Third-place match",stage:"third_place",pairs:[{home:loser(previous[0]),away:loser(previous[1])}]},next];
 return [next];
}

/** Only a fully decided round can supply automatic winners. */
export function qualifiedWinners<T extends {status:string;winner_team_id:string|null}>(matches:T[]):string[]{
 if(!matches.length||matches.some(m=>m.status!=="completed"||!m.winner_team_id))throw new Error("Finish every match in this round with a winner before qualifying teams.");
 return [...new Set(matches.map(m=>m.winner_team_id!))];
}
