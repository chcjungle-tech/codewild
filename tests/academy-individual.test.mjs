import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { spawn } from "node:child_process";
import { individualCatalog } from "../lib/academy-individual-catalog.js";
import {
  individualVersion,
  individualRole,
  individualRoles,
} from "../lib/academy-foundation.js";
import { individualTask } from "../lib/academy-individual-project.js";
import {
  foundationReference,
  foundationFiles,
  checkFoundation,
  publicFoundation,
} from "../lib/academy-foundation-project.js";

test("50 authored objectives are unique, share one codebase and rotate each pair across the level boundary", () => {
  const ids = new Set(),
    faultSets = new Set();
  let common;
  for (let slot = 0; slot < 5; slot++) {
    const roles = [];
    for (let level = 1; level <= 2; level++)
      for (let taskIndex = 0; taskIndex < 5; taskIndex++) {
        const work = {
          assignmentVersion: individualVersion,
          enrollmentId: "same-team",
          originalUserId: `p${slot}`,
          seed: `random-${slot}`,
          level,
          taskIndex,
          slot,
        };
        const ref = foundationReference(work),
          broken = foundationFiles(work),
          pub = publicFoundation(work);
        assert.ok(!ids.has(ref.task.id));
        ids.add(ref.task.id);
        assert.equal(ref.task.role, individualRole(level, taskIndex, slot));
        roles.push(ref.task.role);
        const shared = { ...ref.files };
        delete shared["public/assignment.json"];
        common ??= shared;
        assert.deepEqual(
          shared,
          common,
          "Code is common; assignments are private configuration",
        );
        const changed = Object.keys(broken).filter(
          (path) => broken[path] !== ref.files[path],
        );
        assert.deepEqual(changed, [ref.task.file]);
        assert.ok(!faultSets.has(changed[0]));
        faultSets.add(changed[0]);
        const removed = ref.files[changed[0]]
          .split("\n")
          .filter((line) => !broken[changed[0]].split("\n").includes(line));
        assert.equal(removed.length, level === 1 ? 2 : 3);
        assert.equal(checkFoundation(work, broken).passed, false);
        assert.equal(checkFoundation(work, ref.files).passed, true);
        assert.equal(pub.assignmentId, ref.task.id);
        assert.equal(pub.expected, undefined);
        assert.deepEqual(pub.starterFiles, broken);
      }
    for (let pair = 0; pair < 10; pair += 2) {
      assert.equal(roles[pair], roles[pair + 1]);
      if (pair) assert.notEqual(roles[pair], roles[pair - 1]);
    }
    assert.deepEqual([...new Set(roles)].sort(), [...individualRoles].sort());
  }
  assert.equal(ids.size, 50);
  assert.equal(new Set(individualCatalog.map((row) => row.goal)).size, 50);
});

test("generated Node tests exercise every authored behaviour in the actual private project", async () => {
  const ref = foundationReference({
    assignmentVersion: individualVersion,
    enrollmentId: "runtime",
    level: 1,
    taskIndex: 0,
    slot: 0,
  });
  await mkdir(".data", { recursive: true });
  const folder = await mkdtemp(resolve(".data/individual-runtime-"));
  for (const [file, source] of Object.entries(ref.files)) {
    await mkdir(dirname(resolve(folder, file)), { recursive: true });
    await writeFile(resolve(folder, file), source);
  }
  const output = await new Promise((done, reject) => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(
      process.execPath,
      // The assertion below parses TAP; Node's default reporter varies by
      // runtime and whether stdout is attached to a terminal.
      ["--test", "--test-reporter=tap", "test/individual.test.js"],
      { cwd: folder, windowsHide: true, env },
    );
    let log = "";
    child.stdout.on("data", (data) => (log += data));
    child.stderr.on("data", (data) => (log += data));
    child.on("error", reject);
    child.on("exit", (code) => done({ code, log }));
  });
  assert.equal(output.code, 0, output.log);
  assert.match(output.log, /# tests 50/);
});
