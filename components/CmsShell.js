"use client";
import { useEffect, useState } from "react";
import Link from "./WorkspaceLink";
import { Activity, Bell, BookOpen, Building2, CalendarDays, ChevronRight, Columns3, FileBarChart, KeyRound, Mail, Menu, Network, Radar, Radio, ShieldCheck, SquareTerminal, X, Zap } from "lucide-react";
import { brand } from "@/lib/brand.js";
import { cmsCollegeNavigation, cmsHomeHref } from "@/lib/cms-navigation.js";
import { globalCCPath } from "@/lib/global-cc-path.js";
import NavLogoutButton from "./NavLogoutButton";
import GlobalCCScopeBar from "./GlobalCCScopeBar";
import { platformApi } from "@/lib/platform-client.js";
const icons = {Radar, Radio, Network, ShieldCheck, Zap, FileBarChart, SquareTerminal, BookOpen, CalendarDays, Bell, Columns3};
const globalPages = [["colleges",Building2,"All colleges"],["administrators",ShieldCheck,"CC accounts"],["recovery",Mail,"Recovery"],["activity",Activity,"Activity"],["account",KeyRound,"Account"]];
export default function CmsShell({admin, scope, college, screen, view = "colleges", onGlobalNavigate, onCollegeChange, onCohortChange, onLogout, signingOut, title, actions, children, dialogs, v2UnreadCount=0}) {
  const [mobile,setMobile]=useState(false);
  const [loggingOut,setLoggingOut]=useState(false),[logoutError,setLogoutError]=useState("");
  async function logout(){if(onLogout)return onLogout();if(loggingOut)return;setLoggingOut(true);try{await platformApi("auth/logout",{body:{}});window.location.assign("/platform");}catch(error){setLogoutError(error.message);setLoggingOut(false);}}
  useEffect(()=>{if(!mobile)return;const key=e=>{if(e.key==="Escape")setMobile(false);};document.addEventListener("keydown",key);return()=>document.removeEventListener("keydown",key);},[mobile]);
  const forced=admin.mustChangePassword;
  const collegeReady=scope?.cohortId && (!college?.status || college.status==="ACTIVE");
  const name=title || cmsCollegeNavigation.find(n=>n[1]===screen)?.[2] || globalPages.find(n=>n[0]===view)?.[2] || "CMS";
  return <div className="platform-admin pa-shell cms-portal" data-role="CENTRE_COMMAND">
    <a className="cms-skip" href="#main-content">Skip to content</a>
    {mobile&&<button className="cms-sidebar-shade" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
    <aside id="cms-navigation" className={`pa-sidebar cms-sidebar ${mobile?"is-open":""}`} aria-label="CMS navigation">
      <Link prefetch={false} className="pa-brand" href="/platform" aria-label={`${brand.name} CMS`}><img className="pa-brand-emblem" src={brand.logo} alt="" width={44} height={44}/><span className="pa-brand-copy"><strong>{brand.shortName}</strong><small>{brand.name}</small></span><span className="pa-brand-label">CMS</span></Link>
      <button className="pa-icon cms-nav-close" aria-label="Close navigation" onClick={()=>setMobile(false)}><X size={19}/></button>
      <div className="cms-nav-scroll" tabIndex={0} role="region" aria-label="College and CMS menu">
        <div className="pa-sidebar-caption">CMS ADMINISTRATION</div>
        <nav aria-label="Platform navigation">{globalPages.map(([key,Icon,label])=>{const active=!screen&&view===key,disabled=forced&&key!=="account",content=<><Icon size={17}/><span>{label}</span></>;return onGlobalNavigate?<button key={key} className={active?"is-active":""} aria-current={active?"page":undefined} disabled={disabled} onClick={()=>{setMobile(false);onGlobalNavigate(key);}}>{content}</button>:disabled?<span key={key} className="cms-nav-link is-disabled" aria-disabled="true">{content}</span>:<Link prefetch={false} key={key} className={`cms-nav-link ${active?"is-active":""}`} href={cmsHomeHref(key,key==="colleges"?null:scope)} onClick={()=>setMobile(false)}>{content}</Link>;})}</nav>
        {scope?.collegeId && <>
        <div className="pa-sidebar-caption">COLLEGE TOOLS</div><p className="cms-nav-context">{college?.name || "Choose a college to get started"}</p>
        <nav aria-label="College tools">{cmsCollegeNavigation.map(([code,path,label,icon])=>{const Icon=icons[icon] || ShieldCheck,active=screen===path;return collegeReady&&!forced?<Link prefetch={false} key={code} href={globalCCPath(scope.collegeId,scope.cohortId,path)} className={`cms-nav-link ${active?"is-active":""}`} aria-current={active?"page":undefined} onClick={()=>setMobile(false)}><Icon size={17}/><span>{label}</span></Link>:<span key={code} className="cms-nav-link is-disabled" aria-disabled="true"><Icon size={17}/><span>{label}</span></span>;})}</nav>
        {collegeReady&&!forced&&<Link prefetch={false} className="cms-nav-link" href={`/bub-v2/day1?collegeId=${encodeURIComponent(scope.collegeId)}&cohortId=${encodeURIComponent(scope.cohortId)}`}><BookOpen size={17}/><span>Version 2 · Day 1</span>{screen==="bub-v2-day1"&&v2UnreadCount>0&&<i className="v2-unread-dot" role="img" aria-label="Unread V2 updates"/>}</Link>}
        </>}
      </div>
      <div className="pa-sidebar-foot"><div className="pa-admin-identity"><span className="pa-avatar">{admin.name?.[0]||"C"}</span><div><strong>{admin.name}</strong><small title={admin.email}>CC · {admin.email}</small></div></div><NavLogoutButton busy={signingOut||loggingOut} onClick={logout}/>{logoutError&&<p role="alert">{logoutError}</p>}</div>
    </aside>
    <section className="pa-workspace cms-workspace">
      <header className="pa-topbar cms-topbar"><div><button className="pa-icon cms-menu-toggle" aria-label="Open CMS navigation" aria-expanded={mobile} aria-controls="cms-navigation" onClick={()=>setMobile(true)}><Menu size={20}/></button><Link prefetch={false} href="/platform">VOW CMS</Link><ChevronRight size={14}/><strong>{name}</strong></div><div className="cms-topbar-actions">{actions}<span className="pa-platform-label"><ShieldCheck size={15}/>CC</span></div></header>
      {!forced&&<GlobalCCScopeBar scope={scope} college={college} screen={screen} onCollegeChange={onCollegeChange} onCohortChange={onCohortChange}/>}
      <main id="main-content" className={`pa-content ${screen?"main-content field-mode cms-college-content":""}`} data-screen={screen}>{children}</main>
    </section>{dialogs}
  </div>;
}
