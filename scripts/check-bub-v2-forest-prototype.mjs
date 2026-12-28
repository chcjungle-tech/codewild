// F1 visual acceptance only: owned browser, disposable profile, no DB or API.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { qaChrome } from "./qa-chrome.mjs";

const output = resolve("tmp/v2-forest-f1"), port = 3197, origin = `http://127.0.0.1:${port}`, route = "/bub-v2/forest-prototype";
await mkdir(output, { recursive: true });
let server, browser, logs = "";
const pages = [], checks = [], requests = [];
const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log(`PASS ${name}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, message, timeout = 40000) { const end = Date.now() + timeout; while (Date.now() < end) { if (await fn()) return; await pause(90); } throw new Error(message); }
function start(enabled) {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production", CODEWILD_BUILD_CHECK: "1", TENANCY_ENABLED: "false", VOW_PLAYER_PROTOTYPE: enabled ? "1" : "0" } });
  server.stdout.on("data", d => logs += d); server.stderr.on("data", d => logs += d);
}
async function stop() { if (server?.exitCode === null && server?.signalCode === null) { const done = new Promise(r => server.once("exit", r)); server.kill(); await done; } }
async function pageAt(width = 1440, height = 900) {
  const page = await browser.page({ width, height, mobile: false }); pages.push(page);
  page.listen(event => { if (event.method === "Network.requestWillBeSent") requests.push(event.params.request); });
  await page.command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  return page;
}
async function click(page, label) {
  const expr = `[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&!e.disabled&&(e.textContent.trim()===${JSON.stringify(label)}||e.getAttribute('aria-label')===${JSON.stringify(label)}||e.querySelector('strong')?.textContent.trim()===${JSON.stringify(label)}))`;
  await until(() => page.evaluate(`!!(${expr})`), `Missing button ${label}`);
  await page.evaluate(`(()=>{const button=${expr};button.focus();button.click();})()`);
  await pause(70);
}
async function scene(page, name) { await until(() => page.evaluate(`document.querySelector('.vfp-game')?.dataset.scene===${JSON.stringify(name)}&&!document.querySelector('.vfp-canopy.is-changing')`), `Scene ${name} not ready`); await pause(240); }
async function fits(page) { return page.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&[...document.querySelectorAll('.vfp-header button,.vfp-hud button,.vfp-workspace>footer button,.vfp-location-actions button')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"); }
try {
  start(true);
  await until(async () => { try { return (await fetch(origin + route)).ok; } catch { return false; } }, "Forest preview unavailable");
  browser = await qaChrome({ executable: "C:/Program Files/Google/Chrome/Application/chrome.exe", profile: resolve(".data/v2-forest-f1-chrome") });
  const page = await pageAt(); await page.navigate(origin + route);
  await until(() => page.evaluate("!!document.querySelector('.vfp-game')"), "PC preview did not hydrate");
  check("Isolated F1 demo is clearly labelled", await page.evaluate("document.body.innerText.includes('F1 VISUAL PROTOTYPE')&&document.body.innerText.includes('no real progress, timers or balances are changed')"));
  check("Deep forest artwork is loaded", await page.evaluate("getComputedStyle(document.querySelector('.vfp-region')).backgroundImage.includes('vow-deep-wild-fog-v1.webp')"));
  await until(() => page.evaluate("document.fonts.status==='loaded'&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)"), "Artwork or fonts unavailable");
  await page.screenshot(resolve(output, "01-deep-forest-1440.png"));
  check("Demo HUD separates energy, group credits and pending rewards", await page.evaluate("document.querySelector('.vfp-balances').innerText.includes('500')&&document.querySelector('.vfp-balances').innerText.includes('Pending')&&document.querySelector('.vfp-balances').innerText.includes('5 / 5')"));
  await click(page, "Explore Week 1");
  check("Week change uses canopy transition", await page.evaluate("!!document.querySelector('.vfp-canopy.is-changing')"));
  await scene(page, "week"); check("Week 1 shows three day destinations", await page.evaluate("document.querySelectorAll('.vfp-day').length===3"));
  check("Scene heading receives focus", await page.evaluate("document.activeElement===document.querySelector('.vfp-week h1')"));
  await page.screenshot(resolve(output, "02-week-1440.png"));
  await click(page, "Day 2 locked");
  check("Future day explains its lock without navigation", await page.evaluate("document.querySelector('dialog[open]')?.innerText.includes('Day 2')&&document.querySelector('.vfp-game').dataset.scene==='week'"));
  await page.command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await until(() => page.evaluate("!document.querySelector('dialog[open]')"), "Escape failed");
  check("Dialog restores keyboard focus", await page.evaluate("document.activeElement?.getAttribute('aria-label')==='Day 2 locked'"));
  await click(page, "Explore Day 1"); await scene(page, "trail");
  check("Trail includes all 12 locations", await page.evaluate("document.querySelectorAll('.vfp-node').length===12"));
  await until(()=>page.evaluate("document.querySelector('.vfp-terrain').complete&&document.querySelector('.vfp-terrain').naturalWidth>0"),"Overhead terrain did not load");
  check("Map uses the dedicated deep-forest asset",await page.evaluate("document.querySelector('.vfp-terrain').getAttribute('src')==='/images/vow-v2/deep-forest-overhead-v1.webp'"));
  check("Overhead terrain keeps map coordinates and image aligned", await page.evaluate("(()=>{const m=document.querySelector('.vfp-map').getBoundingClientRect(),i=document.querySelector('.vfp-terrain').getBoundingClientRect();return Math.abs(m.width/m.height-1.5)<.03&&Math.abs(i.width-m.width)<3&&Math.abs(i.height-m.height)<3&&getComputedStyle(document.querySelector('.vfp-map-area')).backgroundImage==='none';})()"));
  await page.screenshot(resolve(output, "03-trail-1440.png"));
  const position = await page.evaluate("document.querySelector('.vfp-explorer').getAttribute('style')");
  await click(page, "Preview Discovery");
  await until(()=>page.evaluate(`document.querySelector('.vfp-explorer').getAttribute('style')!==${JSON.stringify(position)}`),"Explorer did not start walking");
  check("Explorer walks through trail waypoints", await page.evaluate("document.querySelector('.vfp-explorer').classList.contains('is-walking')"));
  await until(()=>page.evaluate("document.querySelector('.vfp-explorer').getAttribute('aria-label')==='Explorer at Explorer’s desk'&&!document.querySelector('.vfp-explorer.is-walking')"),"Explorer did not reach destination");
  await click(page, "Open research workspace"); await scene(page, "activity");
  check("Research is a wide workspace with no live timer", await page.evaluate("document.querySelector('.vfp-workspace').clientWidth>innerWidth*.65&&document.querySelector('.vfp-demo-timer').innerText.includes('timer not running')"));
  await page.evaluate("document.querySelector('textarea').focus()"); await page.command("Input.insertText", { text: "My own findings from the deep forest." });
  await click(page, "Save demo draft"); check("Save shows clear positive feedback", await page.evaluate("document.querySelector('.vfp-toast[role=status]').innerText.includes('Demo draft saved')"));
  await click(page, "Back to trail"); await scene(page, "trail"); await click(page, "Open research workspace"); await scene(page, "activity");
  check("Draft survives map navigation", await page.evaluate("document.querySelector('textarea').value==='My own findings from the deep forest.'"));
  await click(page, "Preview submission"); await click(page, "Keep exploring");
  check("Submission preview keeps draft and does not invent rewards", await page.evaluate("document.querySelector('textarea').value==='My own findings from the deep forest.'&&document.querySelector('.vfp-pending').textContent==='Pending'"));
  await click(page, "Journey settings"); await click(page, "Reduced motion"); await click(page, "Close dialog");
  check("Reduced motion stops scenery and explorer animations", await page.evaluate("document.querySelector('.vfp-game').classList.contains('vfp-still')&&getComputedStyle(document.querySelector('.vfp-canopy')).transitionDuration==='0s'"));
  for (const [width, height] of [[1920,1080],[1440,900],[1280,720],[1024,600]]) {
    await page.command("Emulation.setDeviceMetricsOverride", { width, height, mobile: false, deviceScaleFactor: 1 });
    check(`Research controls fit PC ${width}×${height}`, await fits(page));
    check(`Research reading area stays usable at ${width}×${height}`, await page.evaluate("document.querySelector('.vfp-work-scroll').clientHeight>110"));
    await page.screenshot(resolve(output, `04-research-${width}.png`));
    await click(page, "Back to trail"); await scene(page, "trail");
    check(`Trail and controls fit PC ${width}×${height}`, await fits(page));
    check(`Trail markers stay on map at ${width}×${height}`, await page.evaluate("[...document.querySelectorAll('.vfp-node')].every(e=>{const r=e.getBoundingClientRect(),m=document.querySelector('.vfp-map-area').getBoundingClientRect();return r.left>=m.left&&r.right<=m.right&&r.top>=m.top&&r.bottom<=m.bottom;})"));
    await page.screenshot(resolve(output, `03-trail-${width}.png`));
    await click(page, "Open research workspace"); await scene(page, "activity");
  }
  await page.command("Emulation.setDeviceMetricsOverride", { width: 800, height: 900, mobile: false, deviceScaleFactor: 1 });
  await until(() => page.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='small-window'"), "Small PC gate missing");
  check("Small windows hide and disable gameplay", await page.evaluate("document.querySelector('.vpg-content').hidden&&document.querySelector('.vpg-content').inert"));
  await page.command("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, mobile: false, deviceScaleFactor: 1 });
  await until(() => page.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='ready'"), "PC did not resume");
  check("Window restore keeps draft", await page.evaluate("document.querySelector('textarea').value==='My own findings from the deep forest.'"));
  await page.command("Runtime.evaluate",{expression:"document.querySelector('[aria-label=\"Enter full screen\"]').click()",userGesture:true});
  await until(()=>page.evaluate("!!document.fullscreenElement"),"Full screen did not open");
  check("Full screen is available through a player action",await page.evaluate("document.fullscreenElement===document.documentElement"));
  await click(page,"Exit full screen"); await until(()=>page.evaluate("!document.fullscreenElement"),"Could not leave full screen");
  const phone = await pageAt(390,844);
  await phone.command("Network.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", platform: "iPhone" });
  await phone.navigate(origin + route); await until(() => phone.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"), "Phone gate missing");
  await phone.screenshot(resolve(output,"05-phone-blocked.png"));
  check("Phones see the PC restriction without a landscape overlay", await phone.evaluate("!document.querySelector('.vfp-game')&&!document.querySelector('.landscape-required[open]')&&document.body.innerText.includes('Your adventure belongs on a PC')"));
  const tablet=await pageAt();
  await tablet.command("Network.setUserAgentOverride",{userAgent:"Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",platform:"iPad"});
  await tablet.navigate(origin+route);await until(()=>tablet.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"),"Tablet gate missing");
  check("Wide tablets cannot mount gameplay",await tablet.evaluate("!document.querySelector('.vfp-game')&&document.body.innerText.includes('Your adventure belongs on a PC')"));
  const quiet = await pageAt(); await quiet.command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await quiet.navigate(origin+route);
  await until(() => quiet.evaluate("!!document.querySelector('.vfp-still')"), "OS reduced motion ignored"); check("System reduced motion respected", true);
  check("No browser runtime errors", pages.every(p=>p.errors.length===0));
  check("No API calls or mutations", requests.every(r=>!new URL(r.url).pathname.startsWith('/api/')&&r.method!=="POST"));
  await browser.close(); browser=null; await stop(); start(false);
  await until(async()=>{try{const r=await fetch(origin+route),body=await r.text();return r.status===404||body.includes('NEXT_HTTP_ERROR_FALLBACK;404');}catch{return false;}},"Production opt-in guard missing");
  check("Production prototype requires explicit opt-in",true);
  await writeFile(resolve(output,"results.json"),JSON.stringify({passed:checks.length,checks},null,2));
  console.log(JSON.stringify({passed:checks.length,output},null,2));
} finally { await browser?.close(); await stop(); await writeFile(resolve(output,"server.log"),logs); }
