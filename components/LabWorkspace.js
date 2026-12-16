"use client";
import {useEffect,useRef,useState} from 'react';
import {Eye,EyeOff,Maximize2,Minimize2,RotateCcw} from 'lucide-react';
import {collegeStorageKey} from '@/lib/college-fetch.js';
import {defaultLabLayout,normalizeLabLayout,labGeometry,resizeLabPair} from '@/lib/lab-layout.js';
import LabFullscreenButton from './LabFullscreenButton';

export default function LabWorkspace({children,panels,storageKey='code-lab',flatten=[]}){
 const root=useRef(),grid=useRef(),cleanup=useRef(),latest=useRef();
 const [layout,setLayout]=useState(defaultLabLayout),[maximized,setMaximized]=useState(null),[compact,setCompact]=useState(false),[ready,setReady]=useState(false);
 const key=collegeStorageKey(`lab-layout:v1:${storageKey}`);
 latest.current={layout,maximized};
 useEffect(()=>{try{setLayout(normalizeLabLayout(JSON.parse(localStorage.getItem(key)||'{}')));}catch{}setReady(key);},[key]);
 useEffect(()=>{if(ready===key)try{localStorage.setItem(key,JSON.stringify(layout));}catch{}},[layout,key,ready]);
 const geometry=labGeometry(layout,panels.map(p=>p.id),maximized,compact);
 function apply(next,max=maximized){
  if(!grid.current)return;
  const plan=labGeometry(next,panels.map(p=>p.id),max,compact);
  grid.current.style.gridTemplateColumns=plan.columns;grid.current.style.gridTemplateRows=plan.rows;
  root.current.style.setProperty('--lab-workspace-size',`${next.height}px`);
  root.current.style.setProperty('--lab-editor-font-size',`${next.fontSize}px`);
  root.current.style.setProperty('--lab-editor-line-height',next.lineHeight);
  for(const panel of panels){const node=grid.current.querySelector(panel.selector);if(!node)continue;
   node.dataset.labPanel=panel.id;node.dataset.labHidden=String(!plan.visible.includes(panel.id));
   node.inert=!plan.visible.includes(panel.id);
   if(plan.placements[panel.id])Object.assign(node.style,plan.placements[panel.id]);
  }
  flatten.forEach(selector=>grid.current.querySelectorAll(selector).forEach(node=>node.dataset.labFlatten='true'));
  window.dispatchEvent(new Event('codewild:lab-layout'));
 }
 useEffect(()=>{apply(layout);});
 useEffect(()=>{
  let known=panels.map(p=>grid.current.querySelector(p.selector));
  const observer=new MutationObserver(()=>{const nodes=panels.map(p=>grid.current.querySelector(p.selector));if(nodes.some((node,i)=>node!==known[i])){known=nodes;apply(latest.current.layout,latest.current.maximized);}});
  observer.observe(grid.current,{childList:true,subtree:true});return()=>observer.disconnect();
 },[panels,compact,maximized]);
 useEffect(()=>{const observer=new ResizeObserver(entries=>setCompact(entries[0].contentRect.width<740));observer.observe(root.current);return()=>{observer.disconnect();cleanup.current?.();};},[]);
 useEffect(()=>{const escape=event=>{if(event.key==='Escape')setMaximized(null);};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[]);
 useEffect(()=>{const show=event=>{const id=event.detail?.panel;if(!panels.some(p=>p.id===id))return;setMaximized(null);setLayout(old=>({...old,hidden:old.hidden.filter(p=>p!==id)}));};root.current.addEventListener('codewild:lab-show-panel',show);return()=>root.current?.removeEventListener('codewild:lab-show-panel',show);},[panels]);
 function drag(event,divider){
  if(event.button!==0)return;event.preventDefault();cleanup.current?.();
  const start=latest.current.layout,axis=divider.axis;
  const a=grid.current.querySelector(`[data-lab-panel="${divider.before}"]`)?.getBoundingClientRect();
  const b=grid.current.querySelector(`[data-lab-panel="${divider.after}"]`)?.getBoundingClientRect();
  if(!a||!b)return;
  const origin=axis==='x'?a.left:a.top,extent=axis==='x'?b.right-a.left:b.bottom-a.top;
  let next=start,ratio=.5;
  const move=e=>{ratio=((axis==='x'?e.clientX:e.clientY)-origin)/extent;next=resizeLabPair(start,axis,divider.before,divider.after,ratio);apply(next);};
  const finish=()=>{clean();if(ratio<.04)setMaximized(divider.after);else if(ratio>.96)setMaximized(divider.before);setLayout(next);};
  const cancel=()=>{clean();apply(start);};
  const clean=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);document.body.classList.remove('lab-is-resizing');cleanup.current=null;};
  cleanup.current=clean;document.body.classList.add('lab-is-resizing');
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish,{once:true});window.addEventListener('pointercancel',cancel,{once:true});
 }
 function keyboard(event,d){const delta=['ArrowLeft','ArrowUp'].includes(event.key)?-.04:['ArrowRight','ArrowDown'].includes(event.key)?.04:0;if(!delta)return;event.preventDefault();const field=d.axis==='x'?'widths':'heights';setLayout(old=>resizeLabPair(old,d.axis,d.before,d.after,old[field][d.before]/(old[field][d.before]+old[field][d.after])+delta));}
 return <section className="lab-workspace" ref={root} aria-label="Adjustable Code Lab workspace" data-maximized={maximized||undefined}>
  <div className="lab-layout-toolbar" aria-label="Workspace layout controls">
   <div className="lab-panel-controls">{panels.map(panel=><div className="lab-panel-control" key={panel.id}>
    <button type="button" aria-pressed={!layout.hidden.includes(panel.id)} aria-label={`${layout.hidden.includes(panel.id)?'Show':'Hide'} ${panel.label}`} onClick={()=>{setMaximized(null);setLayout(old=>({...old,hidden:old.hidden.includes(panel.id)?old.hidden.filter(id=>id!==panel.id):[...old.hidden,panel.id]}));}}>{layout.hidden.includes(panel.id)?<EyeOff size={14}/>:<Eye size={14}/>} {panel.label}</button>
    <button type="button" title={`Maximize ${panel.label}`} aria-label={maximized===panel.id?`Restore ${panel.label}`:`Maximize ${panel.label}`} onClick={()=>{setLayout(old=>({...old,hidden:old.hidden.filter(id=>id!==panel.id)}));setMaximized(maximized===panel.id?null:panel.id);}}>{maximized===panel.id?<Minimize2 size={14}/>:<Maximize2 size={14}/>}</button>
   </div>)}</div>
   <div className="lab-layout-options">
    <LabFullscreenButton selector=".lab-workspace" label="Code Lab workspace" native={false} />
    <button type="button" onClick={()=>setLayout(old=>({...old,below:!old.below}))}>{layout.below?'Preview beside editor':'Preview below editor'}</button>
    <button type="button" aria-label="Decrease code font size" disabled={layout.fontSize<=12} onClick={()=>setLayout(old=>({...old,fontSize:old.fontSize-1}))}>A−</button><span>{layout.fontSize}px</span><button type="button" aria-label="Increase code font size" disabled={layout.fontSize>=22} onClick={()=>setLayout(old=>({...old,fontSize:old.fontSize+1}))}>A+</button>
    <button type="button" aria-label="Change code line spacing" onClick={()=>setLayout(old=>({...old,lineHeight:old.lineHeight>=2?1.5:Math.round((old.lineHeight+.1)*10)/10}))}>Lines {layout.lineHeight}</button>
    <button type="button" onClick={()=>{setLayout(normalizeLabLayout());setMaximized(null);}}><RotateCcw size={14}/>Reset layout</button>
   </div>
  </div>
  {maximized&&<p className="lab-layout-hint">{panels.find(p=>p.id===maximized)?.label} maximized · <button type="button" onClick={()=>setMaximized(null)}>Restore workspace</button> · Esc to restore</p>}
  <div className="lab-workspace-grid" ref={grid} style={{gridTemplateColumns:geometry.columns,gridTemplateRows:geometry.rows}}>
   {children}
   {geometry.dividers.map(d=><div key={`${d.before}-${d.after}-${d.axis}`} className={`lab-divider lab-divider-${d.axis}`} style={{gridColumn:d.column,gridRow:d.row}} role="separator" tabIndex={0} aria-label={`Resize ${d.before} and ${d.after}`} aria-orientation={d.axis==='x'?'vertical':'horizontal'} aria-valuenow={Math.round(layout[d.axis==='x'?'widths':'heights'][d.before]/(layout[d.axis==='x'?'widths':'heights'][d.before]+layout[d.axis==='x'?'widths':'heights'][d.after])*100)} aria-valuemin={0} aria-valuemax={100} onPointerDown={e=>drag(e,d)} onKeyDown={e=>keyboard(e,d)} onDoubleClick={()=>setMaximized(d.after)}/>)}
   {!geometry.visible.length&&<p className="lab-layout-empty">All panels are hidden. Use the buttons above to restore them.</p>}
  </div>
  <label className="lab-height-control">Workspace height <input type="range" min="360" max="1400" step="20" value={layout.height} onChange={event=>setLayout(old=>({...old,height:Number(event.target.value)}))}/><span>{layout.height}px</span><small>Drag dividers to resize · drag to an edge to maximize · double-click to maximize</small></label>
 </section>;
}
