import test from "node:test";
import assert from "node:assert/strict";
import {createForegroundUpdates} from "../lib/foreground-updates.js";
const settle=async()=>{for(let n=0;n<8;n++)await Promise.resolve();};
test("browser timers retain their required global receiver",async()=> {
  const saved=Object.fromEntries(["window","document","navigator","setTimeout","clearTimeout"].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const nativeSet=globalThis.setTimeout,nativeClear=globalThis.clearTimeout;
  let calls=0,transport;
  try {
    Object.defineProperty(globalThis,"window",{configurable:true,value:new EventTarget()});
    Object.defineProperty(globalThis,"document",{configurable:true,value:Object.assign(new EventTarget(),{visibilityState:"visible"})});
    Object.defineProperty(globalThis,"navigator",{configurable:true,value:{onLine:true}});
    globalThis.setTimeout=function(...args){assert.equal(this,globalThis);calls++;return nativeSet(...args);};
    globalThis.clearTimeout=function(...args){assert.equal(this,globalThis);return nativeClear(...args);};
    transport=createForegroundUpdates({read:async()=>{},watch:()=>()=>{}});await settle();assert.ok(calls>=2);transport.stop();
  }finally{transport?.stop();for(const [name,descriptor]of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}}
});
function harness(read,options={}) {
  const window=new EventTarget(),document=Object.assign(new EventTarget(),{visibilityState:"visible"}),navigator={onLine:true};
  const timers=new Map(),statuses=[],errors=[];let clock=0,id=0,end,ends=0;
  const env={window,document,navigator,setTimeout(fn,delay){const key=++id;timers.set(key,{fn,at:clock+delay});return key;},clearTimeout(key){timers.delete(key);}};
  const transport=createForegroundUpdates({read,env,onStatus:s=>statuses.push(s),onError:e=>errors.push(e),onSessionEnd:()=>ends++,watch:fn=>{end=fn;return ()=>end=null;},...options});
  return {transport,statuses,errors,env,timers,get ends(){return ends;},signOut(){end?.();},async tick(ms){clock+=ms;const due=[...timers].filter(([,v])=>v.at<=clock);for(const [key,timer]of due){if(timers.delete(key))timer.fn();}await settle();}};
}
test("foreground reads serialize, pause/cancel while hidden and refresh immediately on return/reconnect",async()=> {
  let calls=0,release,commits=0;
  const app=harness(async(signal,alive)=>{calls++;await new Promise(resolve=>release=resolve);if(alive())commits++;});
  assert.equal(calls,1);app.env.window.dispatchEvent(new Event("focus"));await app.tick(10000);assert.equal(calls,1);
  app.env.document.visibilityState="hidden";app.env.document.dispatchEvent(new Event("visibilitychange"));release();await settle();assert.equal(commits,0);
  app.env.document.visibilityState="visible";app.env.document.dispatchEvent(new Event("visibilitychange"));assert.equal(calls,2);release();await settle();assert.equal(commits,1);
  app.env.navigator.onLine=false;app.env.window.dispatchEvent(new Event("offline"));await app.tick(30000);assert.equal(calls,2);
  app.env.navigator.onLine=true;app.env.window.dispatchEvent(new Event("online"));assert.equal(calls,3);release();await settle();assert.equal(commits,2);
  app.transport.stop();assert.equal(app.timers.size,0);
});
test("read timeouts retry with bounded backoff; failed writes are never a transport operation",async()=> {
  let calls=0;
  const app=harness(signal=>{calls++;return new Promise((resolve,reject)=>signal.addEventListener("abort",()=>reject(new Error("Read timed out")),{once:true}));},{timeout:1000});
  await app.tick(1000);assert.equal(app.statuses.at(-1),"retrying");assert.equal(app.errors.length,1);
  await app.tick(7999);assert.equal(calls,1);await app.tick(1);assert.equal(calls,2);
  app.transport.stop();await settle();assert.equal(app.timers.size,0);
});
test("session ending or rejected authority stops reads and suppresses all late responses",async()=> {
  let release,commits=0;
  const app=harness(async(signal,alive)=>{await new Promise(resolve=>release=resolve);if(alive())commits++;});
  app.signOut();release();await settle();assert.equal(app.ends,1);assert.equal(commits,0);await app.tick(60000);assert.equal(app.timers.size,0);app.transport.stop();
  for(const status of [401,403,409]){const denied=harness(async()=>{throw Object.assign(new Error("Access changed"),{status});});await settle();assert.equal(denied.ends,1);assert.equal(denied.statuses.at(-1),"access-ended");await denied.transport.refresh();assert.equal(denied.ends,1);denied.transport.stop();}
});
test("back/forward cache restoration validates before displaying private content, and mutations postpone reads",async()=> {
  let blocked=true,calls=0;
  const app=harness(async()=>{calls++;},{blocked:()=>blocked});assert.equal(calls,0);await app.tick(250);assert.equal(calls,0);
  blocked=false;await app.tick(250);assert.equal(calls,1);app.env.window.dispatchEvent(new Event("pagehide"));assert.equal(app.statuses.at(-1),"paused");
  app.env.window.dispatchEvent(new Event("pageshow"));await settle();assert.equal(calls,2);assert.equal(app.statuses.at(-1),"live");app.transport.stop();
});

test("consumers can distinguish ordinary backgrounding from navigation without changing existing statuses",async()=>{
  const events=[];
  const app=harness(async()=>{},{onStatus:(status,context)=>events.push({status,reason:context?.reason})});await settle();
  app.env.document.visibilityState="hidden";app.env.document.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(events.at(-1),{status:"paused",reason:"background"});
  app.env.document.visibilityState="visible";app.env.document.dispatchEvent(new Event("visibilitychange"));await settle();
  assert.equal(events.at(-1).status,"live");
  app.env.window.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(events.at(-1),{status:"paused",reason:"pagehide"});
  app.env.window.dispatchEvent(new Event("pageshow"));await settle();assert.equal(events.at(-1).status,"live");
  app.transport.stop();assert.equal(app.timers.size,0);
});
