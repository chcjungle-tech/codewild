import { watchSessionEnd } from "./session-privacy.js";

// Read-only transport: never queues or replays a mutation after reconnect.
export function createForegroundUpdates({
  read,
  onError = () => {},
  onStatus = () => {},
  onSessionEnd = () => {},
  blocked = () => false,
  interval = 4000,
  timeout = 12000,
  env = { window, document, navigator, setTimeout:globalThis.setTimeout.bind(globalThis), clearTimeout:globalThis.clearTimeout.bind(globalThis) },
  watch = watchSessionEnd,
}) {
  let stopped = false,
    signedOut = false,
    running = false,
    timer,
    controller,
    epoch = 0,
    failures = 0;
  const clear = () => {
    if (timer !== undefined) env.clearTimeout(timer);
    timer = undefined;
  };
  const ready = () =>
    env.document.visibilityState !== "hidden" && env.navigator.onLine !== false;
  function schedule(delay = interval) {
    clear();
    if (!stopped && !signedOut && ready()) timer = env.setTimeout(run, delay);
  }
  function pause(kind,reason = "background") {
    clear();
    epoch++;
    controller?.abort();
    onStatus(kind,{reason});
  }
  async function run() {
    if (stopped || signedOut || running) return;
    clear();
    if (!ready()) {
      pause(env.navigator.onLine === false ? "offline" : "paused");
      return;
    }
    if (blocked()) {
      schedule(250);
      return;
    }
    running = true;
    const generation = epoch;
    controller = new AbortController();
    const request = controller;
    const deadline = env.setTimeout(() => request.abort(), timeout);
    onStatus(failures ? "retrying" : "checking");
    try {
      await read(
        request.signal,
        () =>
          !stopped &&
          !signedOut &&
          generation === epoch &&
          !request.signal.aborted,
      );
      if (
        stopped ||
        signedOut ||
        generation !== epoch ||
        request.signal.aborted
      )
        return;
      failures = 0;
      onStatus("live");
    } catch (error) {
      if (stopped || signedOut || generation !== epoch) return;
      failures++;
      if ([401, 403, 409].includes(error.status)) {
        signedOut = true;
        onStatus("access-ended");
        onSessionEnd();
      } else {
        onStatus(env.navigator.onLine === false ? "offline" : "retrying");
        onError(error);
      }
    } finally {
      env.clearTimeout(deadline);
      running = false;
      if (controller === request) controller = null;
      if (!stopped && !signedOut && ready())
        schedule(
          generation === epoch
            ? Math.min(interval * 2 ** Math.min(failures, 3), 30000)
            : 0,
        );
    }
  }
  const resume = () => {
    if (ready()) {
      if (!running) run();
    } else pause(env.navigator.onLine === false ? "offline" : "paused");
  };
  const pagehide = () => pause("paused","pagehide");
  const sessionEnd = () => {
    if (stopped || signedOut) return;
    signedOut = true;
    pause("access-ended");
    onSessionEnd();
  };
  env.document.addEventListener("visibilitychange", resume);
  for (const event of ["online", "offline", "focus", "pageshow"])
    env.window.addEventListener(event, resume);
  env.window.addEventListener("pagehide", pagehide);
  const unwatch = watch(sessionEnd);
  run();
  return {
    refresh: run,
    stop() {
      stopped = true;
      clear();
      epoch++;
      controller?.abort();
      unwatch();
      env.document.removeEventListener("visibilitychange", resume);
      for (const event of ["online", "offline", "focus", "pageshow"])
        env.window.removeEventListener(event, resume);
      env.window.removeEventListener("pagehide", pagehide);
    },
  };
}
