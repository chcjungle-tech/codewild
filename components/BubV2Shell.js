"use client";
import { useEffect, useRef, useState } from "react";
import { Award, Bell, BookOpen, CalendarDays, Columns3, Compass, FileBarChart, HeartPulse, LayoutDashboard, Menu, Network, NotebookPen, Radar, Radio, ShieldCheck, SquareTerminal, Trophy, Users, X, Zap } from "lucide-react";
import CmsShell from "./CmsShell";
import VowBrand from "./VowBrand";
import NavLogoutButton from "./NavLogoutButton";
import { CollegePortalContext, GlobalWorkspaceContext } from "./WorkspaceLink";
import { v2GlobalDayHref, v2WorkspaceLinks } from "@/lib/bub-v2-navigation.js";
import { collegePortalHref } from "@/lib/college-portal-path.js";
import fetch from "@/lib/college-fetch.js";
import { watchBubV2SessionEnd } from "@/lib/bub-v2-session-watch.js";

const icons = { Award, Bell, BookOpen, CalendarDays, Columns3, Compass, FileBarChart, HeartPulse, LayoutDashboard, Network, NotebookPen, Radar, Radio, ShieldCheck, SquareTerminal, Trophy, Users, Zap };
const roles = { CENTRE_COMMAND: "Centre Command", MISSION_COMMANDER: "Mission Commander", GAMER: "Player" };

// Presentation only: never mount Arena/CmsCollegeWorkspace or fetch V1 game state.
export default function BubV2Shell({ user, workspace = {}, children, inboxControl, unreadCount=0 }) {
  const [open, setOpen] = useState(false), [narrow, setNarrow] = useState(false), [ended, setEnded] = useState(false), [loggingOut, setLoggingOut] = useState(false), [error, setError] = useState("");
  const navigation = useRef(null), trigger = useRef(null);
  const global = workspace.globalCC;
  useEffect(() => watchBubV2SessionEnd(() => { setEnded(true); setOpen(false); }), []);
  useEffect(() => {
    if (!global) return;
    // Decorate only this V2 instance of the shared CMS frame; V1 is untouched.
    const root = document.querySelector(".bubv2-cms-shell");
    root?.querySelector('.cms-nav-link[href*="/bub-v2/day1?"]')?.setAttribute("aria-current", "page");
    const restoreFocus = event => { if (event.key === "Escape" && root?.querySelector(".cms-sidebar.is-open")) root.querySelector('[aria-label="Open CMS navigation"]')?.focus(); };
    document.addEventListener("keydown", restoreFocus); return () => document.removeEventListener("keydown", restoreFocus);
  }, [global]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 960px)");
    const sync = () => { setNarrow(media.matches); if (!media.matches) setOpen(false); };
    sync(); media.addEventListener("change", sync); return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!open || global) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const controls = () => [...navigation.current.querySelectorAll("a[href],button:not(:disabled)")].filter(node => node.getClientRects().length);
    controls()[0]?.focus();
    const keys = event => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
      if (event.key === "Tab") {
        const list = controls(), first = list[0], last = list.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", keys);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener("keydown", keys); trigger.current?.focus(); };
  }, [open, global]);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: workspace.college?.id ? { "x-codewild-college": workspace.college.id } : {} });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      window.location.assign(collegePortalHref("/", workspace.portal));
    } catch (failure) { setError(failure.message); setLoggingOut(false); }
  }
  if (ended) return <main className="bubv2-session-ended panel"><h1>Your VOW session ended</h1><p>Sign in again to open your workspace.</p><a className="btn" href={global ? "/platform" : collegePortalHref("/", workspace.portal)}>Sign in again</a></main>;
  if (global) {
    const switchCollege = (id, options) => {
      if (!id) return window.location.assign("/platform");
      if (!options?.cohorts?.length) return window.location.assign(`/platform?college=${encodeURIComponent(id)}`);
      const cohort = options.cohorts.find(row => row.id === global.cohortId) || options.cohorts[0];
      window.location.assign(v2GlobalDayHref(id, cohort.id));
    };
    return <GlobalWorkspaceContext.Provider value={global}><div className="bubv2-shell bubv2-cms-shell" onClickCapture={event => {
      if (event.target.closest?.(".cms-sidebar a")) event.currentTarget.querySelector(".cms-nav-close")?.click();
    }}>
      <CmsShell admin={{ name: global.adminName || user.name, email: global.adminEmail || "" }} college={workspace.college} scope={global} screen="bub-v2-day1" title="VOW 2.0 · Day 1"
        actions={inboxControl} v2UnreadCount={unreadCount} onCollegeChange={switchCollege} onCohortChange={id => window.location.assign(v2GlobalDayHref(global.collegeId, id))}>
        {children}
      </CmsShell>
    </div></GlobalWorkspaceContext.Provider>;
  }
  const links = v2WorkspaceLinks(user.role, workspace);
  return <CollegePortalContext.Provider value={workspace.portal || null}><div className="arena field-mode bubv2-shell" data-role={user.role}>
    <a className="bubv2-skip" href="#bubv2-main">Skip to Day 1</a>
    {open && <button className="sidebar-shade bubv2-nav-shade" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside id="bubv2-navigation" ref={navigation} className={`sidebar ${open ? "open" : ""}`} aria-label="Expedition navigation" inert={narrow && !open ? true : undefined} aria-hidden={narrow && !open ? true : undefined}>
      <a href={links[0]?.href} className="brand bubv2-brand"><VowBrand /></a>
      <button className="icon-btn bubv2-nav-close" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={20} /></button>
      <div className="sidebar-scroll-area" tabIndex={0} role="region" aria-label="Workspace menu">
      <div className="sidebar-season"><span className="eyebrow">{workspace.college?.name || "VOW workspace"}</span><strong>{workspace.cohort?.name || "Your cohort"}</strong><span className="bubv2-scope-version">Before You Board · Version 2</span></div>
      <span className="nav-label">{user.role === "GAMER" ? "YOUR EXPEDITION" : user.role === "MISSION_COMMANDER" ? "GUIDE’S LOOKOUT" : "EXPEDITION COUNCIL"}</span>
      <nav aria-label="Workspace">{links.map(row => { const Icon = icons[row.icon] || Compass; return <a key={row.code} href={row.href} className={`nav-item ${row.active ? "active" : ""}`} aria-current={row.active ? "page" : undefined} onClick={() => setOpen(false)}><Icon size={18} /><span>{row.label}</span>{row.active&&unreadCount>0&&<i className="v2-unread-dot" role="img" aria-label="Unread V2 updates"/>}<small>{row.code}</small></a>; })}</nav>
      </div>
      <div className="bubv2-nav-account"><strong>{user.name}</strong><small>{roles[user.role]}</small><NavLogoutButton onClick={logout} busy={loggingOut} />{error && <p role="alert">{error}</p>}</div>
    </aside>
    <div className="workspace" inert={narrow && open ? true : undefined}>
      <header className="topbar"><div className="breadcrumbs"><button ref={trigger} className="icon-btn bubv2-menu-toggle" aria-label="Open navigation" aria-expanded={open} aria-controls="bubv2-navigation" onClick={() => setOpen(true)}><Menu size={20} /></button><Compass size={18} /><span>Before You Board</span><strong>Day 1</strong></div><div className="bubv2-shell-identity"><div><strong>{user.name}</strong><span>{roles[user.role]}</span></div>{inboxControl}</div></header>
      <div className="bubv2-scope-bar" aria-label="College and cohort"><span>{workspace.college?.name || "VOW workspace"}</span><span>{workspace.cohort?.name || "Your cohort"}</span><strong>VOW 2.0</strong></div>
      <main id="main-content" className="main-content">{children}</main>
    </div>
  </div></CollegePortalContext.Provider>;
}
