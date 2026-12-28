import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveV2AdvanceTiming,V2_ADVANCE_STAGES} from '../lib/bub-v2-advance-timing.js';
const start=Date.parse('2026-12-23T09:30:00Z'),at=minute=>new Date(start+minute*60000);
const fixture=()=>({schedule:{startAt:at(0).toISOString(),endAt:at(240).toISOString()},day:{state:'APPROVED',contentVersion:1},groups:[{_id:'g',members:['p']}],authorizations:V2_ADVANCE_STAGES.map(stage=>({_id:stage,stage,groupId:['DAY_OPEN','SOD'].includes(stage)?'*':'g',authorizedAt:at(-30),actorId:'mc',packVersion:1})),responses:['NETWORK','CACHE','CONNECTION'].map(activity=>({userId:'p',activity,originalId:activity,originalAt:at(169)}))});
test('advance authorisation retains every scheduled opening and the full quiz deadline',()=>{
 const result=resolveV2AdvanceTiming(fixture());
 assert.equal(+result.day.openedAt,+at(0));assert.equal(Date.parse(result.day.sod.at),+at(35));
 assert.deepEqual(result.forest.map(row=>+row.at),[145,165,170].map(n=>+at(n)));
 assert.deepEqual(result.daily.map(row=>+row.at),[185,195,205].map(n=>+at(n)));
 assert.equal(+result.daily[2].deadline,+at(220));assert.equal(+result.quest[0].at,+at(220));assert.equal(+result.completion[0].eodAt,+at(230));
});
test('missing group originals block discussion and demonstrations, without completing evidence',()=>{
 const data=fixture();data.responses.pop();const result=resolveV2AdvanceTiming(data);
 assert.equal(result.forest.length,2);assert.equal(result.daily.length,0);assert.equal(result.quest.length,0);assert.equal(result.completion.length,0);
 assert.equal(result.pending.find(row=>row.stage==='DISCUSSION').blocked,'PREREQUISITE');assert.equal(data.responses.length,2);
});
test('late prerequisites preserve both ten-minute demonstrations and fifteen-minute quiz',()=>{
 const data=fixture();data.responses.forEach(row=>row.originalAt=at(190));const result=resolveV2AdvanceTiming(data);
 assert.deepEqual(result.daily.map(row=>+row.at),[190,200,210].map(n=>+at(n)));assert.equal(+result.quest[0].at,+at(225));
 data.responses.forEach(row=>row.originalAt=at(220));const late=resolveV2AdvanceTiming(data);assert.equal(late.daily.some(row=>row.stage==='QUIZ'),false);assert.equal(late.quest.length,0);assert.equal(late.completion.length,0);
});
test('actual MC authorisation time and saved releases cannot backdate or restart windows',()=>{
 const data=fixture();data.authorizations.find(row=>row.stage==='QUIZ').authorizedAt=at(211);
 data.daily=[{_id:'saved',groupId:'g',stage:'EXAMPLE_1',at:at(190)}];const result=resolveV2AdvanceTiming(data);
 assert.equal(+result.daily.find(row=>row.stage==='EXAMPLE_2').at,+at(200));assert.equal(+result.daily.find(row=>row.stage==='QUIZ').at,+at(211));assert.equal(result.daily[0]._id,'saved');
});
