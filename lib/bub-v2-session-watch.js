// The standalone V2 page can use a college or global CC session. Clear private
// data for either logout kind instead of inferring session kind from its URL.
export function watchBubV2SessionEnd(callback) {
  if (typeof window === "undefined") return () => {};
  const local = () => callback();
  const storage = event => { if (event.key === "codewild:session-ended" && event.newValue) callback(); };
  let channel;
  window.addEventListener("codewild:session-ended", local);
  window.addEventListener("storage", storage);
  try {
    channel = new BroadcastChannel("codewild-session");
    channel.onmessage = event => { if (event.data?.type === "SESSION_ENDED") callback(); };
  } catch {}
  return () => {
    window.removeEventListener("codewild:session-ended", local);
    window.removeEventListener("storage", storage);
    channel?.close();
  };
}
