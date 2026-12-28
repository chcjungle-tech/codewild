"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RotateCw, Smartphone } from "lucide-react";
import { requestLandscapeMode } from "@/lib/landscape-mode.js";
import { isBubV2PortraitPage } from "@/lib/bub-v2-ui.js";
export default function OrientationFrame({ children }) {
  const path = usePathname() || "";
  const [publicWelcome, setPublicWelcome] = useState(false);
  const portraitAllowed = isBubV2PortraitPage(path) || publicWelcome;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const mounted = useRef(true);
  const landscapeDialog = useRef(null);
  useEffect(() => {
    setPublicWelcome(Boolean(document.querySelector('[data-vow-welcome]')));
  }, [path]);
  useEffect(() => {
    const dialog = landscapeDialog.current;
    const portrait = window.matchMedia("(orientation: portrait) and (max-width: 767px), (orientation: portrait) and (max-width: 1024px) and (any-pointer: coarse)");
    const sync = () => {
      if (!portraitAllowed && !document.querySelector('[data-vow-welcome]') && portrait.matches && !dialog.open) dialog.showModal();
      else if ((portraitAllowed || !portrait.matches) && dialog.open) dialog.close();
    };
    sync();
    portrait.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    return () => {
      portrait.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
      if (dialog.open) dialog.close();
    };
  }, [portraitAllowed]);
  useEffect(() => {
    mounted.current = true;
    if (portraitAllowed || document.querySelector('[data-vow-welcome]')) return () => { mounted.current = false; };
    const mobile = window.matchMedia("(any-pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) <= 1024;
    if (mobile) requestLandscapeMode({ orientation: window.screen.orientation }).then(result => {
      if (mounted.current && result === "unsupported") setStatus("Your browser cannot turn the screen automatically. Rotate your device sideways to continue.");
    });
    return () => { mounted.current = false; };
  }, [portraitAllowed]);
  const enterLandscape = async () => {
    if (busy) return;
    setBusy(true);
    const result = await requestLandscapeMode({ orientation: window.screen.orientation, root: document.documentElement, fullscreen: Boolean(document.fullscreenElement), enterFullscreen: true });
    if (mounted.current) {
      setStatus(result === "locked" ? "Landscape requested. If this screen stays visible, turn your device sideways." : "Your browser cannot turn the screen automatically. Rotate your device sideways to continue.");
      setBusy(false);
    }
  };
  return (
    <div
      className={`orientation-frame ${portraitAllowed ? "bub-v2-portrait" : "landscape-enforced"} ${/\/question-quest\/?$/.test(path) ? "focused-quest-view" : ""}`}
    >
      <dialog ref={landscapeDialog} className="landscape-required" aria-labelledby="landscape-title" onCancel={event => event.preventDefault()}>
        <div className="landscape-prompt">
          <span className="landscape-phone" aria-hidden="true"><Smartphone size={52} /><RotateCw size={28} /></span>
          <span className="landscape-kicker">VOYAGE OF WILDERNESS</span>
          <h1 id="landscape-title">Play in landscape</h1>
          <p>Your adventure needs a wider view. Turn your device sideways to keep the map, mission and controls in reach.</p>
          <button type="button" onClick={enterLandscape} disabled={busy}><RotateCw size={20} />{busy ? "Turning screen…" : "Enter landscape"}</button>
          <p className="landscape-status" role="status">{status || "Tap to turn automatically where supported, or rotate your device sideways."}</p>
          <small>Your place and saved answers stay here.</small>
        </div>
      </dialog>
      <div className="landscape-app-content">{children}</div>
    </div>
  );
}
