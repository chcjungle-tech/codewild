import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models } from "../lib/db.js";
import { pilotFixture } from "./pilot-fixture.mjs";
import { programSnapshot } from "../lib/week-one-program.js";

test("a released player can load the programme when old review/publication references are absent", {skip:!process.env.TEST_MONGODB_URI}, async()=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);
  uri.pathname=`/graduation_notice_${Date.now()}`;
  process.env.MONGODB_URI=uri.toString();
  try {
    const {gamers,cohortId}=await pilotFixture(1);
    const player=gamers[0];
    await models.WeekOneProgram.updateOne({_id:cohortId},{$set:{"data.progressionMode":"COMPLETION","data.flightGraduation":{policy:"FIVE_LEVEL_COMPLETION",entries:{[player._id]:{teamId:player.teamId,releasedAt:"2026-12-16T00:00:00Z"}},publications:[]}}});
    const result=await programSnapshot(player);
    assert.equal(result.graduation.own.status,"RELEASED");
    assert.ok(result.notifications.some(n=>n.id.includes("2026-12-16T00:00:00Z:RELEASED")));
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
