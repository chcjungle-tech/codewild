import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";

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
const button = (tree, text) =>
  find(tree, (n) => n.type === "button" && label(n).trim() === text);
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("players have no broadcast launcher and can decline a staff request without capturing a screen", async () => {
  const calls = [];
  globalThis.monitorTest = { api: async (body) => { calls.push(body); return { ended: true }; } };
  try {
    const app = await harness();
    assert.equal(button(app.render(), "Start live gameplay"), null);
    assert.equal(button(app.render(), "Share game tab"), null);
    app.state[0] = {
      configuration: { live: true },
      session: { id: "requested", state: "REQUESTED", requestedName: "Commander" },
    };
    assert.match(label(app.render()), /Commander would like to view your gameplay live/);
    assert.ok(button(app.render(), "Share game tab"));
    await button(app.render(), "Not now").props.onClick();
    assert.deepEqual(calls, [{ action: "decline", sessionId: "requested" }]);
    assert.equal(button(app.render(), "Share game tab"), null);
  } finally {
    delete globalThis.monitorTest;
  }
});

async function harness(entry = "components/PlayerMonitorAgent.js") {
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
    plugins: [
      {
        name: "monitor-boundaries",
        setup(b) {
          b.onResolve({ filter: /monitor-api\.js$/ }, () => ({
            path: "api",
            namespace: "monitor-test",
          }));
          b.onResolve({ filter: /livekit-client$/ }, () => ({
            path: "sdk",
            namespace: "monitor-test",
          }));
          b.onResolve(
            {
              filter:
                /\/(FoundationPanel|CrewStatus|CrewTeamBuild|AcademyLevelMission|PhaseTwoAcademy|AvatarPortrait)$/,
            },
            () => ({ path: "panel", namespace: "monitor-test" }),
          );
          b.onResolve({ filter: /\/WorkspaceContext$/ }, () => ({
            path: "workspace",
            namespace: "monitor-test",
          }));
          b.onLoad({ filter: /.*/, namespace: "monitor-test" }, ({ path }) => ({
            resolveDir: resolve("."),
            contents:
              path === "workspace"
                ? "import {createContext} from 'react';export const WorkspaceContext=createContext(null);export const useWorkspace=()=>({user:{_id:'mc',role:'MISSION_COMMANDER'},data:{user:{_id:'mc',role:'MISSION_COMMANDER'}}})"
                : path === "api"
                  ? "export const monitorApi=(...args)=>globalThis.monitorTest.api(...args)"
                  : path === "sdk"
                    ? "export const Room=globalThis.monitorTest.Room;export const LocalVideoTrack=globalThis.monitorTest.LocalVideoTrack;export const RoomEvent={Disconnected:'disconnect'};export const Track={Source:{ScreenShare:'screen_share'}}"
                    : "export default function Stub(){return null}",
          }));
        },
      },
    ],
  });
  const state = [],
    refs = [],
    effects = [];
  let cursor = 0,
    refCursor = 0;
  const react = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in state))
        state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (value) => {
          state[i] = typeof value === "function" ? value(state[i]) : value;
        },
      ];
    },
    useRef(initial) {
      return (refs[refCursor++] ||= { current: initial });
    },
    useEffect(effect) {
      effects.push(effect);
    },
  };
  const mod = { exports: {} },
    require = createRequire(import.meta.url);
  new Function("require", "module", "exports", output.outputFiles[0].text)(
    (id) => (id === "react" ? react : require(id)),
    mod,
    mod.exports,
  );
  return {
    render(screen = "ide") {
      cursor = 0;
      refCursor = 0;
      return mod.exports.default({
        user: { _id: "player", teamId: "team" },
        screen,
      });
    },
    effects,
    state,
  };
}

test("working pages keep forms clear while the map shortcut and active sharing controls remain available", async () => {
  const app = await harness();
  assert.ok(button(app.render("dashboard"), "Crew"));
  for (const screen of ["week-one-ask-mc", "daily-journal", "calendar", "notifications", "ide"])
    assert.equal(button(app.render(screen), "Crew"), null);
  app.state[4] = true;
  assert.ok(button(app.render("week-one-ask-mc"), "Stop sharing"));
});
test("capture requires a player click, late capture is stopped after navigation, and no draft enters telemetry", async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  };
  const calls = [];
  let resolveCapture,
    captures = 0,
    stopped = 0,
    cleanup;
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getDisplayMedia(options) {
          captures++;
          assert.equal(options.audio, false);
          return new Promise((resolve) => {
            resolveCapture = resolve;
          });
        },
      },
    },
  });
  globalThis.monitorTest = {
    api: async (body) => {
      calls.push(body);
      return {
        configuration: { recording: true, retentionDays: 7 },
        session: {
          id: "session",
          state: "REQUESTED",
          requestedName: "Commander",
        },
        viewers: [],
      };
    },
  };
  try {
    const app = await harness();
    app.render();
    for (const effect of app.effects.slice()) {
      const stop = effect();
      if (stop) cleanup = stop;
    }
    await flush();
    const tree = app.render();
    assert.equal(captures, 0, "opening a page must never prompt capture");
    const checkbox = find(
      tree,
      (n) => n.type === "input" && n.props.type === "checkbox",
    );
    assert.equal(checkbox, null, "live-only setup has no recording checkbox");
    assert.equal(button(tree, "Start live gameplay"), null);
    const pending = button(tree, "Share game tab").props.onClick();
    assert.equal(
      captures,
      1,
      "capture starts in the click before network awaits",
    );
    cleanup();
    resolveCapture({
      getTracks: () => [
        {
          stop() {
            stopped++;
          },
        },
      ],
    });
    await pending;
    assert.equal(stopped, 1);
    assert.equal(calls.filter((c) => c.action === "share").length, 0);
    assert.ok(
      calls.every(
        (c) =>
          !JSON.stringify(c).includes("files") &&
          !JSON.stringify(c).includes("source"),
      ),
    );
  } finally {
    cleanup?.();
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    Object.defineProperty(globalThis, "navigator", previous.navigator);
    delete globalThis.monitorTest;
  }
});

test("staff open active streams directly and request a particular player's screen when it is not shared", async () => {
  const calls = [];
  globalThis.monitorTest = {
    api: async (body) => {
      calls.push(body);
      return { sessionId: "requested-session" };
    },
  };
  try {
    const app = await harness("components/PlayerMonitor.js");
    const player = {
      id: "player",
      name: "Crew member",
      team: "A",
      status: "ACTIVE",
      level: 1,
      task: 1,
      completed: 0,
      total: 5,
      stars: 0,
      published: 0,
      session: { id: "live-session", state: "SHARING" },
    };
    app.state[0] = { configuration: { live: true }, players: [player] };
    let tree = app.render();
    assert.equal(button(tree, "Replay"), null);
    assert.equal(button(tree, "Request live view"), null);
    assert.equal(button(tree, "Live view").props.disabled, false);
    await button(tree, "Live view").props.onClick();
    tree = app.render();
    assert.ok(
      find(
        tree,
        (n) => typeof n.type === "function" && n.type.name === "LiveViewer",
      ),
    );
    assert.deepEqual(calls, [], "opening a stream never sends a staff request");
    app.state[4] = null;
    app.state[0] = { configuration: { live: false }, players: [player] };
    await button(app.render(), "Live view").props.onClick();
    assert.match(label(app.render()), /not configured/);
    app.state[0] = {
      configuration: { live: true },
      players: [{ ...player, session: null }],
    };
    await button(app.render(), "Live view").props.onClick();
    assert.match(label(app.render()), /Waiting for them to approve screen sharing/);
    assert.deepEqual(calls, [{ action: "request", userId: player.id }]);
    app.state[0] = { configuration: { live: true }, players: [{ ...player, session: { id: "requested-session", state: "SHARING" } }] };
    app.render();
    app.effects.at(-1)();
    assert.ok(find(app.render(), (n) => typeof n.type === "function" && n.type.name === "LiveViewer"));
    app.state[0] = {
      configuration: { live: true },
      players: [{ ...player, status: "OFFLINE" }],
    };
    tree = app.render();
    assert.equal(
      button(tree, "Live view"),
      null,
      "offline players have no live-view action",
    );
    assert.ok(
      button(tree, "Review work"),
      "saved work stays available offline",
    );
    app.state[0] = {
      configuration: { live: true },
      players: [{ ...player, status: "IDLE" }],
    };
    assert.ok(
      button(app.render(), "Live view"),
      "idle players still have a connected session",
    );
    await button(app.render(), "Review work").props.onClick();
    tree = app.render();
    assert.equal(tree.props.initialPlayerId, player.id);
    assert.equal(button(tree, "Review work"), null, "review replaces the monitor instead of overlaying it");
    tree.props.close();
    assert.ok(button(app.render(), "Review work"), "back returns to the player list");
  } finally {
    delete globalThis.monitorTest;
  }
});

test("screen-only publication stops cleanly without touching game-save endpoints", async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  };
  const calls = [],
    published = [];
  let stopped = 0,
    cleanup;
  const track = new EventTarget();
  track.stop = () => stopped++;
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getDisplayMedia: async () => ({
          getTracks: () => [track],
          getVideoTracks: () => [track],
        }),
      },
    },
  });
  globalThis.monitorTest = {
    api: async (body) => {
      calls.push(body);
      return body.action === "pulse"
        ? {
            configuration: { recording: false },
            session: {
              id: "session",
              state: "REQUESTED",
              requestedName: "Commander",
            },
            viewers: [],
          }
        : body.action === "start"
          ? { sessionId: "session" }
          : body.action === "share"
            ? { url: "wss://test.invalid", token: "test" }
            : {};
    },
    Room: class {
      localParticipant = {
        publishTrack: async (track, options) => {
          published.push(options);
        },
      };
      async connect() {}
      on() {}
      disconnect() {}
    },
    LocalVideoTrack: class {
      constructor(track) {
        this.mediaStreamTrack = track;
      }
    },
  };
  try {
    const app = await harness();
    app.render();
    for (const effect of app.effects.slice()) {
      const stop = effect();
      if (stop) cleanup = stop;
    }
    await flush();
    await button(app.render(), "Share game tab").props.onClick();
    assert.deepEqual(published, [{ source: "screen_share" }]);
    assert.ok(calls.some((c) => c.action === "published"));
    await button(app.render(), "Stop sharing").props.onClick();
    assert.equal(stopped, 1);
    assert.ok(calls.some((c) => c.action === "stop"));
    assert.ok(
      calls.every((c) =>
        ["pulse", "share", "published", "stop"].includes(c.action),
      ),
    );
    assert.ok(
      !calls.some((c) => c.action === "start"),
      "player only approves the staff-requested session",
    );
    assert.equal(calls.find((c) => c.action === "share").recording, false);
  } finally {
    cleanup?.();
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    Object.defineProperty(globalThis, "navigator", previous.navigator);
    delete globalThis.monitorTest;
  }
});
