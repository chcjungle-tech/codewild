import test from "node:test";
import assert from "node:assert/strict";
import { playerJourney } from "../lib/bub-v2-player-journey.js";

const detail=()=>({day:{contentVersion:2,learners:[]},discovery:{discoverySource:"PREDEFINED_7",attempts:[]},enrollments:[{userId:"p",groupId:"group"}],groups:[{id:"group",members:["p"]}],accounts:[{asset:"ENERGY",subjectType:"LEARNER",subjectId:"p",balance:5},{asset:"ENERGY",subjectType:"LEARNER",subjectId:"other",balance:99},{asset:"QUESTION_CREDITS",subjectType:"GROUP",subjectId:"group",balance:430,correctionDebt:20},{asset:"QUESTION_CREDITS",subjectType:"GROUP",subjectId:"other-group",balance:9999}]});

test("receipt-driven route rejects other learners and stale content acknowledgements",()=>{
  const data=detail();data.day.learners=[{userId:"other",contentVersion:2,sodAckAt:"saved"},{userId:"p",contentVersion:1,sodAckAt:"old"}];
  assert.equal(playerJourney(data,"p").active,0);
  const learner={userId:"p",contentVersion:2};data.day.learners.push(learner);
  learner.clockAt="saved";assert.equal(playerJourney(data,"p").active,1);
  learner.handbookAckAt="saved";assert.equal(playerJourney(data,"p").active,2);
  learner.sodAckAt="saved";assert.equal(playerJourney(data,"p").active,3);
  data.discovery.attempts=[{userId:"p",genreId:"travel"}];assert.equal(playerJourney(data,"p").active,3);
  data.discovery.attempts[0].questionChosenAt="saved";assert.equal(playerJourney(data,"p").active,4);
  data.discovery.attempts[0].missionAckAt="saved";assert.equal(playerJourney(data,"p").active,4);
  data.discovery.attempts[0].startedAt="saved";assert.equal(playerJourney(data,"p").active,5);
  assert.equal(playerJourney(data,"p").unlocked[6],false);
});

test("expiry preserves missing submission and does not invent a completed baseline",()=>{
  const data=detail();data.day.learners=[{userId:"p",contentVersion:2,clockAt:"saved",handbookAckAt:"saved",sodAckAt:"saved"}];
  data.discovery.attempts=[{userId:"p",questionChosenAt:"saved",startedAt:"saved",state:"EXPIRED"}];
  let state=playerJourney(data,"p");assert.equal(state.active,6);assert.equal(state.complete[5],false);assert.equal(state.unlocked[7],false);
  data.forest={timing:{canParticipate:true},releases:[{groupId:"other",stage:"FOREST"}]};assert.equal(playerJourney(data,"p").unlocked[7],false);
  data.forest.releases.push({groupId:"group",stage:"FOREST"});state=playerJourney(data,"p");assert.equal(state.active,7);assert.equal(state.complete[5],false);
});

test("HUD selects the player's personal accounts and their own group's credit/debt",()=>{
  const state=playerJourney(detail(),"p");assert.equal(state.energy.balance,5);assert.equal(state.credits.balance,430);assert.equal(state.credits.correctionDebt,20);assert.equal(state.seeds,undefined);assert.equal(state.trophies,undefined);
  assert.equal(playerJourney(detail(),"outsider").credits,undefined);
});

test("legacy custom selection needs no predefined question receipt",()=>{
  const data=detail();data.day.learners=[{userId:"p",contentVersion:2,clockAt:"saved",handbookAckAt:"saved",sodAckAt:"saved"}];data.discovery.discoverySource="CUSTOM_12";data.discovery.attempts=[{userId:"p",genreId:"genre-1"}];assert.equal(playerJourney(data,"p").active,4);
});
