import assert from 'node:assert/strict';
import {newerRow,upsertTimeline} from '../src/features/live/hooks/realtimeRows';
import {SPORT_CONFIGS} from '../src/features/live/data/sportEventConfigs';
const earlier='2026-12-28T10:00:00Z', later='2026-12-28T10:00:01Z';
for(const sport of Object.keys(SPORT_CONFIGS)){
 const old={id:'score',home_score:0,away_score:0,sport_state:{sport},updated_at:earlier};
 const next={...old,home_score:1,sport_state:{sport,ball:1,set:2},updated_at:later};
 assert.deepEqual(newerRow(old,next),next);
 assert.deepEqual(newerRow(next,old),next);
 const a={id:'a',created_at:earlier,undone:false};
 const b={id:'b',created_at:later,undone:false};
 assert.deepEqual(upsertTimeline([b],a,true),[a,b]);
 assert.deepEqual(upsertTimeline([a],b,false),[b,a]);
 assert.deepEqual(upsertTimeline([a,b],{...a,undone:true},true),[{...a,undone:true},b]);
 assert.equal(upsertTimeline([a,b],b,true).length,2);
 console.log('PASS score payload, stale score, event/undo, commentary and duplicate handling:',sport);
}
