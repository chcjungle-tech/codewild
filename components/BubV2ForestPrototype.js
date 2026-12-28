"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Compass, Flag, Footprints, HelpCircle, Leaf, LockKeyhole, Map, Maximize2, MessageCircle, Minimize2, NotebookPen, Radio, Search, Settings2, ShieldCheck, Sparkles, Tent, Timer, TreePine, Trophy, Users, X, Zap, Coins, Coffee, Flame, ListChecks } from "lucide-react";
import BubV2PcGate from "./BubV2PcGate";
import { VowEmblem } from "./VowBrand";

const stops = [
  { name: "Forest gate", task: "Check-in", icon: Flag, x: 10, y: 76, text: "Every adventure starts with showing up. Make yourself at home in VOW." },
  { name: "Ranger lodge", task: "Gamer Code & handbook", icon: BookOpen, x: 21, y: 59, text: "Get to know the rules of the forest before you begin your journey." },
  { name: "Notice board", task: "SOD announcement", icon: Radio, x: 19, y: 36, text: "Read today's announcement and find out what lies ahead." },
  { name: "Trail junction", task: "Genre & question", icon: Compass, x: 33, y: 20, text: "Seven genres. Different paths. Choose the question that makes you curious." },
  { name: "Research camp", task: "Mission & Start", icon: Tent, x: 45, y: 24, text: "Read your mission. Your discovery timer starts only when you choose Start." },
  { name: "Explorer’s desk", task: "Discovery", icon: Search, x: 34, y: 44, text: "Ask better questions, explore your topic and put your findings into your own words." },
  { name: "Rest clearing", task: "Protected break", icon: Coffee, x: 57, y: 39, text: "A quiet place to take your full ten-minute break before the next part of the trail." },
  { name: "Knowledge grove", task: "Forest activities", icon: TreePine, x: 69, y: 24, text: "Research Network, Cache and Connection. Find your own examples and save your original thoughts." },
  { name: "Campfire", task: "Group discussion", icon: Flame, x: 83, y: 43, text: "Listen, share and compare ideas once your group has submitted its independent work." },
  { name: "Guide’s clearing", task: "Worked examples", icon: BookOpen, x: 87, y: 66, text: "Follow two examples demonstrated by MC. This is guided practice, with no score." },
  { name: "Challenge clearing", task: "Daily Five", icon: ListChecks, x: 70, y: 72, text: "Five questions to show what you understand. The real answer window needs MC browser approval." },
  { name: "Base camp", task: "EOD reflection", icon: NotebookPen, x: 54, y: 81, text: "Look back on your discoveries, share where you got stuck and save your end-of-day reflection." },
];

function ForestDialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement, node = ref.current;
    node.showModal();
    return () => { node.close(); if (previous?.isConnected && previous.getClientRects().length) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className="vfp-dialog" aria-labelledby="vfp-dialog-title" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === ref.current) close(); }}><header><h2 id="vfp-dialog-title">{title}</h2><button type="button" aria-label="Close dialog" onClick={close}><X size={20}/></button></header><div>{children}</div></dialog>;
}

export default function BubV2ForestPrototype() {
  return <div className="vfp-page"><BubV2PcGate><ForestGame /></BubV2PcGate></div>;
}

function ForestGame() {
  const [scene, setScene] = useState("region"), [selected, setSelected] = useState(0), [explorer, setExplorer] = useState(0), [walking, setWalking] = useState(false), [transition, setTransition] = useState(false);
  const [modal, setModal] = useState(null), [still, setStill] = useState(false), [systemStill, setSystemStill] = useState(false), [full, setFull] = useState(false);
  const [draft, setDraft] = useState({ link: "", findings: "" }), [saved, setSaved] = useState(null), [notice, setNotice] = useState(""), [visited, setVisited] = useState([]);
  const timers = useRef([]), walkTimers = useRef([]), explorerAt = useRef(0), title = useRef(null), ready = useRef(false);
  const reduced = still || systemStill, stop = stops[selected], Icon = stop.icon;
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)"), update = () => setSystemStill(media.matches), fullscreen = () => setFull(Boolean(document.fullscreenElement));
    update(); media.addEventListener("change", update); document.addEventListener("fullscreenchange", fullscreen);
    return () => { media.removeEventListener("change", update); document.removeEventListener("fullscreenchange", fullscreen); timers.current.forEach(clearTimeout); walkTimers.current.forEach(clearTimeout); };
  }, []);
  useEffect(() => {
    if (ready.current) title.current?.focus({ preventScroll: true });
    ready.current = true;
  }, [scene]);
  function go(next) {
    if (transition) return;
    setNotice("");
    if (reduced) { setScene(next); return; }
    setTransition(true);
    timers.current.push(setTimeout(() => setScene(next), 220), setTimeout(() => setTransition(false), 520));
  }
  function visit(index) {
    setSelected(index); setNotice("");
    walkTimers.current.forEach(clearTimeout); walkTimers.current = [];
    const start = explorerAt.current;
    if (reduced || start === index) { setExplorer(index); explorerAt.current = index; setWalking(false); return; }
    setWalking(true);
    const direction = index > start ? 1 : -1, distance = Math.abs(index - start);
    for (let step = 1; step <= distance; step++) {
      const destination = start + step * direction;
      walkTimers.current.push(setTimeout(() => { explorerAt.current = destination; setExplorer(destination); }, (step - 1) * 260));
    }
    walkTimers.current.push(setTimeout(() => setWalking(false), distance * 260));
  }
  function completePreview() {
    setVisited(previous => previous.includes(selected) ? previous : [...previous, selected]);
    if (selected < stops.length - 1) visit(selected + 1);
    setNotice("Demo checkpoint explored. No real progress or rewards changed.");
  }
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch { setNotice("Full screen is unavailable here. You can keep exploring in this window."); }
  }
  return <main className={`vfp-game ${reduced ? "vfp-still" : ""}`} data-scene={scene}>
    <header className="vfp-header">
      <a className="vfp-brand" href="/bub-v2/forest-prototype" aria-label="VOW forest prototype home"><VowEmblem decorative eager/><span><strong>VOW</strong><small>VOYAGE OF WILDERNESS</small></span></a>
      <nav aria-label="Forest navigation"><button type="button" aria-current={scene === "region" ? "page" : undefined} disabled={transition} onClick={() => go("region")}><TreePine size={17}/> Expedition</button><span>/</span><button type="button" aria-current={scene === "week" ? "page" : undefined} disabled={transition} onClick={() => go("week")}>Week 1</button>{(scene === "trail" || scene === "activity") && <><span>/</span><button type="button" aria-current="page" disabled={transition} onClick={() => go("trail")}>Day 1</button></>}</nav>
      <div className="vfp-tools"><span className="vfp-avatar">EX</span><span className="vfp-player">Explorer<small>Demo player</small></span><button type="button" aria-label={full ? "Exit full screen" : "Enter full screen"} onClick={fullscreen}>{full ? <Minimize2 size={19}/> : <Maximize2 size={19}/>}</button><button type="button" aria-label="Journey settings" onClick={() => setModal("settings")}><Settings2 size={19}/></button></div>
    </header>
    <div className="vfp-demo"><span><span className="vfp-demo-dot"/> F1 VISUAL PROTOTYPE</span><p>Demo data · no real progress, timers or balances are changed.</p><span>PC EDITION</span></div>
    <section className="vfp-hud" aria-label="Demo player balances">
      <div className="vfp-chapter"><Compass size={24}/><span><small>YOUR EXPEDITION</small><strong>{scene === "region" ? "The forest awaits" : scene === "week" ? "Week 1 · Into the wild" : "Week 1 / Day 1"}</strong></span></div>
      <div className="vfp-balances"><button type="button" onClick={() => setModal("energy")}><Zap/><span><small>Your energy</small><strong>5 <em>/ 5</em></strong></span></button><button type="button" onClick={() => setModal("credits")}><Coins/><span><small>Group credits</small><strong>500</strong></span></button><button type="button" onClick={() => setModal("rewards")}><Trophy/><span><small>Seeds & trophies</small><strong className="vfp-pending">Pending</strong></span></button></div>
      <button type="button" className="vfp-help" onClick={() => setModal("help")}><HelpCircle size={18}/><span>Need a hand?</span></button>
    </section>
    <div className="vfp-world">
      {scene === "region" && <section className="vfp-region">
        <div className="vfp-welcome"><p className="vfp-eyebrow"><Leaf size={15}/> YOUR NEXT CHAPTER</p><h1 ref={title} tabIndex={-1}>Curiosity is<br/>your compass.</h1><p>Step into the forest. Follow your questions.<br/>Discover what you can do.</p><button type="button" className="vfp-primary" disabled={transition} onClick={() => go("week")}>Explore Week 1 <ArrowRight size={19}/></button><span className="vfp-small-note"><Footprints size={15}/> One trail. A new discovery at every stop.</span></div>
        <button type="button" className="vfp-region-marker" disabled={transition} onClick={() => go("week")}><span><TreePine size={34}/></span><small>YOUR JOURNEY STARTS HERE</small><strong>Week 1</strong><p>Into the wild <ArrowRight size={15}/></p></button>
        <div className="vfp-scene-caption"><span>01 / THE VERDANT WILDS</span><span>Explore · Connect · Grow</span></div>
      </section>}
      {scene === "week" && <section className="vfp-week">
        <div className="vfp-scene-title"><p className="vfp-eyebrow">WEEK 01 · INTO THE WILD</p><h1 ref={title} tabIndex={-1}>Every day, a little deeper.</h1><p>Your first trail is ready to explore.</p></div>
        <div className="vfp-days">{[1, 2, 3].map(day => <button type="button" key={day} className={`vfp-day vfp-day-${day}`} disabled={transition} aria-label={day === 1 ? "Explore Day 1" : `Day ${day} locked`} onClick={() => day === 1 ? go("trail") : setModal(`day${day}`)}><span className="vfp-day-number">0{day}</span><span className="vfp-day-symbol">{day === 1 ? <Footprints size={32}/> : <LockKeyhole size={25}/>}</span><span className="vfp-day-info"><small>{day === 1 ? "EXPLORE THE PROTOTYPE" : "AHEAD ON THE TRAIL"}</small><strong>Day {day}</strong><p>{day === 1 ? "Discover & connect" : "More adventures await"}</p><span>{day === 1 ? <>Enter the forest <ArrowRight size={17}/></> : <><LockKeyhole size={13}/> Locked</>}</span></span></button>)}</div>
        <div className="vfp-scene-caption"><span><ShieldCheck size={15}/> Future days stay locked</span><span>This preview does not start a class session</span></div>
      </section>}
      {scene === "trail" && <section className="vfp-trail">
        <div className="vfp-map-area"><div className="vfp-map-heading"><p className="vfp-eyebrow">DAY 01 · DISCOVER & CONNECT</p><h1 ref={title} tabIndex={-1}>Find your own path.</h1><p>Choose a location to preview the journey.</p></div>
          <div className="vfp-map" aria-label="Day 1 overhead forest trail">
            <img className="vfp-terrain" src="/images/vow-v2/deep-forest-overhead-v1.webp" alt="Straight-down map of deep forest canopy with narrow woodland trails and small clearings" width="1536" height="1024" decoding="async" draggable="false"/>
            <div className="vfp-map-shade" aria-hidden="true"/>
            <svg className="vfp-trail-line" viewBox="0 0 1000 666.667" preserveAspectRatio="none" aria-hidden="true"><polyline className="vfp-ground-edge" points={stops.map(row => `${row.x * 10},${row.y * 6.66667}`).join(" ")}/><polyline className="vfp-ground-path" points={stops.map(row => `${row.x * 10},${row.y * 6.66667}`).join(" ")}/><polyline className="vfp-route-dashes" points={stops.map(row => `${row.x * 10},${row.y * 6.66667}`).join(" ")}/></svg>
            {stops.map((row, index) => { const NodeIcon = row.icon; return <button type="button" key={row.name} style={{ left: `${row.x}%`, top: `${row.y}%` }} className={`vfp-node ${selected === index ? "is-current" : ""} ${visited.includes(index) ? "is-explored" : ""}`} aria-pressed={selected === index} aria-label={`Preview ${row.task}`} onClick={() => visit(index)}><span>{visited.includes(index) ? <Check size={19}/> : <NodeIcon size={19}/>}</span><small>{String(index + 1).padStart(2, "0")} · {row.task === "Gamer Code & handbook" ? "Handbook" : row.task === "Genre & question" ? "Your route" : row.task === "Protected break" ? "Break" : row.task === "Forest activities" ? "Forest" : row.task === "Group discussion" ? "Discussion" : row.task === "Worked examples" ? "Examples" : row.task === "EOD reflection" ? "EOD" : row.task === "SOD announcement" ? "SOD" : row.task === "Mission & Start" ? "Mission" : row.task}</small></button>; })}
            <div className={`vfp-explorer ${walking ? "is-walking" : ""}`} style={{ left: `${stops[explorer].x}%`, top: `${stops[explorer].y}%` }} aria-label={`Explorer at ${stops[explorer].name}`}><span><Footprints size={22}/></span><small>YOU</small></div>
            <div className="vfp-north" aria-hidden="true"><span>N</span><Compass size={25}/></div><span className="vfp-map-label">THE DEEP WILDS · DAY 01</span>
          </div>
          <div className="vfp-map-legend"><span><i className="current"/> Selected</span><span><i className="explored"/> Explored in demo</span><span>All locations are previews</span></div>
        </div>
        <aside className="vfp-location" aria-label="Selected location"><div className="vfp-location-top"><span>TRAIL STOP {String(selected + 1).padStart(2, "0")} / 12</span><Icon size={27}/></div><div className="vfp-location-copy"><p className="vfp-eyebrow">{stop.task}</p><h2>{stop.name}</h2><p>{stop.text}</p><div className="vfp-preview-note"><Sparkles size={17}/><p>Visual preview<br/><span>Real task access will follow MC releases, scheduled times and prerequisites.</span></p></div></div><div className="vfp-location-actions"><button type="button" className="vfp-primary" disabled={transition} onClick={() => go("activity")}>{selected === 5 ? "Open research workspace" : "Preview location"}<ArrowRight size={18}/></button><button type="button" className="vfp-secondary" onClick={() => setModal("team")}><Users size={16}/> Your team</button></div></aside>
      </section>}
      {scene === "activity" && <section className="vfp-activity">
        <aside className="vfp-activity-rail"><button type="button" className="vfp-map-back" disabled={transition} onClick={() => go("trail")}><ArrowLeft size={17}/> Back to trail</button><span className="vfp-location-emblem"><Icon size={34}/></span><p className="vfp-eyebrow">TRAIL STOP {String(selected + 1).padStart(2, "0")}</p><h2>{stop.name}</h2><p>{stop.text}</p><div className="vfp-rail-bottom"><Leaf size={19}/><p>Make room for<br/><strong>a little curiosity.</strong></p></div></aside>
        <div className="vfp-workspace"><header><div><p className="vfp-eyebrow">DAY 1 / {stop.name.toUpperCase()}</p><h1 ref={title} tabIndex={-1}>{selected === 5 ? "Follow your question." : stop.task}</h1></div><div className="vfp-demo-timer"><Timer size={19}/><span>{selected === 5 ? "90:00" : "PREVIEW"}<small>{selected === 5 ? "Demo · timer not running" : "No task has started"}</small></span></div></header>
          <div className="vfp-work-scroll" tabIndex={0} aria-label="Activity reading and writing area">{selected === 5 ? <><div className="vfp-question"><span><Compass size={17}/> SAMPLE RESEARCH QUESTION</span><h2>How does a forest stay connected?</h2><p>Explore what connects life in a forest, why those connections matter and where you can observe them. Discover your own examples.</p><small>Sample content for this visual prototype. Your chosen genre question will appear here in the connected version.</small></div><div className="vfp-research-fields"><label>Chat conversation link<input type="url" value={draft.link} placeholder="Paste your ChatGPT conversation link" onChange={e => setDraft(value => ({ ...value, link: e.target.value }))}/><small>Preview only. No link is sent or checked.</small></label><label>Your findings<textarea value={draft.findings} placeholder="What did you discover? Explain it in your own words…" onChange={e => setDraft(value => ({ ...value, findings: e.target.value }))}/></label></div></> : <div className="vfp-location-preview"><Icon size={46}/><h2>{stop.name}</h2><p>{stop.text}</p><div className="vfp-preview-note"><ShieldCheck size={20}/><p>This is a scene preview.<br/><span>Real forms, task releases and saved progress connect in F2 and F3.</span></p></div><button type="button" className="vfp-secondary" onClick={() => { visit(5); setSaved(null); }}>Try the sample research workspace <ArrowRight size={17}/></button></div>}</div>
          <footer><p>{selected === 5 ? saved ? draft.link === saved.link && draft.findings === saved.findings ? "Demo draft saved in this tab" : "Unsaved demo changes" : "Demo draft · kept while you explore this page" : "Preview actions do not complete a real task"}</p>{selected === 5 ? <><button type="button" className="vfp-secondary" onClick={() => { setSaved({ ...draft }); setNotice("Demo draft saved. Refreshing this prototype clears demo work."); }}>Save demo draft</button><button type="button" className="vfp-primary" onClick={() => setModal("submit")}>Preview submission <ArrowRight size={17}/></button></> : <button type="button" className="vfp-primary" onClick={() => { completePreview(); go("trail"); }}>Explore next stop <ArrowRight size={17}/></button>}</footer>
        </div>
      </section>}
      <div className={`vfp-canopy ${transition ? "is-changing" : ""}`} aria-hidden="true"/>
    </div>
    <footer className="vfp-bottom"><span><Leaf size={13}/> VOW · A LITTLE FURTHER, A LITTLE WISER.</span><span>Forest prototype · F1</span></footer>
    <div className={`vfp-toast ${notice ? "is-visible" : ""}`} role="status">{notice && <><Check size={17}/><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15}/></button></>}</div>
    {modal && <ForestDialog title={modal === "settings" ? "Make yourself comfortable" : modal === "rewards" ? "Your seeds & trophies" : modal === "energy" ? "Your energy" : modal === "credits" ? "Your group credits" : modal === "team" ? "Your team" : modal === "submit" ? "Submission preview" : modal.startsWith("day") ? `Day ${modal.slice(3)} is still ahead` : "A little help on the trail"} close={() => setModal(null)}>
      {modal === "settings" ? <><p>Keep the forest calm, or enjoy the trail movement.</p><button type="button" className="vfp-setting" aria-pressed={still} onClick={() => setStill(!still)}><span><strong>Reduced motion</strong><small>{systemStill ? "Your device already requests reduced motion." : "Skip explorer movement and scene transitions."}</small></span><b>{reduced ? "On" : "Off"}</b></button><p className="vfp-dialog-note">Sound is off. F1 includes no audio.</p></> : modal === "energy" ? <p>The demo shows <strong>5 / 5</strong>. In Week 1, energy stays fixed. Moving around the forest does not spend energy.</p> : modal === "credits" ? <p>The demo shows <strong>500 shared group credits</strong>. In the connected game, a competition entry costs 30 and a Good question earns 50. Ordinary help is free. This prototype spends nothing.</p> : modal === "rewards" ? <p>Seeds and trophies are <strong>Pending</strong> in this preview. The connected game will show settled rewards under CC-approved rules. Exploring a location does not award rewards.</p> : modal === "team" ? <p>Your real team name, members and assigned MC will appear here when the UI connects to V2. This prototype has no college or account connection.</p> : modal === "submit" ? <><p>This is where the real game will ask you to confirm and submit your discovery. F1 does not send your work.</p><button type="button" className="vfp-primary" onClick={() => { setModal(null); setNotice("Submission preview finished. Your demo draft is still here."); }}>Keep exploring <Check size={17}/></button></> : modal.startsWith("day") ? <p>Only Day 1 is included in this prototype. Later days stay locked.</p> : <><p>Start with Week 1, enter Day 1 and choose a trail location. Try the Explorer’s desk to preview the research workspace.</p><p>All checkpoints are available for visual review. The connected game will keep its scheduled openings, deadlines and required steps.</p><p className="vfp-dialog-note"><MessageCircle size={16}/> Ordinary help stays free.</p></>}
    </ForestDialog>}
  </main>;
}
