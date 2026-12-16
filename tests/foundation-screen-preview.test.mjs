import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "parse5";
import { foundationScreenPreview } from "../lib/foundation-screen-preview.js";

const assignment = (kind, file) => JSON.stringify({ kind, file });
function nodes(source) {
  const list = [];
  function visit(node) { list.push(node); for (const child of node.childNodes || []) visit(child); if (node.content) visit(node.content); }
  visit(parse(source)); return list;
}

test("screen preview renders the player's actual HTML without repairing or mutating the source", () => {
  const files = { "public/assignment.json": assignment("html", "public/camp.html"), "public/camp.html": '<main><label for="crew">Crew</label></main>' };
  const original = JSON.stringify(files);
  assert.equal(nodes(foundationScreenPreview(files)).filter(node => node.tagName === "input").length, 0);
  assert.equal(JSON.stringify(files), original);
  files["public/camp.html"] += '<input id="crew" required>';
  assert.equal(nodes(foundationScreenPreview(files)).filter(node => node.tagName === "input").length, 1);
});

test("CSS and Bootstrap screen previews inline the supplied local styles without Node or external fetches", () => {
  const files = { "public/assignment.json": assignment("css", "public/missions/layout.css"),
    "public/css-preview.html": '<main class="camp">Tent</main><link rel="stylesheet" href="/missions/layout.css"><link rel="stylesheet" href="/bootstrap.css">',
    "public/missions/layout.css": '.camp { display: grid; gap: 3rem; }', "public/bootstrap.css": '.row { display: flex; }' };
  const output = foundationScreenPreview(files);
  assert.match(output, /gap: 3rem/);
  assert.match(output, /\.row \{ display: flex/);
  assert.equal(nodes(output).some(node => node.tagName === "link"), false);
});

test("untrusted screen markup cannot retain scripts, refresh redirects, active embeds, navigation or event handlers", () => {
  const files = { "public/assignment.json": assignment("html", "public/camp.html"),
    "public/camp.html": '<meta http-equiv="&#114;efresh" content="0;url=https://other.invalid"><base href="https://other.invalid"><script>parent.secret()</script><iframe src="https://other.invalid"></iframe><svg onload="evil()"><script>evil()</script><a href="javascript:evil()">Link</a></svg><button onclick="evil()">Test</button><link rel="stylesheet" href="https://other.invalid/style.css">' };
  const parsed = nodes(foundationScreenPreview(files));
  assert.equal(parsed.some(node => ["script", "base", "iframe", "link"].includes(node.tagName)), false);
  for (const node of parsed) assert.equal((node.attrs || []).some(attr => /^on/i.test(attr.name) || attr.name === "href"), false);
  const policies = parsed.filter(node => node.tagName === "meta" && node.attrs.some(attr => attr.name === "http-equiv"));
  assert.equal(policies.length, 1);
  assert.match(policies[0].attrs.find(attr => attr.name === "content").value, /default-src 'none'/);
});

test("server and React tasks keep their full runtime and unsafe or missing screen paths are rejected", () => {
  for (const [kind, file] of [["function", "public/main.js"], ["react", "ui/App.jsx"], ["express", "server/route.js"], ["html", "public/../secret.html"], ["html", "public/missing.html"]]) {
    assert.equal(foundationScreenPreview({ "public/assignment.json": assignment(kind, file), [file]: file.includes("missing") ? undefined : "source" }), null);
  }
  assert.equal(foundationScreenPreview({}), null);
});
