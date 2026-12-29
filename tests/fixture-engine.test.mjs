import assert from 'node:assert/strict';
import {defaults,robin,initial,nextRounds,qualifiedWinners} from '../src/features/organizer/fixtureEngine.ts';
const ids=['A','B','C','D','E','F','G','H'];
const teams=ids.map((id,i)=>({id,name:id,group_id:i<4?'A':'B'}));
const cfg=(format,seeds=ids,extra={})=>({...defaults,format,seeds,...extra});
const finish=(rounds,away=false)=>rounds.flatMap(r=>r.pairs.map(p=>({home_team_id:p.home,away_team_id:p.away,winner_team_id:away?p.away:p.home,status:'completed',round:r.name,competition_stage:r.stage,home_score:away?0:1,away_score:away?1:0,fixture_id:r.name})));
assert.equal(robin(ids.slice(0,5)).flatMap(r=>r.pairs).length,10);
assert.equal(robin(ids,2).flatMap(r=>r.pairs).length,56);
assert.equal(new Set(robin(ids,2).flatMap(r=>r.pairs.map(p=>p.home+p.away))).size,56);
for(const n of [4,6,8]){const c=cfg('league_playoffs',ids,{qualifiers:n,thirdPlace:true});let rounds=initial(c,teams),games=finish(rounds);let next=nextRounds(c,teams,games,rounds,ids.slice(0,n));assert.equal(next[0].pairs.length,n===6?2:n/2);if(n===6)assert.deepEqual(next[0].byes,['A','B']);let k=0;while(next.length){rounds.push(...next);games.push(...finish(next));next=nextRounds(c,teams,games,rounds);assert.ok(++k<6);}assert.ok(rounds.some(r=>r.name==='Final'));}
let c=cfg('groups_knockout',ids,{qualifiers:2});let rounds=initial(c,teams);assert.equal(rounds.length,6);assert.equal(nextRounds(c,teams,finish(rounds),rounds).flatMap(r=>r.pairs).length,2);
c=cfg('ipl_playoffs');rounds=initial(c,teams);let games=finish(rounds);let next=nextRounds(c,teams,games,rounds,ids.slice(0,4));assert.deepEqual(next.map(r=>r.name),['Qualifier 1','Eliminator']);rounds.push(...next);games.push(...finish(next));next=nextRounds(c,teams,games,rounds);assert.deepEqual(next[0].pairs,[{home:'B',away:'C'}]);rounds.push(...next);games.push(...finish(next));assert.equal(nextRounds(c,teams,games,rounds)[0].name,'Final');
for(const n of [2,3,5,6,8]){c=cfg('double_elimination',ids.slice(0,n));rounds=initial(c,teams);games=finish(rounds);next=nextRounds(c,teams,games,rounds);let k=0;while(next.length){rounds.push(...next);games.push(...finish(next,next[0].name.startsWith('Grand final ')&&!next[0].name.includes('reset')));next=nextRounds(c,teams,games,rounds);assert.ok(++k<25);}assert.ok(games.length>=2*n-2&&games.length<=2*n-1);}
assert.throws(()=>nextRounds(cfg('knockout'),teams,[],initial(cfg('knockout'),teams)),/changed or removed/);
console.log('PASS: single/double robin, groups, Top 4/6/8, third place, IPL playoffs, double elimination and reset, incomplete stage rejection');

assert.deepEqual(qualifiedWinners([{status:'completed',winner_team_id:'A'},{status:'completed',winner_team_id:'C'}]),['A','C']);
assert.throws(()=>qualifiedWinners([{status:'completed',winner_team_id:'A'},{status:'scheduled',winner_team_id:null}]),/Finish every match/);
assert.throws(()=>qualifiedWinners([{status:'completed',winner_team_id:null}]),/Finish every match/);
assert.throws(()=>qualifiedWinners([]),/Finish every match/);
console.log('PASS: complete round winners, partial round and tied match rejection');
