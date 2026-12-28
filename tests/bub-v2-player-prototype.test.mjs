import test from "node:test";
import assert from "node:assert/strict";
import { emptyPrototype, restorePrototype, prototypeTimer } from "../lib/bub-v2-player-prototype.js";
import { isBubV2PortraitPage } from "../lib/bub-v2-ui.js";

test("corrupt or outdated demo storage cannot create invalid routes or locked questions",()=>{
  assert.deepEqual(restorePrototype(null),emptyPrototype());
  const restored=restorePrototype({scene:"staff",stop:999,completed:["checkin","checkin","missing"],genre:"missing",question:"missing",genreLocked:true,questionLocked:true,answers:[1],draft:"a".repeat(7000)});
  assert.equal(restored.scene,"journey");assert.equal(restored.stop,0);assert.deepEqual(restored.completed,["checkin"]);
  assert.equal(restored.genreLocked,false);assert.equal(restored.questionLocked,false);assert.equal(restored.draft.length,6000);assert.deepEqual(restored.answers,["","","","",""]);
});

test("demo timer resumes from its saved start instead of restarting on navigation",()=>{
  const start=1000000;
  assert.equal(prototypeTimer(null,start),"90:00");assert.equal(prototypeTimer(start,start),"90:00");
  assert.equal(prototypeTimer(start,start+61000),"88:59");assert.equal(prototypeTimer(start,start+91*60000),"00:00");
});

test("portrait prototype exception preserves the existing V1 landscape boundary",()=>{
  for(const path of ["/bub-v2/player-prototype","/c/test/bub-v2/player-prototype/","/bub-v2/day1","/bub-v2/forest-prototype","/c/test/bub-v2/forest-prototype/"])assert.equal(isBubV2PortraitPage(path),true);
  for(const path of ["/gamer/dashboard","/gamer/week-one-games","/bub-v2/player-prototype-other","/bub-v2/forest-prototype-other","/centre-command/setup"])assert.equal(isBubV2PortraitPage(path),false);
});
