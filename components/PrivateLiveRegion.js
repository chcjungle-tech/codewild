"use client";
import { useEffect, useRef } from "react";
export default function PrivateLiveRegion({ ready, children, hideOnBackground = true }) {
  const node = useRef(null);
  useEffect(() => {
    // Hide synchronously before a page enters the back/forward cache.
    const hide = () => {
      if (node.current) node.current.hidden = true;
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") hide();
    };
    window.addEventListener("pagehide", hide);
    if(hideOnBackground)document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [hideOnBackground]);
  return (
    <div className="live-private-region" ref={node} hidden={!ready}>
      {children}
    </div>
  );
}
