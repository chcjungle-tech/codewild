import test from "node:test";
import assert from "node:assert/strict";
import {V2_DEFAULT_TIME_ZONE,v2TimeZoneLabel,v2TimeZoneOptions} from "../lib/bub-v2-time-zones.js";
import {blankV2Content,v2Schedule} from "../lib/bub-v2-content-rules.js";
import {v2ContentFixture} from "./bub-v2-content-fixture.mjs";

test("new V2 classrooms default to India and show its friendly searchable label",()=>{
  assert.equal(blankV2Content().schedule.timeZone,V2_DEFAULT_TIME_ZONE);
  const zones=v2TimeZoneOptions();assert.equal(zones[0].value,"Asia/Kolkata");
  assert.equal(zones[0].label,"India — IST (Asia/Kolkata)");assert.equal(zones[1].value,"UTC");
  assert.equal(new Set(zones.map(zone=>zone.value)).size,zones.length);
  for(const zone of zones)assert.doesNotThrow(()=>new Intl.DateTimeFormat("en",{timeZone:zone.value}).format());
});
test("saved zones and legacy aliases remain selectable without being rewritten",()=>{
  for(const saved of ["UTC","America/New_York","Asia/Calcutta"]){assert.ok(v2TimeZoneOptions(saved).some(option=>option.value===saved));assert.ok(v2TimeZoneLabel(saved).includes(saved));}
  assert.ok(!v2TimeZoneOptions().some(option=>option.value==="Asia/Calcutta"));
});
test("India selection retains the exact IANA value and expected class schedule",()=>{
  const content=v2ContentFixture({date:"2026-12-21",startTime:"13:45",timeZone:V2_DEFAULT_TIME_ZONE});
  const schedule=v2Schedule(content);
  assert.equal(new Date(schedule.startAt).toISOString(),"2026-12-21T08:15:00.000Z");
  assert.equal(+new Date(schedule.endAt)-+new Date(schedule.startAt),240*60000);
});
