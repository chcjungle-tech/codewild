import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import React from "react";
import {
  publicFoundation,
  foundationFiles,
} from "../lib/academy-foundation-project.js";
import {
  individualVersion,
  teamFoundationVersion,
  guidedStarterMode,
  assignmentRole,
} from "../lib/academy-foundation.js";
import { academyTaskGuides } from "../lib/academy-task-guidance.js";
import {
  draftIdentity,
  readFoundationDraft,
} from "../lib/foundation-drafts.js";

function find(node, predicate) {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = find(child, predicate);
      if (match) return match;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  return predicate(node) ? node : find(node.props?.children, predicate);
}
function label(node) {
  return typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(label).join("")
      : node?.props
        ? label(node.props.children)
        : "";
}

test("Code Lab stays on the Play link's level even when old selection state names another level", async () => {
  const render=await componentHarness("components/PhaseTwoAcademy.js");
  const user={_id:"player",teamId:"crew",role:"GAMER"};
  const work={_id:"chosen",level:3,userId:user._id,kind:"BUILD",state:"WORKING",canWork:true,feature:"Notes"};
  const props={user,teamId:"crew",initialLevel:3,initialWorkId:work._id,codeLab:true};
  render(props);
  render.state[2]={enrolled:true,levels:[{number:1,name:"Earlier level",unlocked:true},{number:3,name:"Chosen level",kind:"BUILD",unlocked:true}],works:[work],members:[user]};
  render.state[3]=1;
  render.state[4]=work._id;
  let tree=render(props);
  assert.ok(find(tree,n=>n.props?.level===3&&n.props?.userId===user._id));
  assert.equal(find(tree,n=>n.props?.['aria-label']==="Full-stack levels"),null);
  render.state[2]={...render.state[2],levels:[{number:1,name:"Earlier level",unlocked:true}]};
  tree=render(props);
  assert.match(label(tree),/Level unavailable/);
  assert.equal(find(tree,n=>n.props?.['aria-label']==="Full-stack levels"),null);
});

test("viewing a submitted alumni task leaves other working files editable through server grants", async()=>{
 const render=await componentHarness('components/PhaseTwoAcademy.js');
 const user={_id:'player',teamId:'crew',role:'GAMER'};
 const work={_id:'submitted',level:3,userId:user._id,kind:'BUILD',state:'REVIEW',canWork:true,feature:'Register'};
 const props={user,teamId:'crew',initialLevel:3,initialWorkId:work._id,codeLab:true};
 render(props);
 render.state[2]={enrolled:true,levels:[{number:3,name:'Onboarding',kind:'BUILD',version:'alumni-onboarding-v1',unlocked:true}],works:[work],members:[user]};
 render.state[4]=work._id;
 const studio=find(render(props),n=>n.props?.projectKey==='alumni-onboarding-v1');
 assert.ok(studio);assert.equal(studio.props.staff,false,'selected submission must not lock every file');
});

test("later project levels keep Code Lab focused on the selected feature and its evidence", async () => {
  for (const number of [3, 6, 10]) {
    const render = await componentHarness("components/PhaseTwoAcademy.js");
    const user = { _id: "player", teamId: "crew", role: "GAMER" };
    const work = { _id: `feature-${number}`, level: number, userId: user._id,
      kind: "BUILD", state: "WORKING", canWork: true, feature: "Notes", version: 2 };
    const props = { user, teamId: "crew", initialLevel: number, initialWorkId: work._id, codeLab: true };
    render(props);
    render.state[2] = { enrolled: true, levels: [{ number, kind: "BUILD", name: "Build notes", unlocked: true, criteria: ["Verify ownership"] }], works: [work], members: [user] };
    render.state[3] = number;
    render.state[4] = work._id;
    let tree = render(props);
    const studio = find(tree, n => n.props?.teamId === "crew" && n.props?.userId === user._id && n.props?.level === number);
    assert.ok(studio, `Level ${number} opens its shared project`);
    assert.equal(studio.props.staff, false);
    assert.equal(button(tree, "Rewards"), null);
    assert.equal(button(tree, "Tasks"), null);
    assert.equal(button(tree, "Hand in task"),null,"submission does not need a separate page-opening action");
    const submission = find(tree, n => n.props?.work?._id === work._id && n.props?.run);
    assert.ok(submission, "The evidence panel stays bound to the selected saved work");
    assert.equal(submission.props.player, user);
    let saves=0;
    studio.props.onRegisterSave(()=>{saves++;});
    await submission.props.onBeforeSubmit();
    assert.equal(saves,1,"the inline submit controls save the visible editor first");
  }
});

test("retrying an initial workspace read restores the requested task rather than choosing another task", async () => {
  const previous = globalThis.fetch;
  const user = { _id: "me", teamId: "crew", role: "GAMER" };
  const work = { _id: "requested", level: 1, userId: "me", kind: "FOUNDATION", state: "WORKING", canWork: true, puzzle: { files: {}, requirements: [] } };
  try {
    globalThis.fetch = async () => Response.json({ enrolled: true, levels: [{number:1,kind:"FOUNDATION",unlocked:true}], works:[{...work,_id:"earlier"},work],members:[user] });
    const render = await componentHarness("components/PhaseTwoAcademy.js");
    const props = { user, codeLab:true, initialLevel:1, initialWorkId:work._id };
    render(props); render.state[6] = "Temporary read failure";
    await button(render(props), "Try again").props.onClick();
    assert.equal(render.state[4], work._id);
    assert.ok(find(render(props), n => n.props?.work?._id === work._id));
  } finally { globalThis.fetch = previous; }
});

test("Objectives retry and quit open the avatar and acknowledge before a stalled refresh",async()=>{
  const originalFetch=globalThis.fetch;
  for(const action of ["RETRY_LEVEL","CANCEL_RETRY"]){
    let rejectRead;
    const response=action==="RETRY_LEVEL"?{retried:true,workId:"new-retry",attempt:1,balance:{hp:5,energy:2},energySpent:1}:{cancelled:true,workId:"own",attempt:1,discardedWorks:[]};
    globalThis.fetch=async(_url,init)=>init.method==="POST"?Response.json(response):new Promise((resolve,reject)=>{rejectRead=reject;});
    try{
      const render=await componentHarness("components/PhaseTwoAcademy.js");
      const user={_id:"player",teamId:"team",role:"GAMER"},props={user,teamId:"team",initialLevel:1,embedded:true,objectiveMode:true,onProgress(){throw Error("Unrelated progress refresh failed");}};
      render(props);
      render.state[2]={enrolled:true,enrollmentVersion:3,members:[user],levels:[{number:1,kind:"FOUNDATION",name:"Camp",unlocked:true}],works:[{_id:"own",userId:"player",level:1,state:"ACCEPTED",canWork:true,puzzle:{files:{"camp.js":"Accepted"}}}]};
      render.state[4]="own";
      let tree=render(props);
      const panel=find(tree,n=>typeof n.props?.onAskRetry==="function");
      panel.props.onAskRetry({mode:action==="RETRY_LEVEL"?"start":"quit",level:1,attempt:1});
      tree=render(props);
      const avatar=find(tree,n=>n.props?.request?.mode&&n.props?.run);
      assert.ok(avatar);assert.equal(render.state[10],null,"The dialog closes so the avatar is interactive on the page");
      let timer;const acknowledged=await Promise.race([avatar.props.run({action,level:1,attempt:1,version:3}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Retry acknowledgement waited for refresh")),1000);})]).finally(()=>clearTimeout(timer));
      assert.deepEqual(acknowledged,response);
      rejectRead(Error("Read unavailable"));await new Promise(resolve=>setImmediate(resolve));
      assert.match(render.state[6],action==="RETRY_LEVEL"?/Retry started and energy was charged/:/Retry was quit/);
    }finally{rejectRead?.(Error("Test finished"));globalThis.fetch=originalFetch;}
  }
});
const button = (tree, name) =>
  find(tree, (node) => node.type === "button" && label(node) === name);

test("HTML Run app opens the actual isolated screen without waiting for a Node provider", async () => {
  const render = await componentHarness("components/FoundationRuntime.js");
  const files = { "public/assignment.json": JSON.stringify({ kind: "html", file: "public/camp.html" }), "public/camp.html": '<h1>My actual draft</h1><input aria-label="Crew name">' };
  const props = { files, level: 1 };
  await button(render(props), "Run app").props.onClick();
  let tree = render(props);
  assert.match(label(tree), /Screen preview ready/);
  const preview = find(tree, node => node.props?.title === "Private HTML\/CSS screen preview");
  assert.match(preview.props.srcDoc, /My actual draft/);
  assert.equal(preview.props.srcDocSandbox, "");
  assert.equal(button(tree, "Test runtime").props.disabled, false);
  button(tree, "Stop").props.onClick();
  tree = render(props);
  assert.equal(find(tree, node => node.props?.title === "Private HTML\/CSS screen preview"), null);
});

test("accepted Code Lab tasks show a saved completion and a next-objective action instead of waiting for automatic navigation", async () => {
  const render = await componentHarness("components/FoundationMission.js");
  const props = { work: { _id: "completed", userId: "own", level: 1, taskIndex: 0, state: "ACCEPTED", canWork: false, version: 2,
    puzzle: { files: { "camp.js": "saved repair" }, requirements: [] }, result: { passed: true } },
    workspaceOnly: true, staff: false, busy: false, player: { _id: "own" } };
  let tree = render(props);
  assert.match(label(tree), /Task 1 completed/);
  assert.equal(button(tree, "Submit task"), null);
  assert.equal(find(tree, node => node.props?.href === "/gamer/objectives?level=1").props.children, "View next objective");
  render.state[6] = "debrief";
  render.state[5] = "Investigation accepted. Opening your next task…";
  tree = render(props);
  assert.ok(find(tree, node => node.props?.title === "Task completed"));
  assert.match(label(tree), /Your repair and explanation are saved/);
  assert.doesNotMatch(label(tree), /Opening your next task/);
  assert.ok(find(tree, node => node.props?.href === "/gamer/objectives?level=1"));
});

test("typing explanation notes during a check keeps the valid result and leaves the notes unsaved", async () => {
  const render = await componentHarness("components/FoundationMission.js");
  const files = { "camp.js": "const repair = 'kept';" };
  const work = {
    _id: "notes-check",
    userId: "own",
    level: 1,
    taskIndex: 0,
    kind: "FOUNDATION",
    state: "WORKING",
    canWork: true,
    version: 0,
    puzzle: { files, requirements: [], affectedFiles: ["camp.js"] },
  };
  let resolve;
  const props = {
    work,
    staff: false,
    busy: false,
    player: { _id: "own" },
    run: () => new Promise((done) => (resolve = done)),
  };
  let tree = render(props);
  button(tree, "Submit task").props.onClick();
  tree = render(props);
  const complete = find(
    tree,
    (node) => node.type === "button" && label(node).includes("Complete task"),
  );
  const pending = complete.props.onClick();
  const textarea = find(tree, (node) => node.type === "textarea");
  textarea.props.onChange({
    target: {
      value:
        "I traced the input and repaired the behaviour while the check was running.",
    },
  });
  tree = render(props);
  resolve({
    work: { ...work, version: 1, result: { passed: true, checks: [] } },
    result: { passed: true, checks: [] },
  });
  await pending;
  tree = render(props);
  assert.equal(render.state[3].passed, true);
  assert.equal(
    render.state[4],
    true,
    "new notes still need their own server save/submission",
  );
  assert.match(render.state[2], /check was running/);
});

test("Code Lab delivers check and submit acknowledgements before a stalled refresh and retains them after refresh failure", async () => {
  const oldFetch = globalThis.fetch;
  for (const action of ["RUN_REPAIR", "SUBMIT"]) {
    let rejectRefresh;
    const player = { _id: "player", teamId: "team", role: "GAMER" },
      work = {
        _id: "own",
        userId: "player",
        level: 1,
        kind: "FOUNDATION",
        state: "WORKING",
        canWork: true,
        taskIndex: 0,
        version: 0,
        puzzle: { files: { "camp.js": "unchanged source" }, requirements: [] },
      };
    const response = {
      work: {
        ...work,
        version: 1,
        state: action === "SUBMIT" ? "ACCEPTED" : "WORKING",
        result: { passed: true, checks: [] },
      },
      result: { passed: true, checks: [] },
    };
    const requests = [];
    globalThis.fetch = async (_url, init) => {
      requests.push(init.method || "GET");
      if (init.method === "POST") return Response.json(response);
      return new Promise((_resolve, reject) => {
        rejectRefresh = reject;
      });
    };
    try {
      const render = await componentHarness("components/PhaseTwoAcademy.js");
      const props = {
        user: player,
        teamId: "team",
        initialLevel: 1,
        embedded: true,
        codeLab: true,
      };
      render(props);
      render.state[2] = {
        enrolled: true,
        levels: [
          { number: 1, kind: "FOUNDATION", name: "Camp", unlocked: true },
        ],
        works: [work],
        members: [player],
      };
      render.state[4] = "own";
      const mission = find(
        render(props),
        (node) => node.props?.work?._id === "own" && node.props?.run,
      );
      let timer;
      const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(
          () => reject(Error("action incorrectly waited for refresh")),
          1000,
        );
      });
      const acknowledged = await Promise.race([
        mission.props.run({
          action,
          workId: "own",
          version: 0,
          files: work.puzzle.files,
        }),
        timeout,
      ]).finally(() => clearTimeout(timer));
      assert.equal(acknowledged.work.version, 1);
      assert.equal(
        render.state[5],
        false,
        "background read must not disable Check/Submit",
      );
      assert.equal(render.state[2].works[0].state, response.work.state);
      assert.equal(render.state[2].works[0].result.passed, true);
      if (action === "SUBMIT") {
        rejectRefresh(Error("project read unavailable"));
        await new Promise((resolve) => setImmediate(resolve));
        assert.match(render.state[6], /submitted successfully/);
      }
      assert.equal(render.state[2].works[0].version, 1);
      assert.deepEqual(
        requests,
        action === "SUBMIT" ? ["POST", "GET"] : ["POST"],
      );
    } finally {
      rejectRefresh?.(Error("test finished"));
      globalThis.fetch = oldFetch;
    }
  }
});

test("submission errors are visible inside the open dialog and release its controls without discarding code", async () => {
  const render = await componentHarness("components/FoundationMission.js");
  const files = { "camp.js": "const repair = 'kept';" };
  const work = {
    _id: "dialog-error",
    userId: "own",
    level: 1,
    taskIndex: 0,
    kind: "FOUNDATION",
    state: "WORKING",
    canWork: true,
    version: 0,
    result: { passed: true, checks: [] },
    evidence: {
      explanation: "I traced the input and verified the result of my repair.",
    },
    puzzle: { files, requirements: [], affectedFiles: ["camp.js"] },
  };
  const calls = [],
    props = {
      work,
      staff: false,
      busy: false,
      player: { _id: "own" },
      run: async (body) => {
        calls.push(body);
        throw Object.assign(
          Error("This work changed. Refresh before saving."),
          { status: 409 },
        );
      },
    };
  let tree = render(props);
  button(tree, "Submit task").props.onClick();
  tree = render(props);
  const complete = find(
    tree,
    (node) => node.type === "button" && label(node).includes("Complete task"),
  );
  await complete.props.onClick();
  tree = render(props);
  const dialog = find(
    tree,
    (node) => node.props?.title === "Submit your investigation",
  );
  assert.ok(dialog);
  assert.match(label(dialog), /This work changed\. Refresh before saving/);
  assert.equal(
    find(tree, (node) => node.props?.path === "camp.js" && node.props?.onChange)
      .props.value,
    files["camp.js"],
  );
  assert.equal(
    find(
      tree,
      (node) => node.type === "button" && label(node).includes("Complete task"),
    ).props.disabled,
    false,
  );
  assert.equal(calls.length, 1);
});

test("guided file navigation opens contextual code read-only without pointing at a faulty line", async () => {
  const base = {
    _id: "guided-files",
    enrollmentId: "crew",
    assignmentVersion: teamFoundationVersion,
    level: 1,
    slot: 0,
    taskIndex: 0,
    seed: "guide",
    kind: "FOUNDATION",
    state: "WORKING",
    canWork: true,
    userId: "own",
    version: 0,
  };
  const work = {
    ...base,
    missionRole: assignmentRole(base),
    puzzle: publicFoundation(base),
  };
  const render = await componentHarness("components/FoundationMission.js");
  const props = {
    work,
    staff: false,
    busy: false,
    player: { _id: "own" },
    run: async () => {
      throw Error("file navigation must not save code");
    },
  };
  let tree = render(props);
  const editor = () =>
    find(
      tree,
      (node) =>
        typeof node.props?.onChange === "function" &&
        typeof node.props?.value === "string" &&
        node.props?.path,
    );
  assert.equal(editor().props.path, work.puzzle.investigation.files[0].path);
  const context = work.puzzle.investigation.files.find(
    (file) => file.role === "context",
  );
  find(
    tree,
    (node) => node.type === "button" && label(node).includes(context.path),
  ).props.onClick();
  tree = render(props);
  assert.equal(editor().props.path, context.path);
  assert.equal(editor().props.disabled, true);
  assert.equal(editor().props.line, undefined);
  assert.equal(editor().props.selection, undefined);
  assert.equal(editor().props.revealLine, undefined);
  find(
    tree,
    (node) =>
      node.type === "button" &&
      label(node).includes(work.puzzle.investigation.files[0].path),
  ).props.onClick();
  tree = render(props);
  assert.equal(editor().props.disabled, false);
  assert.ok(label(tree).includes("All files"));
});

test("voluntary lighter starter keeps an unsaved local draft and can reopen it without saving over teammates", async () => {
  const previous = {
      storage: globalThis.localStorage,
      window: globalThis.window,
    },
    storage = new Map(),
    calls = [],
    cleanups = [];
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.window = new EventTarget();
  globalThis.window.location = { pathname: "/gamer/ide" };
  try {
    const base = {
      _id: "guided-local",
      enrollmentId: "crew",
      assignmentVersion: teamFoundationVersion,
      level: 1,
      slot: 0,
      taskIndex: 0,
      seed: "guide",
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: true,
      userId: "own",
      version: 0,
    };
    let work = {
      ...base,
      missionRole: assignmentRole(base),
      puzzle: publicFoundation(base),
    };
    const path = work.puzzle.investigation.files[0].path,
      device = {
        ...work.puzzle.files,
        [path]: work.puzzle.files[path] + "\n/* local investigation */",
      };
    const key = draftIdentity({
      scope: "foundation",
      playerId: "own",
      version: teamFoundationVersion,
      workId: work._id,
    });
    storage.set(
      key,
      JSON.stringify({
        files: device,
        explanation: "My private investigation notes",
        version: 0,
      }),
    );
    const render = await componentHarness(
      "components/FoundationMission.js",
      [],
      true,
    );
    const props = () => ({
      work,
      staff: false,
      busy: false,
      player: { _id: "own", teamId: "crew" },
      teamId: "crew",
      run: async (body) => {
        calls.push(body);
        assert.equal(body.action, "ENABLE_GUIDED_STARTER");
        const next = {
          ...work,
          starterMode: guidedStarterMode,
          version: 1,
          guidedBackupId: "retained-event",
        };
        work = { ...next, puzzle: publicFoundation(next) };
        return { work, reward: null };
      },
    });
    render(props());
    for (const effect of render.effects.slice()) {
      const cleanup = effect();
      if (cleanup) cleanups.push(cleanup);
    }
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    let tree = render(props());
    button(tree, "Info").props.onClick();
    tree = render(props());
    const click = (tree, text) => {
      const target = find(
        tree,
        (node) => node.type === "button" && label(node).trim() === text,
      );
      assert.ok(target, text);
      return target.props.onClick();
    };
    click(tree, "Use a lighter starter");
    tree = render(props());
    await click(tree, "Retain draft and use lighter starter");
    tree = render(props());
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].files, device);
    assert.deepEqual(
      (await readFoundationDraft(key + ":before-guided")).files,
      device,
    );
    assert.deepEqual((await readFoundationDraft(key)).files, work.puzzle.files);
    button(tree, "Info").props.onClick();
    tree = render(props());
    await click(tree, "Reopen draft from before lighter starter");
    tree = render(props());
    assert.deepEqual((await readFoundationDraft(key)).files, device);
    assert.equal(
      (await readFoundationDraft(key)).explanation,
      "My private investigation notes",
    );
    assert.equal(
      calls.length,
      1,
      "reopening the retained draft is local until an explicit save/check",
    );
  } finally {
    for (const cleanup of cleanups) cleanup();
    globalThis.localStorage = previous.storage;
    globalThis.window = previous.window;
  }
});
async function componentHarness(entry, plugins = [], collectEffects = false) {
  const output = await build({
    entryPoints: [entry],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
    plugins,
  });
  const effects = [],
    state = [],
    refs = [];
  let cursor = 0,
    refCursor = 0;
  const react = {
    ...React,
    useContext: () => null,
    useMemo: (compute) => compute(),
    useEffect: (effect) => {
      if (collectEffects) effects.push(effect);
    },
    useRef(initial) {
      const index = refCursor++;
      return (refs[index] ||= { current: initial });
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in state))
        state[index] = typeof initial === "function" ? initial() : initial;
      return [
        state[index],
        (value) => {
          state[index] =
            typeof value === "function" ? value(state[index]) : value;
        },
      ];
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) =>
      id === "react"
        ? react
        : id === "react-dom"
          ? { createPortal: (children) => children }
          : id === "next/dynamic"
            ? () =>
                function DynamicStub() {
                  return null;
                }
            : require(id),
    mod,
    mod.exports,
  );
  const render = (props) => {
    cursor = 0;
    refCursor = 0;
    return mod.exports.default(props);
  };
  render.state = state;
  render.effects = effects;
  return render;
}

test("fullscreen and Escape preserve the frontend node, terminal contents and scroll position", async () => {
  const savedDocument = globalThis.document,
    savedWindow = globalThis.window;
  for (const native of [true, false]) {
    const doc = new EventTarget(),
      win = new EventTarget(),
      classes = new Set();
    const pane = {
      child: { iframe: { src: "sandbox://running" }, log: "kept log" },
      scrollTop: 37,
      classList: {
        contains: (name) => classes.has(name),
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    };
    doc.querySelectorAll = () => (classes.has("lab-expanded") ? [pane] : []);
    doc.exitFullscreen = async () => {
      doc.fullscreenElement = null;
      doc.dispatchEvent(new Event("fullscreenchange"));
    };
    if (native)
      pane.requestFullscreen = async () => {
        doc.fullscreenElement = pane;
        doc.dispatchEvent(new Event("fullscreenchange"));
      };
    globalThis.document = doc;
    globalThis.window = win;
    let cleanup;
    try {
      const render = await componentHarness(
        "components/LabFullscreenButton.js",
        [],
        true,
      );
      const props = { selector: ".pane", label: "output" };
      let tree = render(props);
      tree.props.ref.current = { closest: () => pane };
      cleanup = render.effects[0]();
      const content = pane.child;
      await tree.props.onClick();
      tree = render(props);
      assert.equal(tree.props["aria-pressed"], true);
      assert.equal(pane.child, content);
      assert.equal(pane.scrollTop, 37);
      if (native) await doc.exitFullscreen();
      else {
        const event = new Event("keydown");
        Object.defineProperty(event, "key", { value: "Escape" });
        win.dispatchEvent(event);
      }
      tree = render(props);
      assert.equal(tree.props["aria-pressed"], false);
      assert.equal(pane.child, content);
      assert.equal(pane.child.log, "kept log");
      assert.equal(pane.scrollTop, 37);
    } finally {
      cleanup?.();
      globalThis.document = savedDocument;
      globalThis.window = savedWindow;
    }
  }
});

test("blocked input explains the policy once through the player's avatar without saving or changing the draft", async () => {
  const previous = globalThis.sessionStorage,
    store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => store.get(key),
    setItem: (key, value) => store.set(key, value),
  };
  try {
    const render = await componentHarness("components/FoundationMission.js");
    const work = {
      _id: "policy-task",
      userId: "own-player",
      originalUserId: "own-player",
      seed: "policy",
      slot: 0,
      level: 1,
      taskIndex: 0,
      missionRole: "FRONTEND",
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: true,
      version: 0,
    };
    work.puzzle = publicFoundation(work);
    let saves = 0;
    const props = {
      work,
      busy: false,
      staff: false,
      player: { _id: "own-player", name: "Player" },
      run: () => {
        saves++;
      },
    };
    let tree = render(props);
    const editor = find(tree, (node) => node.props?.assessed === true),
      original = editor.props.value;
    editor.props.onAssessmentSignal("PASTE_BLOCKED");
    tree = render(props);
    let conversation = find(
      tree,
      (node) => node.props?.conversation?.kind === "input-policy",
    );
    assert.ok(conversation);
    assert.equal(conversation.props.player._id, "own-player");
    assert.equal(
      find(tree, (node) => node.props?.assessed === true).props.value,
      original,
    );
    conversation.props.onClose();
    tree = render(props);
    find(
      tree,
      (node) => node.props?.assessed === true,
    ).props.onAssessmentSignal("COPY_BLOCKED");
    tree = render(props);
    assert.equal(
      find(tree, (node) => node.props?.conversation?.kind === "input-policy"),
      null,
    );
    assert.equal(saves, 0);
  } finally {
    if (previous === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = previous;
  }
});

test("unmet requirements open an avatar conversation, unchanged rechecks stay quiet and submission stays guarded", async () => {
  const renderComponent = await componentHarness(
    "components/FoundationMission.js",
  );
  const base = {
    _id: "conversation-task",
    userId: "player",
    originalUserId: "player",
    seed: "hints",
    slot: 0,
    level: 1,
    taskIndex: 0,
    missionRole: "DATABASE",
    kind: "FOUNDATION",
    state: "WORKING",
    canWork: true,
    version: 0,
  };
  let work = { ...base, puzzle: publicFoundation(base) };
  const outcome = {
      passed: false,
      checks: [
        {
          label: "Schema",
          passed: false,
          errors: [{ file: "server/model.js", field: "Schema" }],
        },
      ],
    },
    calls = [];
  const props = () => ({
    work,
    busy: false,
    staff: false,
    run: async (body) => {
      calls.push(body.action);
      work = { ...work, version: work.version + 1, result: outcome };
      return { work, result: outcome };
    },
  });
  const render = () => renderComponent(props());
  const companion = (tree) =>
    find(tree, (node) => node.props?.onTalk && node.props?.onChecks);
  let tree = render();
  await button(tree, "Check solution").props.onClick();
  tree = render();
  assert.equal(companion(tree).props.conversation.kind, "failed");
  companion(tree).props.onClose();
  tree = render();
  await button(tree, "Check solution").props.onClick();
  tree = render();
  assert.equal(
    companion(tree).props.conversation,
    null,
    "The same code and failed checks do not repeatedly pop up",
  );
  button(tree, "Submit task").props.onClick();
  tree = render();
  await button(tree, "Complete task 1").props.onClick();
  tree = render();
  assert.equal(companion(tree).props.conversation.kind, "failed");
  assert.equal(
    calls.includes("SUBMIT"),
    false,
    "Failed validation cannot publish or award a task",
  );
  find(tree, (node) => node.props?.assessed).props.onChange(
    "// a new investigation",
  );
  tree = render();
  assert.equal(
    companion(tree).props.stale,
    true,
    "Earlier hints are marked stale after editing code",
  );
  companion(tree).props.onClose();
  tree = render();
  await button(tree, "Save").props.onClick();
  tree = render();
  assert.equal(
    companion(tree).props.conversation,
    null,
    "Saving does not summon the avatar",
  );
});

test("celebrations show confetti and continuation without clues, even when an earlier reply was a clue", async () => {
  const render=await componentHarness('components/FoundationConversation.js'),previous=globalThis.document;
  globalThis.document={body:{}};
  try {
    render.state[0]=true;
    render.state[1]='clue';
    const props={work:{_id:'next-task',missionRole:'BACKEND',puzzle:{files:{},roleLabel:'Backend'}},conversation:{kind:'celebrate',reaction:{taskName:'Task 1',role:'FRONTEND'}},stale:true,onClose(){}};
    const tree=render(props);
    assert.match(label(tree),/Task 1 cleared/);
    assert.ok(button(tree,'Continue investigation'));
    assert.equal(button(tree,"I'm stuck"),null);
    assert.equal(button(tree,'Another small clue'),null);
    assert.equal(button(tree,'Help me understand the level'),null);
    assert.equal(button(tree,'How do I finish?'),null);
    const paper=find(tree,node=>node.props?.className==='foundation-party-paper');
    assert.ok(paper);
    assert.equal(paper.props['aria-hidden'],'true');
    assert.equal(React.Children.toArray(paper.props.children).length,48);
    assert.ok(find(tree,node=>node.props?.className==='foundation-party-pop'));
  } finally {globalThis.document=previous;}
});

test("avatar replies reveal conceptual clues before file hints and retire stale advice", async () => {
  const render = await componentHarness("components/FoundationConversation.js"),
    oldDocument = globalThis.document;
  globalThis.document = { body: {} };
  try {
    const files = { "server/model.js": "private unsolved code" },
      opened = [];
    const props = {
      work: { puzzle: { files } },
      conversation: { kind: "failed" },
      result: {
        passed: false,
        checks: [
          {
            label: "Schema",
            passed: false,
            errors: [{ file: "server/model.js" }],
          },
        ],
      },
      onFile: (file) => opened.push(file),
      onClose() {},
      onChecks() {},
      onTalk() {},
    };
    assert.equal(render(props), null, "No portal is rendered before hydration");
    render.state[0] = true;
    let tree = render(props);
    button(tree, "Give me a small clue").props.onClick();
    tree = render(props);
    assert.match(label(tree), /storage layer should refuse/);
    assert.doesNotMatch(label(tree), /server\/model\.js|private unsolved code/);
    button(tree, "Another small clue").props.onClick();
    tree = render(props);
    assert.match(label(tree), /outside the allowed limits/);
    button(tree, "Where should I look?").props.onClick();
    tree = render(props);
    button(tree, "Open server/model.js").props.onClick();
    assert.deepEqual(opened, ["server/model.js"]);
    tree = render({ ...props, stale: true });
    assert.match(label(tree), /earlier version/);
    assert.equal(button(tree, "Open server/model.js"), null);
    assert.equal(
      find(tree, (node) => node.props?.role === "dialog"),
      null,
      "Conversation does not block the editor with a modal",
    );
  } finally {
    globalThis.document = oldDocument;
  }
});

test("avatar briefing, observation walkthrough and gradual clues use the selected task's current teaching copy", async () => {
  const render = await componentHarness("components/FoundationConversation.js"),
    previous = globalThis.document;
  globalThis.document = { body: {} };
  try {
    const guidance = {
      ...academyTaskGuides["2:react-state"],
      file: "public/react/react-state.jsx",
      title: "Update the supply counter",
    };
    const props = {
      work: {
        puzzle: {
          guidance,
          title: guidance.title,
          affectedFiles: [guidance.file],
          files: { [guidance.file]: "private draft" },
        },
      },
      conversation: { kind: "welcome" },
      onClose() {},
      onWalkthrough() {},
      onChecks() {},
    };
    render.state[0] = true;
    let tree = render(props);
    assert.match(label(tree), /supply counter/);
    assert.ok(label(tree).includes(guidance.requirements[0]));
    assert.ok(label(tree).includes(guidance.observe));
    button(tree, "I'm stuck").props.onClick();
    tree = render(props);
    assert.ok(label(tree).includes(guidance.clues[0]));
    button(tree, "Another small clue").props.onClick();
    tree = render(props);
    assert.ok(label(tree).includes(guidance.clues[1]));
    // A fresh conversation resets its reply in React's effect. Reset that hook
    // here, then exercise the actual walkthrough rendering for the current task.
    render.state[1] = "start";
    tree = render({ ...props, conversation: { kind: "walkthrough" }, step: 2 });
    assert.ok(label(tree).includes(guidance.observe));
    assert.doesNotMatch(label(tree), /private draft|API and storage layers/);
  } finally {
    globalThis.document = previous;
  }
});

test("restore confirmation skips saving edits, resets the server draft, clears checks and preserves edits on failure", async () => {
  const renderComponent = await componentHarness(
      "components/FoundationMission.js",
    ),
    storage = new Map();
  const savedStorage = globalThis.localStorage;
  globalThis.localStorage = {
    removeItem: (key) => storage.delete(key),
    setItem: (key, value) => storage.set(key, value),
    getItem: (key) => storage.get(key) || null,
  };
  try {
    const base = {
      _id: "test-own",
      originalUserId: "test-player",
      userId: "test-player",
      seed: "console",
      slot: 0,
      level: 1,
      taskIndex: 0,
      missionRole: "FRONTEND",
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: true,
      version: 0,
    };
    let work = { ...base, puzzle: publicFoundation(base) },
      fail = false;
    const calls = [];
    const props = () => ({
      work,
      busy: false,
      staff: false,
      run: async (body) => {
        calls.push(body);
        if (fail) return null;
        work = {
          ...base,
          version: work.version + 1,
          puzzle: publicFoundation(base),
          evidence: { explanation: "" },
        };
        return { work };
      },
    });
    const render = () => renderComponent(props());
    let tree = render();
    const editor = () => find(tree, (node) => node.props?.assessed === true);
    const startPath = editor().props.path,
      original = foundationFiles(base)[startPath];
    editor().props.onChange(original + "\n// my investigation");
    tree = render();
    const edited = editor().props.value;
    button(tree, "Restore default code").props.onClick();
    tree = render();
    assert.equal(
      calls.length,
      0,
      "Opening confirmation must not save or reset code",
    );
    button(tree, "Keep my edits").props.onClick();
    tree = render();
    assert.equal(editor().props.value, edited);
    button(tree, "Restore default code").props.onClick();
    tree = render();
    storage.set("academy-foundation:test-own", "old local edits");
    await button(tree, "Discard edits and restore").props.onClick();
    tree = render();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, "RESTORE_DEFAULTS");
    assert.equal(calls[0].files, undefined);
    assert.equal(calls[0].evidence, undefined);
    assert.equal(editor().props.value, original);
    assert.equal(storage.has("academy-foundation:test-own"), false);
    assert.equal(
      button(tree, "Discard edits and restore"),
      null,
      "Confirmation closes after success",
    );
    editor().props.onChange(original + "\n// retained on failure");
    tree = render();
    fail = true;
    button(tree, "Restore default code").props.onClick();
    tree = render();
    await button(tree, "Discard edits and restore").props.onClick();
    tree = render();
    assert.match(editor().props.value, /retained on failure/);
    assert.match(label(tree), /Restore failed/);
  } finally {
    globalThis.localStorage = savedStorage;
  }
});

test("v3 reset updates only the device copy, survives reload and never calls a shared save", async () => {
  const render = await componentHarness("components/FoundationMission.js"),
    old = globalThis.localStorage,
    storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  try {
    const work = {
      _id: "local-task",
      userId: "own",
      enrollmentId: "team",
      assignmentVersion: individualVersion,
      slot: 0,
      taskIndex: 0,
      level: 1,
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: true,
      version: 0,
    };
    work.puzzle = publicFoundation(work);
    let calls = 0;
    const props = {
      work,
      busy: false,
      staff: false,
      run: () => {
        calls++;
      },
    };
    let tree = render(props);
    find(tree, (node) => node.props?.assessed).props.onChange("my local edit");
    tree = render(props);
    button(tree, "Restore default code").props.onClick();
    tree = render(props);
    await button(tree, "Discard edits and restore").props.onClick();
    tree = render(props);
    assert.equal(calls, 0);
    assert.equal(
      find(tree, (node) => node.props?.assessed).props.value,
      work.puzzle.starterFiles[work.puzzle.affectedFiles[0]],
    );
    const key = draftIdentity({
      scope: "foundation",
      playerId: "own",
      version: individualVersion,
      workId: "local-task",
    });
    assert.deepEqual(
      (await readFoundationDraft(key)).files,
      work.puzzle.starterFiles,
    );
    assert.equal(
      button(
        render({ ...props, work: { ...work, state: "ACCEPTED" } }),
        "Restore default code",
      ),
      null,
    );
  } finally {
    globalThis.localStorage = old;
  }
});

test("runner waits for server readiness, keeps Stop available, reuses installed packages and does not claim validation", async () => {
  let ready,
    appExit,
    installs = 0,
    kills = 0;
  globalThis.__foundationRuntimeProvider = {
    async boot() {
      return {
        mount: async () => {},
        on(name, handler) {
          ready = handler;
          return () => {};
        },
        teardown() {},
        async spawn(command) {
          if (command === "npm") {
            installs++;
            return {
              output: new ReadableStream({
                start(c) {
                  c.close();
                },
              }),
              exit: Promise.resolve(0),
              kill() {},
            };
          }
          return {
            output: new ReadableStream({
              start(c) {
                c.close();
              },
            }),
            exit: new Promise((resolve) => {
              appExit = resolve;
            }),
            kill() {
              kills++;
              appExit(0);
            },
          };
        },
      };
    },
  };
  const render = await componentHarness("components/FoundationRuntime.js", [
    {
      name: "fake-runtime",
      setup(build) {
        build.onResolve({ filter: /^@webcontainer\/api$/ }, () => ({
          path: "provider",
          namespace: "fixture",
        }));
        build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents:
            "export const WebContainer=globalThis.__foundationRuntimeProvider;",
          loader: "js",
        }));
      },
    },
  ]);
  const oldWindow = globalThis.window,
    oldLocation = globalThis.location;
  globalThis.window = { crossOriginIsolated: true };
  globalThis.location = { origin: "http://localhost" };
  try {
    const props = {
      files: { "package.json": "{}", "server/index.js": "starter" },
      level: 1,
    };
    let tree = render(props);
    const first = button(tree, "Run app").props.onClick();
    for (let i = 0; i < 20 && !appExit; i++)
      await new Promise((resolve) => setImmediate(resolve));
    tree = render(props);
    assert.match(label(tree), /Starting app/);
    assert.ok(button(tree, "Stop"));
    assert.equal(button(tree, "Run app").props.disabled, true);
    assert.equal(
      find(tree, (node) => node.type === "iframe"),
      null,
      "No ready preview until the runtime reports its URL",
    );
    ready(3000, "https://fictional-preview.example/");
    await first;
    tree = render(props);
    assert.equal(
      find(tree, (node) => node.props?.title === "Private running full-stack application").props.src,
      "https://fictional-preview.example/",
    );
    assert.ok(button(tree, "Stop"));
    const changed = {
      ...props,
      files: { ...props.files, "server/index.js": "edited" },
    };
    assert.match(label(render(changed)), /Code changed/);
    button(tree, "Stop").props.onClick();
    tree = render(changed);
    assert.equal(kills, 1);
    assert.match(label(tree), /Runner stopped/);
    appExit = null;
    const second = button(tree, "Run app").props.onClick();
    for (let i = 0; i < 20 && !appExit; i++)
      await new Promise((resolve) => setImmediate(resolve));
    ready(3000, "https://fictional-preview.example/updated");
    await second;
    tree = render(changed);
    assert.equal(
      installs,
      1,
      "Code edits do not reinstall identical dependencies",
    );
    assert.doesNotMatch(label(tree), /All structural checks passed/);
    button(tree, "Stop").props.onClick();
  } finally {
    globalThis.window = oldWindow;
    globalThis.location = oldLocation;
    delete globalThis.__foundationRuntimeProvider;
  }
});

test("failed tests show the code problem inline, open the affected file and clear stale errors on rerun", async () => {
  let pass = false;
  const path = "server/missions/backend/express-middleware.js";
  const failureLog = `✖ express-middleware: Guard a route with middleware (4001ms)\nℹ tests 2\nℹ pass 1\nℹ fail 1\nError: No HTTP response within 4 seconds\n`;
  globalThis.__foundationRuntimeProvider = { async boot() { return {
    mount: async () => {}, on: () => () => {}, teardown() {},
    async spawn(_command, args) {
      const testing = args[0] === "test";
      const text = testing ? pass ? "ℹ tests 2\nℹ pass 2\nℹ fail 0\n" : failureLog : "Installed\n";
      return { output: new ReadableStream({ start(stream) { stream.enqueue(text); stream.close(); } }),
        exit: Promise.resolve(testing && !pass ? 1 : 0), kill() {} };
    },
  }; } };
  const render = await componentHarness("components/FoundationRuntime.js", [{ name: "fake-runtime", setup(build) {
    build.onResolve({ filter: /^@webcontainer\/api$/ }, () => ({ path: "provider", namespace: "fixture" }));
    build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const WebContainer=globalThis.__foundationRuntimeProvider;", loader: "js" }));
  } }]);
  const previousWindow = globalThis.window, previousLocation = globalThis.location;
  globalThis.window = { crossOriginIsolated: true };
  globalThis.location = { origin: "http://localhost" };
  let opened;
  const props = { files: { "package.json": "{}", [path]: "router.use((req,res,next)=>{return\n res.status(400).json({error:'Owner required'});});" }, onFile: file => { opened = file; } };
  try {
    await button(render(props), "Test runtime").props.onClick();
    let tree = render(props);
    assert.match(label(tree), /Tests found code errors/);
    assert.match(label(tree), /return is on a separate line/);
    assert.match(label(tree), /1 passed · 1 failed · 2 tests/);
    const consoleOutput = find(tree, node => node.props?.['aria-label'] === 'Runtime error output');
    assert.ok(consoleOutput);
    assert.match(label(consoleOutput), /Error: No HTTP response within 4 seconds/);
    assert.doesNotMatch(label(tree), /Runtime unavailable|Some runtime tests failed/);
    assert.doesNotMatch(label(tree), /Runtime logs/);
    button(tree, `Open ${path}`).props.onClick();
    assert.equal(opened, path);
    const edited = { ...props, files: { ...props.files, [path]: "repaired code" } };
    assert.match(label(render(edited)), /errors are from the previous run/);
    pass = true;
    await button(render(edited), "Test runtime").props.onClick();
    tree = render(edited);
    assert.match(label(tree), /Runtime tests passed/);
    assert.doesNotMatch(label(tree), /Tests found code errors|return is on a separate line|errors are from the previous run/);
    assert.equal(find(tree, node => node.props?.['aria-label'] === 'Runtime error output'), null);
  } finally {
    globalThis.window = previousWindow;
    globalThis.location = previousLocation;
    delete globalThis.__foundationRuntimeProvider;
  }
});

test("an unavailable browser environment is shown separately from learner code errors", async () => {
  const render = await componentHarness("components/FoundationRuntime.js");
  const previousWindow = globalThis.window;
  globalThis.window = { crossOriginIsolated: false };
  try {
    const props = { files: { "package.json": "{}" } };
    await button(render(props), "Test runtime").props.onClick();
    const tree = render(props);
    assert.match(label(tree), /Runtime unavailable/);
    assert.match(label(tree), /Open standalone Code Lab/);
    assert.match(label(tree), /without a fresh page load/);
    const reconnect=find(tree,node=>node.type==="a" && label(node).includes("Open refreshed Code Lab"));
    assert.equal(reconnect.props.href,"/gamer/ide?level=1");
    assert.equal(reconnect.props.target,"_blank");
    assert.doesNotMatch(label(tree), /Tests found code errors|Repair the code and run/);
  } finally { globalThis.window = previousWindow; }
});

test("Code Lab hides the long surrounding journey, preserves task identity and keeps future tasks locked", async () => {
  const output = await build({
    entryPoints: ["components/PhaseTwoAcademy.js"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "cjs",
    write: false,
    alias: { "@": resolve(".") },
    loader: { ".js": "jsx" },
    jsx: "automatic",
  });
  const slots = [],
    refs = [];
  let cursor = 0,
    refCursor = 0;
  const hooks = {
    ...React,
    useEffect: () => {},
    useState(initial) {
      const n = cursor++;
      if (!(n in slots))
        slots[n] = typeof initial === "function" ? initial() : initial;
      return [
        slots[n],
        (value) => {
          slots[n] = typeof value === "function" ? value(slots[n]) : value;
        },
      ];
    },
    useRef(initial) {
      const n = refCursor++;
      return (refs[n] ??= { current: initial });
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) =>
      id === "react"
        ? hooks
        : id === "next/dynamic"
          ? () => () => null
          : require(id),
    mod,
    mod.exports,
  );
  const player = { _id: "player", teamId: "team", role: "GAMER" };
  const render = () => {
    cursor = 0;
    refCursor = 0;
    return mod.exports.default({
      user: player,
      teamId: "team",
      initialLevel: 1,
      embedded: true,
      codeLab: true,
    });
  };
  render();
  const work = {
      _id: "own",
      userId: "player",
      level: 1,
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: true,
      taskIndex: 0,
      version: 2,
      puzzle: { files: { "public/index.html": "starter" }, requirements: [] },
    },
    future = {
      _id: "future",
      userId: "player",
      level: 1,
      kind: "FOUNDATION",
      state: "WORKING",
      canWork: false,
      locked: true,
      taskIndex: 1,
    };
  slots[2] = {
    enrolled: true,
    levels: [
      {
        number: 1,
        kind: "FOUNDATION",
        name: "Restore camp",
        unlocked: true,
        stars: 0,
      },
    ],
    works: [work, future],
    members: [{ _id: "player", name: "Explorer" }],
  };
  slots[4] = "own";
  let tree = render();
  assert.match(tree.props.className, /foundation-code-lab/);
  assert.equal(
    find(tree, (node) => node.type === "details"),
    null,
  );
  const mission = find(
    tree,
    (node) => node.props?.work?._id === "own" && node.props?.run,
  );
  assert.equal(mission.props.player, player);
  const originalKey = find(tree, (node) => node.key === "own").key;
  slots[2] = { ...slots[2], works: [{ ...work, version: 3 }, future] };
  tree = render();
  assert.equal(
    find(tree, (node) => node.key === "own").key,
    originalKey,
    "Saving keeps the editor mounted",
  );
  assert.equal(button(tree, "Tasks"), null);
  assert.equal(find(tree, node => node.key === "future"), null, "Future tasks are selected in Objectives, never in Code Lab");

});
