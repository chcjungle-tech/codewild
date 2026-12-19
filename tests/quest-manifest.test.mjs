import test from "node:test";
import assert from "node:assert/strict";
import manifest from "../app/manifest.js";
import {brand} from "../lib/brand.js";
import {readFile} from "node:fs/promises";
test("the existing branded manifest retains its landscape preference without a private offline service",async()=> {
  const value=manifest();assert.equal(value.name,brand.name);assert.equal(value.start_url,"/");assert.equal(value.orientation,"landscape");
  assert.equal(value.display,"standalone");assert.deepEqual(value.icons.map(i=>i.sizes),["192x192","512x512"]);
  const workerFiles=["components/QuestionQuest.js","components/GroupDiscussion.js","components/TeamMessages.js"];
  for(const file of workerFiles){const source=await readFile(file,"utf8");assert.ok(!source.includes("serviceWorker.register"));assert.ok(!source.includes("caches.open"));}
});
