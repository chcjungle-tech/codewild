import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { qaChrome } from "./qa-chrome.mjs";
import { checkV2SidebarScroll } from "./check-bub-v2-sidebar-scroll.mjs";

// Called only by the disposable, real-password tenant HTTP harness.
export async function rehearseV2Navigation({ origin, ccCookie, signed, first, second, context, runId }) {
  const directory = resolve("tmp/bub-v2-ui-phase1"), checks = [], pages = [];
  await mkdir(directory, { recursive: true });
  const browser = await qaChrome({ executable: "C:/Program Files/Google/Chrome/Application/chrome.exe", profile: resolve(".data/bub-v2-ui-phase1-chrome") });
  const check = (name, value) => { assert.ok(value, name); checks.push({ name, status: "PASS" }); };
  const until = async (fn, message) => { const limit = Date.now() + 20000; while (Date.now() < limit) { if (await fn()) return; await new Promise(r => setTimeout(r, 160)); } throw new Error(message); };
  async function open(cookie, path, width = 1440) {
    const page = await browser.page({ width, height: 1000, mobile: width < 600 }); pages.push(page);
    for (const pair of cookie.split("; ")) { const position = pair.indexOf("="); if (position > 0) await page.command("Network.setCookie", { name: pair.slice(0,position), value: pair.slice(position+1), url: origin, httpOnly: true, sameSite: "Lax" }); }
    page.requests = []; page.listen(event => { if (event.method === "Network.requestWillBeSent") page.requests.push(new URL(event.params.request.url).pathname); });
    await page.navigate(origin + path); await ready(page); return page;
  }
  async function ready(page) { await until(() => page.evaluate("!!document.querySelector('.bubv2-heading button')&&Object.keys(document.querySelector('.bubv2-heading button')).some(key=>key.startsWith('__reactProps'))"), "V2 workspace did not hydrate."); }
  async function select(page) { await until(() => page.evaluate("!!document.querySelector('.bubv2-session,.bubv2-welcome,.bubv2-session-context')"), "Saved session missing."); await page.evaluate("document.querySelector('.bubv2-session')?.click()"); await until(() => page.evaluate("!!document.querySelector('.bubv2-welcome,.bubv2-session-context')"), "Session details missing."); }
  async function press(page,text) {
    await until(()=>page.evaluate(`!!Array.from(document.querySelectorAll('button')).find(b=>b.getClientRects().length&&!b.closest('[hidden]')&&(b.textContent.trim()===${JSON.stringify(text)}||b.getAttribute("aria-label")===${JSON.stringify(text)}))`),"Visible button missing: "+text);
    await page.evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.getClientRects().length&&!b.closest('[hidden]')&&(b.textContent.trim()===${JSON.stringify(text)}||b.getAttribute("aria-label")===${JSON.stringify(text)})).click()`);
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  async function ccRequirements(page){
    const value=label=>page.evaluate(`document.querySelector('${label==="Gamer Code of Conduct"?"textarea":""}[aria-label="${label}"]').value`);
    const fill=async(label,next)=>{await page.evaluate(`{const e=document.querySelector('${label==="Gamer Code of Conduct"?"textarea":""}[aria-label="${label}"]');Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(next)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}`);await new Promise(r=>setTimeout(r,60));};
    await press(page,'Handbook and SOD');await press(page,'Edit rules');
    const typedBefore=await value('Gamer Code of Conduct');
    await page.evaluate("{const e=document.querySelector('textarea[aria-label=\"Gamer Code of Conduct\"]');e.focus();e.setSelectionRange(e.value.length,e.value.length)}");
    await page.command('Input.insertText',{text:' Native typing probe.'});
    await new Promise(r=>setTimeout(r,100));
    check('CC can type normal text without the value being reset',await value('Gamer Code of Conduct')===typedBefore+' Native typing probe.');
    await fill('Gamer Code of Conduct',typedBefore);await press(page,'Class schedule');
    // The replacement session is intentionally unconfigured. Seed complete values
    // before testing segment increments; an incomplete native date has value ''.
    const original={date:await value('Class date')||'2026-12-18',startTime:await value('Class start time')||'09:00'};
    await fill('Class date',original.date);await fill('Class start time',original.startTime);
    for(const label of ['Class date','Class start time']){
      const before=await value(label);
      await page.command('Page.bringToFront');
      // Native segmented date/time controls need a selected segment, not just
      // element focus. Click the first segment as a real keyboard user would.
      const point=await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="${label}"]');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.left+24,y:r.top+r.height/2};})()`);
      await page.command('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
      await page.command('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
      for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
      await until(async()=>await value(label)!==before,'Native keyboard editing failed: '+label);
      check(label+' can be edited with the keyboard',await page.evaluate(`!document.querySelector('[aria-label="${label}"]').readOnly`));
    }
    const changed={date:await value('Class date'),startTime:await value('Class start time')};
    await press(page,'Refresh');await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),'Refresh still pending');
    check('Unsaved native date/time edits survive refresh',await value('Class date')===changed.date&&await value('Class start time')===changed.startTime);
    await press(page,'Save content draft');await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),'Schedule save still pending');
    check('Changed date and time persist through the authenticated API',await page.evaluate(`fetch('/api/cc-workspace/${first.id}/alpha/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(d=>d.day.draft.schedule.date===${JSON.stringify(changed.date)}&&d.day.draft.schedule.startTime===${JSON.stringify(changed.startTime)})`));
    await fill('Class date',original.date);await fill('Class start time',original.startTime);
    await press(page,'Discovery questions');await press(page,'Automobiles');await press(page,'Scenario 2');
    const prompt=await value('Scenario 2 prompt');await fill('Scenario 2 prompt','');
    await press(page,'Handbook and SOD');const code=await value('Gamer Code of Conduct');await fill('Gamer Code of Conduct','');
    await press(page,'View missing requirements');
    check('Required content is grouped into actionable sections',await page.evaluate("!!document.querySelector('[aria-label=\"Missing content sections\"]')&&document.querySelectorAll('.bubv2-requirement-cards article').length===1"));
    await press(page,'Automobiles (1)');await page.screenshot(resolve(directory,'cc-actionable-requirements.png'));
    for(const width of [390,320]){await page.command('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:true,deviceScaleFactor:1});check('Actionable requirements fit '+width+'px',await page.evaluate('document.documentElement.scrollWidth<=innerWidth'));await page.screenshot(resolve(directory,'cc-requirements-'+width+'.png'));}
    await page.command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});await press(page,'Edit scenario 2');
    check('Scenario fix closes the dialog and focuses the exact missing prompt',await page.evaluate("!document.querySelector('[role=dialog]')&&document.activeElement.getAttribute('aria-label')==='Scenario 2 prompt'"));
    await fill('Scenario 2 prompt',prompt);await press(page,'View missing requirements');await press(page,'Edit Gamer Code of Conduct');
    check('Handbook fix opens and focuses the right editor',await page.evaluate("document.activeElement.getAttribute('aria-label')==='Gamer Code of Conduct'"));
    await fill('Gamer Code of Conduct',code);
    check('Checklist progress updates before save',await page.evaluate("!document.querySelector('.bubv2-day-panel .bubv2-readiness-summary')"));
  }
  async function staffChecks(page,role) {
    check(role+" defaults to a compact overview without mounted editors",await page.evaluate("!!document.querySelector('.bubv2-staff-workspace')&&!document.querySelector('.bubv2-content-editor,.bubv2-daily-editor')"));
    await press(page,"Session and balance rules");
    check(role+" dialog body has safe inner padding",await page.evaluate("(()=>{const e=document.querySelector('.bubv2-dialog-body');const s=getComputedStyle(e);return Number.parseFloat(s.paddingLeft)>=16&&Number.parseFloat(s.paddingRight)>=16})()"));
    check(role+" info opens an accessible dialog",await page.evaluate("!!document.querySelector('[role=dialog][aria-modal=true]')&&document.querySelector('[role=dialog]').contains(document.activeElement)"));
    await page.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});
    check(role+" Escape closes guidance and returns focus",await page.evaluate("!document.querySelector('[role=dialog]')&&document.activeElement.textContent.includes('Session and balance rules')"));
    if(role==="CC") {
      await press(page,"Content");
      await ccRequirements(page);
      await press(page,"Class schedule");
      check("CC schedule fields keep space from the panel border",await page.evaluate("(()=>{const p=document.querySelector('.bubv2-day-panel').getBoundingClientRect();return Array.from(document.querySelectorAll('.bubv2-schedule-fields input')).every(e=>{const r=e.getBoundingClientRect();return r.left-p.left>=23&&p.right-r.right>=23})})()"));
      await page.evaluate("document.querySelector('.bubv2-day-panel').scrollIntoView()");await page.screenshot(resolve(directory,"cc-schedule-spacing.png"));
      await press(page,"Handbook and SOD");
      const selector=".bubv2-content-editor textarea";
      const original=await page.evaluate(`document.querySelector('${selector}').value`);
      await page.evaluate(`{const e=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,e.value+' Retained UI draft.');e.dispatchEvent(new Event('input',{bubbles:true}));}`);
      await press(page,"Groups");
      check("CC content pane is hidden and inert after navigation",await page.evaluate(`document.querySelector('[aria-label="Day 1 content editor"]').hidden&&document.querySelector('[aria-label="Day 1 content editor"]').inert`));
      await press(page,"Content");
      check("CC unsaved content survives section changes",await page.evaluate(`document.querySelector('${selector}').value.endsWith('Retained UI draft.')`));
      await page.evaluate("window.__originalConfirm=window.confirm;window.confirm=()=>false;{const e=document.querySelector('select[aria-label=\"Switch cohort\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'beta');e.dispatchEvent(new Event('change',{bubbles:true}));}window.confirm=window.__originalConfirm");
      check("CC scope navigation protects unsaved content",await page.evaluate("new URL(location.href).searchParams.get('cohortId')==='alpha'&&document.querySelector('select[aria-label=\"Switch cohort\"]').value==='alpha'"));
      await press(page,"Refresh");
      check("CC refresh retains unsaved content and selected section",await page.evaluate(`document.querySelector('${selector}').value.endsWith('Retained UI draft.')&&!document.querySelector('[aria-label="Day 1 content editor"]').hidden`));
      await page.evaluate(`{const e=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(original)});e.dispatchEvent(new Event('input',{bubbles:true}));}`);
      await press(page,"Save content draft");
      await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),"Draft save not finished");
      check("CC draft save persists through the backend",await page.evaluate("document.querySelector('.bubv2-status').textContent.includes('Content draft saved')"));
      await press(page,"Discovery questions");
      for(const genre of ["Automobiles","Nature","Economics","Space"]){await press(page,genre);for(const scenario of [1,2,3]){await press(page,"Scenario "+scenario);check(genre+" scenario "+scenario+" is the sole active scenario form",await page.evaluate("document.querySelectorAll('.bubv2-scenario-fields article').length===1"));}}
      await press(page,"Forest");for(const item of ["Network prompt","Cache prompt","Connection prompt","Discussion guide","Exploration cards"]) await press(page,item);
      await press(page,"Daily Five");
      for(const item of ["Worked example 1","Worked example 2","Question 1","Question 2","Question 3","Question 4","Question 5"]){await press(page,item);check("CC "+item+" opens a single editor",await page.evaluate("document.querySelectorAll('.bubv2-daily-editor form article').length===1"));}
      await press(page,"Reviews");for(const item of ["Conversation usability","Forest evidence","Daily Five results","Private assessment","Question Quest","EOD and notes"])await press(page,item);
      await press(page,"Rewards");await press(page,"Trophies");
      await page.evaluate("document.querySelector('[aria-label=\"Enable checkin trophy\"]').focus()");
      for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
      check('CC can toggle an initially clean checkbox with the keyboard',await page.evaluate("document.querySelector('[aria-label=\"Enable checkin trophy\"]').checked"));
      for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
      await press(page,'Baseline rubric');
      for(const [label,next,restored] of [['Criterion 1 label','Typed criterion',''],['Criterion 1 maximum','6','0']]){
        await page.evaluate(`document.querySelector('[aria-label="${label}"]').focus()`);
        for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});
        await page.command('Input.insertText',{text:next});
        check(label+' accepts real typing',await page.evaluate(`document.querySelector('[aria-label="${label}"]').value===${JSON.stringify(next)}`));
        for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});
        if(restored)await page.command('Input.insertText',{text:restored});else for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
      }
      await press(page,'Save rubric and reward draft');await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),'Policy save pending');
      for(const item of ["Baseline rubric","Weekly allocation","Trophies","Seeds and evidence"])await press(page,item);
      for(const item of ["Mastery review","Settlement","Transactions"])await press(page,item);
    } else {
      await press(page,"Learners");
      await page.evaluate("window.__savedFetch=window.fetch;window.__refreshGate=new Promise(resolve=>window.__releaseRefresh=resolve);window.fetch=async(...args)=>{await window.__refreshGate;return window.__savedFetch(...args)}");
      await press(page,"Refresh");
      check("MC learner and group selectors visibly disable during refresh",await page.evaluate("Array.from(document.querySelectorAll('.bubv2-roster-rows button,.bubv2-group-selector button')).every(e=>e.disabled)"));
      await page.evaluate("window.__releaseRefresh();window.fetch=window.__savedFetch");
      await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),"Controlled MC refresh did not finish");
      for(const item of ["Induction","Discovery","Forest","Daily Five","Browser access"]) await press(page,item);
      await press(page,"Releases");for(const item of ["Induction and SOD","Forest stages","Examples and quiz"])await press(page,item);
      check("MC releases do not stack learner review forms",await page.evaluate("!Array.from(document.querySelectorAll('.bubv2-daily-attempt-grid')).some(e=>e.getClientRects().length)"));
      await press(page,"Questions");await press(page,"Close day");
    }
    if(role==="CC"){await press(page,"Content");await press(page,"Daily Five");await press(page,"Worked example 1");}
    else {await press(page,"Learners");await press(page,"Induction");}
    for(const width of [1440,1024,768,390,320]){
      await page.command("Emulation.setDeviceMetricsOverride",{width,height:900,mobile:width<600,deviceScaleFactor:1});
      check(role+" fields and buttons are inset at "+width+"px",await page.evaluate("Array.from(document.querySelectorAll('.bubv2-staff-panel')).filter(p=>p.getClientRects().length).every(p=>{const b=p.getBoundingClientRect(),body=p.querySelector('.bubv2-panel-body'),s=getComputedStyle(body);return parseFloat(s.paddingLeft)>=16&&parseFloat(s.paddingRight)>=16&&Array.from(body.querySelectorAll('input:not([type=checkbox]),textarea,button')).filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left-b.left>=15&&b.right-r.right>=15})})"));
      check(role+" active task fits "+width+"px",await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
      if(width===1440||width===390){await page.evaluate(role==="CC"?"document.querySelector('.bubv2-daily-editor').scrollIntoView()":"document.querySelector('[aria-label=\"Induction receipts and support\"]').scrollIntoView()");await page.screenshot(resolve(directory,role.toLowerCase()+"-task-"+width+".png"));}
    }
    await press(page,"Change session");
    check(role+" modal buttons keep a safe edge inset on mobile",await page.evaluate("(()=>{const d=document.querySelector('[role=dialog]').getBoundingClientRect();return Array.from(document.querySelectorAll('.bubv2-dialog-body .btn')).every(e=>{const r=e.getBoundingClientRect();return r.left-d.left>=15&&d.right-r.right>=15})})()"));
    await page.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});
    if(role==="CC"){await press(page,"Example and quiz guidance");await page.screenshot(resolve(directory,"cc-info-mobile.png"));check("CC guidance fits a narrow viewport",await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));await page.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});}
    await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
    await press(page,role==="CC"?"Overview":"Today");
    await page.evaluate("scrollTo(0,0)");
  }
  async function chooseScope(page, label, value) {
    await until(() => page.evaluate(`!!document.querySelector('select[aria-label="${label}"] option[value="${value}"]')`), "Scope option missing.");
    await page.evaluate(`{const node=document.querySelector('select[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await until(() => page.evaluate(`new URL(location.href).searchParams.get(${JSON.stringify(label === "Switch college" ? "collegeId" : "cohortId")})===${JSON.stringify(value)}`), "Scope switch did not preserve the V2 route.");
    await ready(page);
  }
  try {
    await context.models.Cohort.create({ _id: "beta", name: "UI Beta cohort", college: "Navigation QA", startDate: "2026-12-18" });
    const cc = await open(ccCookie, `/bub-v2/day1?collegeId=${first.id}&cohortId=alpha`); await select(cc);
    check("Global CC retains the existing CMS frame and visible college/cohort controls", await cc.evaluate("!!document.querySelector('.cms-sidebar')&&document.querySelectorAll('header.cms-topbar').length===1&&!!document.querySelector('[aria-label=\"Switch college\"]')&&!!document.querySelector('[aria-label=\"Switch cohort\"]')"));
    check("CC workspace links retain the selected college and cohort", await cc.evaluate(`document.querySelector('.cms-sidebar a[href$="/dashboard"]')?.getAttribute('href')==='/platform/colleges/${first.id}/workspace/alpha/dashboard'`));
    check("V2 summary is compact and uses the prepared run", await cc.evaluate("document.querySelector('.bubv2-session-context h2')?.textContent.includes('VOW password')&&document.querySelector('.bubv2-session-context').getBoundingClientRect().height<240"));
    await checkV2SidebarScroll({page:cc,role:"CC",check,until,directory});
    await staffChecks(cc,"CC");
    await cc.screenshot(resolve(directory,"cc-desktop.png"));
    await chooseScope(cc,"Switch cohort","beta");
    check("CC cohort switch stays on V2 with the new cohort and no previous learner content", await cc.evaluate("location.pathname==='/bub-v2/day1'&&document.querySelector('[aria-label=\"Switch cohort\"]')?.value==='beta'&&!document.querySelector('.bubv2-welcome,.bubv2-session-context')"));
    await chooseScope(cc,"Switch cohort","alpha"); await select(cc);
    await chooseScope(cc,"Switch college",second.id);
    check("CC college switch stays on V2 and does not retain another college's session", await cc.evaluate(`location.pathname==='/bub-v2/day1'&&new URL(location.href).searchParams.get('collegeId')==='${second.id}'&&!document.querySelector('.bubv2-welcome,.bubv2-session-context')&&!document.querySelector('.bubv2-session')`));
    await chooseScope(cc,"Switch college",first.id); await select(cc);
    for (const width of [768,390,320]) {
      await cc.command("Emulation.setDeviceMetricsOverride", { width, height: 900, mobile: width < 600, deviceScaleFactor: 1 });
      check(`Global CC layout fits ${width}px`, await cc.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    }
    await cc.evaluate("document.querySelector('[aria-label=\"Open CMS navigation\"]').click()");
    await until(()=>cc.evaluate("document.querySelector('.cms-sidebar').classList.contains('is-open')"),"CC mobile menu did not open.");
    check("CC mobile navigation keeps the same college-scoped workspace links",await cc.evaluate(`!!document.querySelector('.cms-sidebar a[href="/platform/colleges/${first.id}/workspace/alpha/dashboard"]')`));
    await cc.command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
    await until(()=>cc.evaluate("!document.querySelector('.cms-sidebar').classList.contains('is-open')"),"CC Escape did not close navigation.");
    await cc.screenshot(resolve(directory,"cc-mobile.png"));

    for (const [label,id,prefix] of [["MC","mc","commander"],["Player","g0","gamer"]]) {
      const page = await open(signed[id], "/c/v2-http-college-a/bub-v2/day1"); await select(page);
      if(label==="Player"){
        check("Player gets the VOW game frame and college context",await page.evaluate("!!document.querySelector('.vpp-live')&&document.querySelectorAll('.vpp-topbar').length===1&&document.querySelector('.vpp-live-scope').textContent.includes('V2 HTTP College A')"));
        check("Player college-scoped link opens V2 Day 1",await page.evaluate("location.pathname==='/c/v2-http-college-a/bub-v2/day1'"));
        check("Player return link retains explicit access to the original workspace",await page.evaluate("document.querySelector('.vpp-brand').getAttribute('href')==='/c/v2-http-college-a/gamer/dashboard?journey=v1'"));
        check("Player game does not load V1 state or reward HUDs",!page.requests.some(p=>/\/api\/(?:state|attendance|week-one)(?:\/|$)/.test(p))&&await page.evaluate("!document.querySelector('.hp-pips,.player-energy,.player-header-rewards')"));
        check("Player opens the expedition with Week and Day navigation",await page.evaluate("document.querySelector('.vpp-world')?.dataset.scene==='journey'&&document.querySelectorAll('.vpp-game-navigation button').length===3"));
        await press(page,"Show Day 1");
        await until(()=>page.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Day 1 did not open");
        await page.evaluate("document.querySelector('[aria-label=\"Back to Week 1\"]').click()");
        await until(()=>page.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Week map did not open");
        await press(page,"Board Day 1");
        await until(()=>page.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Player clouds did not finish");
        check("Player keeps an honest unopened-day state",await page.evaluate("document.body.innerText.includes('Waiting for MC to open the approved day')"));
        for(const width of [1440,1024,768,390,320]){await page.command("Emulation.setDeviceMetricsOverride",{width,height:844,mobile:width<600,deviceScaleFactor:1});await until(()=>page.evaluate(`document.querySelector('.vpg-root').dataset.deviceState==='${width>=1024?"ready":"small-window"}'`),"PC size gate did not settle");check(`Player ${width>=1024?"game":"PC-only size message"} fits ${width}px`,await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));}
        await page.screenshot(resolve(directory,"player-small-window.png"));
        await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
        await until(()=>page.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),"PC game did not resume");
        await page.evaluate("document.querySelector('[aria-label=\"Journey settings\"]').click()");
        check("Player settings expose explicit motion controls and logout",await page.evaluate("document.querySelector('.vpp-dialog[open]').textContent.includes('Use device setting')&&!!document.querySelector('.vpp-dialog[open] .nav-logout')"));
        await page.evaluate("document.querySelector('.vpp-dialog[open] .nav-logout').click()");
        await until(()=>page.evaluate("!document.querySelector('.vpp-world')"),"Player logout did not clear its journey");
        check("Player logout clears the private game after a real college login",await page.evaluate("!document.querySelector('.vpp-world,.vpp-hud')"));
        continue;
      }
      if (label === "MC") {await checkV2SidebarScroll({page,role:"MC",check,until,directory});await staffChecks(page,"MC");}
      check(`${label} gets the VOW sidebar, one topbar and the college/cohort context`, await page.evaluate("!!document.querySelector('.sidebar')&&document.querySelectorAll('.workspace>.topbar').length===1&&document.querySelector('.bubv2-scope-bar').textContent.includes('V2 HTTP College A')"));
      check(`${label} dashboard and active V2 links retain the college path`, await page.evaluate(`!!document.querySelector('a[href="/c/v2-http-college-a/${prefix}/dashboard"]')&&document.querySelector('a[aria-current="page"]')?.getAttribute('href')==='/c/v2-http-college-a/bub-v2/day1'`));
      check(`${label} only uses V2 data requests in the Day 1 shell`, !page.requests.some(p => /\/api\/(?:state|attendance|week-one)(?:\/|$)/.test(p)));
      check(`${label} has no V1 reward/life HUD mounted`, await page.evaluate("!document.querySelector('.hp-pips,.player-energy,.player-header-rewards')"));
      check(`${label} desktop has no horizontal overflow`, await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
      await page.screenshot(resolve(directory,`${label.toLowerCase()}-desktop.png`));
      await page.evaluate("document.querySelector('a[aria-current=page]').click()"); await ready(page); await select(page);
      check(`${label} can re-enter V2 through the active navigation link`, await page.evaluate("location.pathname==='/c/v2-http-college-a/bub-v2/day1'&&!!document.querySelector('.bubv2-welcome,.bubv2-session-context')"));
      await page.evaluate(`document.querySelector('a[href="/c/v2-http-college-a/${prefix}/dashboard"]').click()`);
      await until(()=>page.evaluate(`location.pathname.startsWith('/c/v2-http-college-a/${prefix}/')&&!!document.querySelector('.arena')`),`${label} dashboard navigation did not load the role workspace.`);
      check(`${label} can open the existing role workspace`,await page.evaluate(`location.pathname.startsWith('/c/v2-http-college-a/${prefix}/')`));
      await until(()=>page.evaluate("!!document.querySelector('a[href=\"/c/v2-http-college-a/bub-v2/day1\"]')"),`${label} role workspace has no V2 return link.`);
      await page.evaluate("document.querySelector('a[href=\"/c/v2-http-college-a/bub-v2/day1\"]').click()");await ready(page);await select(page);
      check(`${label} can return from the role workspace into the scoped V2 page`,await page.evaluate("location.pathname==='/c/v2-http-college-a/bub-v2/day1'&&!!document.querySelector('.bubv2-welcome,.bubv2-session-context')"));
      await page.command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
      await until(() => page.evaluate("document.querySelector('#bubv2-navigation').inert"), "Closed mobile navigation must be inert.");
      await page.evaluate("document.querySelector('[aria-label=\"Open navigation\"]').click()");
      await until(() => page.evaluate("document.querySelector('[aria-label=\"Open navigation\"]').getAttribute('aria-expanded')==='true'&&!document.querySelector('#bubv2-navigation').inert"), "Mobile menu did not open.");
      check(`${label} mobile navigation opens and contains the same scoped links`, await page.evaluate("document.querySelector('#bubv2-navigation').classList.contains('open')&&!!document.querySelector('#bubv2-navigation a[aria-current=page]')"));
      await page.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",modifiers:8});
      check(`${label} mobile menu traps reverse Tab inside navigation`,await page.evaluate("document.activeElement?.classList.contains('nav-logout')"));
      await page.command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
      await until(() => page.evaluate("document.querySelector('[aria-label=\"Open navigation\"]').getAttribute('aria-expanded')==='false'"), "Escape did not close navigation.");
      check(`${label} Escape closes navigation and restores focus`, await page.evaluate("document.activeElement?.getAttribute('aria-label')==='Open navigation'&&document.querySelector('#bubv2-navigation').inert"));
      for (const width of [768,390,320]) {
        await page.command("Emulation.setDeviceMetricsOverride", { width, height: 844, mobile: width < 600, deviceScaleFactor: 1 });
        check(`${label} layout fits ${width}px`, await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
      }
      await page.screenshot(resolve(directory,`${label.toLowerCase()}-mobile.png`));
      if(label === "MC") await press(page,"Releases");
      check(`${label} rendering preserves activity panels and controls`, await page.evaluate(label === "MC" ? "!!document.querySelector('.bubv2-mc-opening')" : "document.body.innerText.includes('Waiting for Day 1 to open')"));
      await page.evaluate("document.querySelector('.bubv2-menu-toggle').click()");
      await until(() => page.evaluate("!document.querySelector('#bubv2-navigation').inert"), "Menu not ready for logout.");
      await page.evaluate("document.querySelector('.nav-logout').click()");
      await until(() => page.evaluate("!document.querySelector('.bubv2-welcome,.bubv2-session-context')"), "Logout did not remove private session details.");
      check(`${label} logout clears the V2 workspace`, await page.evaluate("!document.querySelector('.bubv2-welcome,.bubv2-session-context')&&!document.querySelector('.bubv2-day-register')"));
    }
    check("Global CC shell never loads V1 game state", !cc.requests.some(p=>/\/api\/(?:cc-workspace\/[^/]+\/[^/]+\/)?state$/.test(p)));
    check("All role navigation runs have zero client runtime errors", pages.every(page=>!page.errors.length));
    await writeFile(resolve(directory,"results.json"),JSON.stringify({passed:checks.length,checks,scope:"Real-password disposable tenant navigation, not a live college reset or release."},null,2));
    return { passed: checks.length, directory };
  } catch(error) {
    await writeFile(resolve(directory,"failure.json"),JSON.stringify({message:error.message,checks,errors:pages.flatMap(page=>page.errors)},null,2));
    for(let i=0;i<pages.length;i++)await pages[i].screenshot(resolve(directory,`failure-${i}.png`)).catch(()=>{});
    throw error;
  } finally { await browser.close(); }
}
