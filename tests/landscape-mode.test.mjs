import test from "node:test";
import assert from "node:assert/strict";
import { requestLandscapeMode } from "../lib/landscape-mode.js";
import manifest from "../app/manifest.js";

test("installed app requests landscape on launch", () => {
  assert.equal(manifest().orientation, "landscape");
});
test("automatic lock tries landscape without opening fullscreen", async () => {
  let locks = [], fullscreen = 0;
  const result = await requestLandscapeMode({orientation:{lock:async value=>locks.push(value)},root:{requestFullscreen:async()=>fullscreen++}});
  assert.equal(result, "locked"); assert.deepEqual(locks,["landscape"]); assert.equal(fullscreen,0);
});
test("the explicit entry action enters fullscreen before locking", async () => {
  const calls=[];
  assert.equal(await requestLandscapeMode({orientation:{lock:async value=>calls.push(value)},root:{requestFullscreen:async()=>calls.push("fullscreen")},enterFullscreen:true}),"locked");
  assert.deepEqual(calls,["fullscreen","landscape"]);
});
test("unsupported browsers and denied requests leave a usable manual fallback", async () => {
  assert.equal(await requestLandscapeMode({orientation:{}}),"unsupported");
  assert.equal(await requestLandscapeMode({orientation:{lock:async()=>{throw Error("denied")}},root:{requestFullscreen:async()=>{throw Error("blocked")}},enterFullscreen:true}),"manual");
  assert.equal(await requestLandscapeMode({orientation:{lock:async()=>{}},root:{requestFullscreen:async()=>{throw Error("not needed in installed app")}},enterFullscreen:true}),"locked");
});
test("re-entering fullscreen is skipped when it is already active", async () => {
  assert.equal(await requestLandscapeMode({orientation:{lock:async()=>{}},root:{requestFullscreen:async()=>{throw Error("must not run")}},fullscreen:true,enterFullscreen:true}),"locked");
});
