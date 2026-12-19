import test from "node:test";
import assert from "node:assert/strict";
import {
  collegePortalHref,
  parseCollegePortalPath,
  collegePortalTarget,
} from "../lib/college-portal-path.js";
import collegeFetch, {
  setActiveCollege,
  currentCollegePortalHref,
} from "../lib/college-fetch.js";
const portal = { slug: "chc", pathBased: true };
test("portal addresses scope workspaces, APIs and recovery while preserving query strings and fragments", () => {
  for (const href of [
    "/gamer/dashboard",
    "/commander/dashboard",
    "/gamer/ide?level=2#output",
    "/recover#token=test",
    "/api/auth/logout",
    "/code-studio?team=a",
  ])
    assert.equal(collegePortalHref(href, portal), `/c/chc${href}`);
  assert.equal(collegePortalHref("/", portal), "/c/chc");
  assert.equal(collegePortalHref("/?x=1", portal), "/c/chc?x=1");
  assert.deepEqual(
    collegePortalHref(
      { pathname: "/gamer/ide", query: { level: 2 }, hash: "output" },
      portal,
    ),
    { pathname: "/c/chc/gamer/ide", query: { level: 2 }, hash: "output" },
  );
  assert.deepEqual(parseCollegePortalPath("/c/chc"), {
    slug: "chc",
    target: "/gamer/dashboard",
    entry: true,
  });
  assert.equal(
    parseCollegePortalPath("/c/chc/api/auth/me").target,
    "/api/auth/me",
  );
  for (const path of [
    "/platform",
    "/api/platform/auth/login",
    "/api/cc-workspace/a/b/auth/me",
    "/vendor/lab-runtime.js",
    "https://example.com/gamer/dashboard",
    "//example.com/gamer/dashboard",
    "/c/other/gamer/dashboard",
  ])
    assert.equal(collegePortalHref(path, portal), path);
  for (const path of [
    "/c/platform",
    "/c/chc/platform",
    "/c/chc/api/platform/auth/login",
    "/c/chc/gamer/%2fplatform",
    "/c/chc/gamer/%2e%2e",
    "/c/chc/gamer/\\platform",
  ])
    assert.equal(parseCollegePortalPath(path), null);
  assert.equal(collegePortalTarget("/gamer/dashboard\n"), false);
  assert.equal(
    collegePortalHref("/gamer/dashboard", { slug: "chc", pathBased: false }),
    "/gamer/dashboard",
    "subdomain portals retain their host-based routes",
  );
});
test("each tab scopes API requests by its current URL even without an entry cookie or active session", async () => {
  const previous = globalThis.window,
    previousFetch = globalThis.fetch,
    calls = [];
  globalThis.fetch = async (...args) => {
    calls.push(args);
    return Response.json({ ok: true });
  };
  try {
    // A successful logout publishes the existing session-ended event. Model a
    // browser event target instead of an object with only a location property.
    globalThis.window = Object.assign(new EventTarget(), { location: { pathname: "/c/chc/gamer/ide" } });
    setActiveCollege("college-chc");
    await collegeFetch("/api/auth/me");
    await collegeFetch("/api/auth/logout", { method: "POST" });
    assert.equal(calls[0][0], "/c/chc/api/auth/me");
    assert.equal(calls[0][1].headers.get("x-codewild-college"), "college-chc");
    assert.equal(calls[1][0], "/c/chc/api/auth/logout");
    assert.equal(
      currentCollegePortalHref("/gamer/dashboard"),
      "/c/chc/gamer/dashboard",
    );
    globalThis.window.location.pathname = "/c/second/gamer/dashboard";
    setActiveCollege("college-second");
    await collegeFetch("/api/auth/login", { method: "POST" });
    assert.equal(calls[2][0], "/c/second/api/auth/login");
    globalThis.window.location.pathname =
      "/platform/colleges/one/workspace/winter/dashboard";
    await collegeFetch("/api/auth/me");
    assert.equal(calls[3][0], "/api/cc-workspace/one/winter/auth/me");
    globalThis.window.location.pathname = "/c/chc";
    await collegeFetch("/api/platform/auth/login");
    assert.equal(calls[4][0], "/api/platform/auth/login");
  } finally {
    globalThis.window = previous;
    globalThis.fetch = previousFetch;
    setActiveCollege(null);
  }
});
