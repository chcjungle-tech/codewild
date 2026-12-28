"use client";
import {V2UnreadDot} from './BubV2Inbox';
import { useId, useRef, useState } from "react";
import { Info, AlertCircle } from "lucide-react";
import { Modal, Panel } from "./ui";

export function BubV2StaffPanel({ children, className = "", ...props }) {
  return <Panel {...props} className={`bubv2-staff-panel ${className}`}><div className="bubv2-panel-body">{children}</div></Panel>;
}

export function BubV2Dialog({ children, ...props }) {
  return <Modal {...props}><div className="bubv2-dialog-body">{children}</div></Modal>;
}

export function BubV2BankPreview({ bank }) {
  const [page,setPage]=useState(0),[genreId,setGenreId]=useState(bank?.genres[0]?.id),[question,setQuestion]=useState(0);
  if (!bank?.genres.length) return <p>The predefined bank is unavailable. Refresh before approving.</p>;
  const genre=bank.genres.find(row=>row.id===genreId)||bank.genres[0],item=genre.questions[question];
  return <div className="bubv2-bank-preview"><p>Bank {bank.version} · {bank.genres.length} genres. Choose a genre and question to review.</p><BubV2Tabs label="Predefined bank genres" items={bank.genres.slice(page*6,page*6+6).map(row=>[row.id,row.name])} value={genre.id} onChange={id=>{setGenreId(id);setQuestion(0);}}/>
    <div className="bubv2-pagination"><button type="button" className="btn" disabled={!page} onClick={()=>setPage(page-1)}>Previous genres</button><span>{page+1} / {Math.ceil(bank.genres.length/6)}</span><button type="button" className="btn" disabled={(page+1)*6>=bank.genres.length} onClick={()=>setPage(page+1)}>Next genres</button></div>
    <h3>{genre.name}</h3><BubV2Tabs label="Predefined question preview" items={genre.questions.map((row,index)=>[index,`Question ${index+1}`])} value={question} onChange={setQuestion}/><article><h4>{item.title}</h4><p>{item.prompt}</p></article></div>;
}

export function BubV2Info({ label = "How this works", children }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="bubv2-info-button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Info size={16} aria-hidden="true" /><span>{label}</span></button>
    {open && <BubV2Dialog title={label} kicker="VOW 2.0 / INFORMATION" portal close={() => setOpen(false)}><div className="bubv2-help-copy">{children}</div></BubV2Dialog>}</>;
}

export function BubV2Readiness({ issues = [], label = "items need attention", groups = [], onNavigate, unsaved = false }) {
  const [open, setOpen] = useState(false), [selected,setSelected] = useState(null), [page,setPage] = useState(0);
  const active = groups.find(group => group.id === selected) || groups[0];
  if (!issues.length) return null;
  return <div className="bubv2-readiness-summary" role="status"><AlertCircle size={17} aria-hidden="true" /><span>{issues.length} {label}</span><button type="button" onClick={() => setOpen(true)}>View missing requirements</button>
    {open && <BubV2Dialog title="Complete the required content" kicker="VOW 2.0 / BEFORE APPROVAL" portal close={() => setOpen(false)}>
      <div className="bubv2-requirement-tasks"><p>{issues.length} {label}. {onNavigate ? "Choose a section, then Edit to go straight to the missing content." : "Review the requirements below."}</p>
        {unsaved && <p className="bubv2-requirement-note">Progress includes your unsaved edits. Save the draft before approving.</p>}
        {active ? <><BubV2Tabs label="Missing content sections" items={groups.map(group => [group.id,`${group.title} (${group.items.length})`])} value={active.id} onChange={setSelected}/>
          <h3>{active.title}</h3><div className="bubv2-requirement-cards">{active.items.map(item => <article key={item.id}><div><strong>{item.target?.scenarioIndex !== undefined ? `Scenario ${item.target.scenarioIndex+1}` : item.title}</strong><p>{item.description}</p></div>{item.target && onNavigate && <button type="button" className="btn" onClick={() => { setOpen(false); onNavigate(item.target); }}>Edit {item.target?.scenarioIndex !== undefined ? `scenario ${item.target.scenarioIndex+1}` : item.title}</button>}</article>)}</div></>
          : <><ul className="bubv2-help-copy">{issues.slice(page*4,page*4+4).map(issue => <li key={issue}>{issue}</li>)}</ul>{issues.length>4 && <div className="bubv2-pagination"><button type="button" className="btn" disabled={!page} onClick={() => setPage(page-1)}>Previous</button><span>{page+1} / {Math.ceil(issues.length/4)}</span><button type="button" className="btn" disabled={(page+1)*4>=issues.length} onClick={() => setPage(page+1)}>Next</button></div>}</>}
      </div></BubV2Dialog>}</div>;
}

export function BubV2Tabs({ label, items, value, onChange, disabled = false, unread={} }) {
  const id = useId(), root = useRef(null);
  function keyDown(event) {
    if (disabled) return;
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = Math.max(0, items.findIndex(item => item[0] === value));
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    onChange(items[next][0]); root.current.querySelectorAll("button")[next]?.focus();
  }
  return <nav ref={root} className="bubv2-workspace-tabs" aria-label={label} onKeyDown={keyDown}>{items.map(([key, text]) => <button type="button" key={key} id={`${id}-${key}`} disabled={disabled} aria-pressed={value === key} aria-current={value === key ? "true" : undefined} onClick={() => onChange(key)}>{text}<V2UnreadDot count={unread[key]||0}/></button>)}</nav>;
}

// Mount a section on first visit, then park it hidden/inert to retain in-memory
// drafts and conflict versions. Only the selected section participates in layout.
export function BubV2KeptPane({ active, label, children, onEdit, onDiscard }) {
  const visited = useRef(active);
  if (active) visited.current = true;
  if (!visited.current) return null;
  return <section className="bubv2-working-pane" aria-label={label} hidden={!active} inert={!active || undefined} onInputCapture={onEdit} onClickCapture={event => {
    const button = event.target.closest?.("button");
    if (button && !button.disabled && /^(Cancel |Reload saved |Load saved )/.test(button.textContent.trim())) onDiscard?.();
  }}>{children}</section>;
}
