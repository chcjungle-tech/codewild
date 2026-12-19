import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
const runtimeRequire = createRequire("C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1215-218-0_26.1215.218.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright/package.json");
const { chromium } = runtimeRequire("playwright");
const filename = resolve("components/InitialPasswordChange.js");
const source = await readFile(filename, "utf8");
const user = { name: "Synthetic hydration QA", role: "GAMER" };
const results = [];
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  for (const scenario of ["unpatched-input-control", "patched-inputs", "unrelated-heading-control"]) {
    const componentSource = scenario === "unpatched-input-control" ? source.replaceAll(" suppressHydrationWarning", "") : source;
    const output = await build({ stdin: { contents: componentSource, resolveDir: resolve("components"), loader: "jsx" },
      bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
      alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
    const module = { exports: {} };
    new Function("require", "module", "exports", output.outputFiles[0].text)(require, module, module.exports);
    const markup = renderToString(React.createElement(module.exports.default, { user }));
    const compiled = await build({ stdin: {
      contents: `import React from 'react'; import {hydrateRoot} from 'react-dom/client';\n${componentSource.replace(/^"use client";\s*/, "").replace('export default function InitialPasswordChange', 'function InitialPasswordChange')}\nhydrateRoot(document.getElementById('root'), React.createElement(InitialPasswordChange, {user:${JSON.stringify(user)}}));`,
      resolveDir: resolve("components"), loader: "jsx",
    }, bundle: true, platform: "browser", format: "iife", write: false, alias: { "@": resolve(".") },
      loader: { ".js": "jsx" }, jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' } });
    const page = await browser.newPage();
    await page.route("**/*", route => route.abort());
    const messages = [];
    page.on("console", message => { if (message.type() === "error") messages.push(message.text()); });
    await page.setContent(`<div id="root">${markup}</div>`);
    assert.equal(await page.locator('button[type="submit"], .vow-login-submit').isDisabled(), true);
    await page.evaluate(scenario => {
      if (scenario === "unrelated-heading-control") document.querySelector("h1").setAttribute("data-browser-added", "test");
      else for (const input of document.querySelectorAll('input[type="password"]')) input.setAttribute("aria-autocomplete", "list");
    }, scenario);
    await page.addScriptTag({ content: compiled.outputFiles[0].text });
    await page.waitForFunction(() => !document.querySelector(".vow-login-submit").disabled);
    const mismatches = messages.filter(message => /hydrated|hydration|didn't match/i.test(message));
    assert.equal(mismatches.length > 0, scenario !== "patched-inputs", scenario);
    if (scenario === "patched-inputs") {
      assert.equal(await page.locator('input[autocomplete="new-password"][required][minlength="8"]').count(), 2);
      await page.locator("#permanent-password").fill("Synthetic-Test-Only-123");
      await page.locator("#permanent-password-confirm").fill("Synthetic-Different-456");
      await page.locator(".vow-login-submit").click();
      await page.getByRole("alert").waitFor();
      assert.match(await page.getByRole("alert").innerText(), /passwords do not match/);
    }
    results.push({ scenario, hydrationWarnings: mismatches.length, passed: true });
    await page.close();
  }
} finally { await browser.close(); }
await writeFile("outputs/password-hydration-verification.json", JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
