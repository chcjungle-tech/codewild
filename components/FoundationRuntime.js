"use client";
import { useEffect, useRef, useState } from "react";
import {
  Play,
  Square,
  Terminal,
  FlaskConical,
  ExternalLink,
  Monitor,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { fileTree } from "@/lib/team-lab-project.js";
import Link from "./WorkspaceLink";
import { academyWorkHref } from "@/lib/academy-workspace.js";
import { currentCollegePortalHref } from "@/lib/college-fetch.js";
import FoundationPanel from "./FoundationPanel";
import LabFullscreenButton from "./LabFullscreenButton";
import { awaitRuntimeStartup } from "@/lib/runtime-startup.js";
import {
  cleanRuntimeLog,
  runtimeTestSummary,
  runtimeFailure,
  runtimeErrorOutput,
} from "@/lib/foundation-runtime-status.js";
import { foundationRuntimeFiles, needsRuntimeMarkup, runtimeSourceWarnings } from "@/lib/foundation-runtime-files.js";
import { foundationAppRuntimeFiles, foundationPreviewPath } from "@/lib/foundation-runtime-preview.js";
import LabBrowser from './LabBrowser';
import LabTerminalOutput from './LabTerminalOutput';
import { foundationScreenPreview } from "@/lib/foundation-screen-preview.js";

const stages = {
  idle: "Ready to investigate",
  preparing: "Preparing environment",
  installing: "Installing packages",
  starting: "Starting app",
  running: "App ready",
  "screen-preview": "Screen preview ready",
  testing: "Running runtime tests",
  passed: "Runtime tests passed",
  failed: "Needs attention",
  "code-error": "Code errors found",
  "environment-error": "Runtime unavailable",
  stopped: "Runner stopped",
};

// Learner code executes only in a private browser sandbox, never on the college server.
export default function FoundationRuntime({
  files,
  level = 1,
  coached = false,
  sourceLabel = "Private device draft",
  onFile,
  contract,
  workId,
  toolbar,
}) {
  const workspaceHref = workId ? academyWorkHref({ _id: workId, level }) : `/gamer/ide?level=${level}`;
  const runtime = useRef(null),
    job = useRef(null),
    alive = useRef(true),
    controller = useRef(null),
    unsubscribe = useRef(null),
    errorUnsubscribe = useRef(null),
    active = useRef(0),
    lock = useRef(false),
    waiter = useRef(null),
    installed = useRef(null),
    lastFiles = useRef(null),
    lastSource = useRef(null);
  const [stage, setStage] = useState("idle"),
    [log, setLog] = useState(""),
    [error, setError] = useState(""),
    [failure, setFailure] = useState(null),
    [needsReconnect, setNeedsReconnect] = useState(false),
    [preview, setPreview] = useState(""),
    [logsOpen, setLogsOpen] = useState(false),
    [screenPreview, setScreenPreview] = useState("");
  const busy = ["preparing", "installing", "starting", "testing"].includes(
    stage,
  );
  const summary = runtimeTestSummary(log);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      active.current++;
      controller.current?.abort();
      waiter.current = null;
      job.current?.kill();
      releaseRuntime();
    };
  }, []);
  function releaseRuntime() {
    unsubscribe.current?.();
    errorUnsubscribe.current?.();
    unsubscribe.current = errorUnsubscribe.current = null;
    runtime.current?.teardown();
    runtime.current = null;
    installed.current = null;
  }
  function stop() {
    active.current++;
    controller.current?.abort();
    waiter.current = null;
    job.current?.kill();
    job.current = null;
    // npm can have child test processes. Cancelled startup/tests retire the
    // whole private container, so an orphan cannot poison the next run.
    if (busy) releaseRuntime();
    lock.current = false;
    setStage("stopped");
    setPreview("");
    setScreenPreview("");
  }
  async function run(mode) {
    if (lock.current) return;
    lock.current = true;
    const id = ++active.current,
      current = () => alive.current && active.current === id;
    const abort = new AbortController();
    let outputLog = "", phase = "preparing";
    controller.current = abort;
    const wait = (promise, releaseLate) =>
      awaitRuntimeStartup(promise, {
        signal: abort.signal,
        timeoutMs: 120000,
        releaseLate,
      });
    const update = (value) => {
      phase = value;
      if (current()) setStage(value);
    };
    const append = (text) => {
      if (current()) {
        outputLog = (outputLog + cleanRuntimeLog(text)).slice(-24000);
        setLog(outputLog);
      }
    };
    setStage("preparing");
    setError("");
    setFailure(null);
    setNeedsReconnect(false);
    setLogsOpen(false);
    setLog("");
    setPreview("");
    setScreenPreview("");
    lastFiles.current = files;
    lastSource.current = sourceLabel;
    try {
      for (const warning of runtimeSourceWarnings(files)) append(`Warning: ${warning}\n`);
      const previous = job.current;
      job.current = null;
      if (previous) {
        previous.kill();
        await wait(previous.exit);
      }
      const screen = mode === "app" ? foundationScreenPreview(files) : null;
      if (screen) {
        if (!current()) return;
        setScreenPreview(screen);
        update("screen-preview");
        append("Rendered your assigned HTML/CSS in an isolated screen preview. Use Check solution to validate the task. Node.js tests are available separately through Test runtime.\n");
        return;
      }
      if (!window.crossOriginIsolated) {
        setNeedsReconnect(true);
        throw Error(
          "Code Lab opened without a fresh page load, so this session cannot connect to the private runner. Open refreshed Code Lab below, then choose Run app or Test runtime. Your code stays available in this tab.",
        );
      }
      if (!runtime.current) {
        const { WebContainer } = await import("@webcontainer/api");
        const instance = await awaitRuntimeStartup(
          WebContainer.boot({
            coep: "credentialless",
            workdirName: "private-investigation",
          }),
          {
            signal: abort.signal,
            timeoutMs: 30000,
            releaseLate: (late) => late.teardown(),
          },
        );
        if (!current()) {
          instance.teardown();
          return;
        }
        runtime.current = instance;
        errorUnsubscribe.current = instance.on("error", cause => {
          if (!alive.current || runtime.current !== instance) return;
          active.current++;
          abort.abort();
          job.current?.kill();
          job.current = null;
          releaseRuntime();
          lock.current = false;
          setPreview("");
          setStage("environment-error");
          setFailure(null);
          setError(`The private runtime disconnected: ${cause.message || "browser provider error"}. Retry Run app; your saved code is retained.`);
          setLogsOpen(true);
        });
        unsubscribe.current = instance.on("server-ready", (port, url) => {
          try {
            const parsed = new URL(url),
              pending = waiter.current;
            if (
              port === 3000 &&
              pending?.id === active.current &&
              alive.current &&
              ["https:", "http:"].includes(parsed.protocol) &&
              parsed.origin !== location.origin
            )
              pending.resolve(parsed.href);
          } catch {}
        });
      }
      let runFiles = mode === "app" ? foundationAppRuntimeFiles(files) : files;
      if (mode === "test") {
        let markupSource, checkerSource;
        if (contract) {
          const response = await wait(fetch("/vendor/foundation-runtime-checker.mjs", { cache: "no-cache" }));
          if (!response.ok) throw Error("Runtime check tools could not load. Refresh Code Lab and try again.");
          checkerSource = await wait(response.text());
        } else if (needsRuntimeMarkup(files)) {
          const response = await wait(fetch("/vendor/foundation-markup-checks.mjs", { cache: "no-cache" }));
          if (!response.ok) throw Error("Runtime check tools could not load. Refresh Code Lab and try again; Check solution remains available.");
          markupSource = await wait(response.text());
        }
        runFiles = foundationRuntimeFiles(files, { markupSource, checkerSource, contract });
      }
      await wait(runtime.current.mount(fileTree(runFiles)));
      // Reuse packages inside this private sandbox when only application files changed.
      if (installed.current !== runFiles["package.json"]) {
        update("installing");
        append("> npm install --ignore-scripts --no-audit --no-fund\n");
        const process = await wait(
          runtime.current.spawn("npm", [
            "install",
            "--ignore-scripts",
            "--no-audit",
            "--no-fund",
          ]),
          (process) => process.kill(),
        );
        job.current = process;
        const output = process.output
          .pipeTo(new WritableStream({ write: append }))
          .catch(() => {});
        if ((await wait(process.exit)) !== 0)
          throw Error(
            "Package installation failed. Open Logs for the package error, check your connection and try Run app again.",
          );
        await wait(output);
        installed.current = runFiles["package.json"];
        job.current = null;
      }
      update(mode === "app" ? "starting" : "testing");
      let ready;
      if (mode === "app")
        ready = new Promise((resolve) => {
          waiter.current = { id, resolve };
        });
      const command =
        mode === "app" ? ["node", ["server/index.js"]] : ["npm", ["test"]];
      append(`\n> ${command[0]} ${command[1].join(" ")}\n`);
      const process = await wait(runtime.current.spawn(...command), (late) =>
        late.kill(),
      );
      job.current = process;
      const output = process.output
        .pipeTo(new WritableStream({ write: append }))
        .catch(() => {});
      if (mode === "app") {
        const exitBeforeReady = process.exit.then((code) => {
          throw Error(
            `The app stopped before it was ready (exit ${code}). Open Logs, inspect the startup error and repair the affected file.`,
          );
        });
        const url = await wait(Promise.race([ready, exitBeforeReady]));
        if (!current()) return;
        waiter.current = null;
        setPreview(new URL(foundationPreviewPath(files),url).href);
        setStage("running");
        process.exit.then((code) => {
          if (current()) {
            job.current = null;
            setPreview("");
            if (code === 0) setStage("stopped");
            else {
              const result = runtimeFailure(outputLog, { phase: "running", mode, files, message: "The app stopped unexpectedly. Retry Run app or inspect Logs for the process error." });
              setFailure(result);
              setError(result.message);
              setStage(result.kind === "code" ? "code-error" : "environment-error");
            }
          }
        });
      } else {
        const code = await wait(process.exit);
        await wait(output);
        if (!current()) return;
        job.current = null;
        if (code !== 0)
          throw Error(
            "Some runtime tests failed. Open Logs for the failing test and observed result, repair the code, then test again.",
          );
        update("passed");
        append(
          contract
            ? "\nRuntime tests passed using the same behaviour, boundary and integrity rules as Check solution. Submit your private draft when ready.\n"
            : "\nRuntime tests passed. Use Check solution for official validation before submitting.\n",
        );
      }
    } catch (cause) {
      if (current()) {
        job.current?.kill();
        job.current = null;
        const result = runtimeFailure(outputLog, { phase, mode, files, message: cause.message });
        setFailure(result);
        setError(result.message);
        setStage(result.kind === "code" ? "code-error" : "environment-error");
        setLogsOpen(result.kind !== "code");
        if (["STARTUP_TIMEOUT", "STARTUP_CANCELLED"].includes(cause.code)) { releaseRuntime(); setNeedsReconnect(true); }
      }
    } finally {
      if (current()) {
        lock.current = false;
        waiter.current = null;
      }
    }
  }
  return (<>
    <section
      className="foundation-runtime foundation-actual"
      aria-label="Actual output"
      data-coach={coached || undefined}
    >
      <header>
        <Monitor size={17} />
        <h4>Actual output</h4>
        <LabFullscreenButton
          selector=".foundation-runtime"
          label="frontend output"
        />
        <span className="foundation-runtime-status" role="status">
          {busy ? (
            <LoaderCircle className="lab-spin" size={14} />
          ) : stage === "running" || stage === "screen-preview" || stage === "passed" ? (
            <CheckCircle2 size={14} />
          ) : null}
          {stages[stage]}
        </span>
      </header>
      <p className="foundation-output-source">
        {lastSource.current || sourceLabel} · {screenPreview ? "isolated HTML/CSS screen preview" : "isolated browser runner"}
      </p>
      {toolbar}
      <div className="foundation-runtime-tools">
        <button
          className="lab-tool lab-primary"
          disabled={busy}
          onClick={() => run("app")}
        >
          <Play size={15} />
          {preview || screenPreview ? "Run again" : "Run app"}
        </button>
        <button
          className="lab-tool"
          disabled={busy}
          onClick={() => run("test")}
          title={contract ? "Test the same task rules and boundary cases as Check solution" : "Run Node.js, Express and schema tests"}
        >
          <FlaskConical size={15} />
          Test runtime
        </button>
        {(busy || stage === "running" || stage === "screen-preview") && (
          <button className="lab-tool" onClick={stop}>
            <Square size={14} />
            Stop
          </button>
        )}
        <button className="lab-tool" onClick={event => {setLogsOpen(true);event.currentTarget.dispatchEvent(new CustomEvent('codewild:lab-show-panel',{bubbles:true,detail:{panel:'terminal'}}));}}>
          <Terminal size={15} />
          Logs
        </button>
      </div>
      {failure?.kind === "code" && <section className="foundation-runtime-inline-console" aria-label="Runtime error output">
        <header>Runtime error</header>
        <pre tabIndex={0}>{runtimeErrorOutput(log)}</pre>
      </section>}
      {error && (
        <div className="foundation-runtime-error" role="alert">
          <AlertCircle size={17} />
          <div className="foundation-runtime-diagnostics">
            <strong>{failure?.title || "Runtime unavailable"}</strong>
            <p>{error}</p>
            {needsReconnect && <a className="lab-tool lab-primary" href={currentCollegePortalHref(workspaceHref)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>Open refreshed Code Lab</a>}
            {failure?.diagnostics.map((item, index) => <section key={index} className="foundation-runtime-diagnostic">
              {item.file && (onFile ? <button type="button" className="lab-tool" onClick={() => onFile(item.file)}>Open {item.file}</button> : <code>{item.file}</code>)}
              <p>{item.message}</p>
              <p>{item.fix}</p>
              <small>{item.tests.join(" · ")}</small>
            </section>)}
            {lastFiles.current !== files && <p>These errors are from the previous run. Test runtime again to check your edited code.</p>}
          </div>
        </div>
      )}
      {lastFiles.current && lastFiles.current !== files && (
        <p className="foundation-runtime-stale">
          Code changed. Run again to update this output.
        </p>
      )}
      {screenPreview ? <LabBrowser title="Private HTML/CSS screen preview" srcDoc={screenPreview} srcDocSandbox="" /> : preview ? (
        <LabBrowser
          title="Private running full-stack application"
          src={preview}
        />
      ) : (
        <div className="foundation-output-empty">
          {busy ? (
            <LoaderCircle className="lab-spin" size={30} />
          ) : stage === "passed" ? (
            <CheckCircle2 size={32} />
          ) : (
            <Monitor size={32} />
          )}
          <strong>{stages[stage]}</strong>
          <p>
            {stage === "idle"
              ? "Run your private app, try its controls and compare the result with the required output."
              : stage === "passed"
                ? "Runtime tests passed. Check solution validates your task for submission."
                : busy
                  ? "Your code stays editable. The first start may take longer while packages install."
                  : stage === "code-error" ? "Tests finished and found code problems. Review the issues above, then test your repair again."
                    : stage === "environment-error" ? "The private environment could not finish. Review the message above; your saved code is retained."
                      : "Run your app or test your current code."}
          </p>
          {summary.total > 0 && (
            <span>
              {summary.passed} passed · {summary.failed} failed ·{" "}
              {summary.total} tests
            </span>
          )}
        </div>
      )}
      <Link
        className="foundation-standalone"
        href={workspaceHref}
        target="_blank"
      >
        <ExternalLink size={14} />
        Open standalone Code Lab
      </Link>
    </section>
    <section className="foundation-terminal-pane" aria-label="Terminal output">
          <header><strong>Terminal · {lastSource.current || sourceLabel}</strong><span>Read-only process output</span></header>
          <p>
            {contract
              ? "Test runtime uses the same task rules, boundary cases and shared-file checks as Check solution. It runs your selected code in an isolated practice environment."
              : "Tests run in a private disposable environment."}
            {" "}These practice checks do not verify a live MongoDB deployment.
          </p>
          <LabTerminalOutput text={log}/>
    </section>
  </>);
}
