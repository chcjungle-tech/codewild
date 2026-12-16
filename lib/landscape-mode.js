// Browsers may allow this automatically for installed apps, but usually need
// fullscreen entered from a user gesture. A failed request never blocks retry.
export async function requestLandscapeMode({ orientation, root, fullscreen = false, enterFullscreen = false }) {
  if (typeof orientation?.lock !== "function") return "unsupported";
  if (enterFullscreen && !fullscreen && typeof root?.requestFullscreen === "function") {
    try { await root.requestFullscreen(); } catch { /* Installed apps may still allow the lock. */ }
  }
  try {
    await orientation.lock("landscape");
    return "locked";
  } catch {
    return "manual";
  }
}
