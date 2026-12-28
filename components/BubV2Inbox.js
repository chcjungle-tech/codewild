"use client";
import {useEffect,useRef,useState} from 'react';
import {Mail,MailOpen,X,ArrowRight,CheckCheck,Search,Inbox} from 'lucide-react';

export function V2UnreadDot({count,label='Unread updates'}){return count>0?<i className="v2-unread-dot" role="img" aria-label={label} title={label}/>:null;}
const threadKey=(row,user)=>JSON.stringify([user.role==='GAMER'?user._id:row.target?.userId||row.target?.groupId||'session',user.role==='GAMER'&&row.target?.step!==undefined?'checkpoint':row.target?.area,row.target?.step,row.target?.topic]);
export default function BubV2Inbox({inbox,user,sessionName,zone='Asia/Kolkata',ready=true,onRead,onNavigate}){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[selected,setSelected]=useState(''),[page,setPage]=useState(0),[working,setWorking]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState(null);
 const dialog=useRef(null),trigger=useRef(null),known=useRef(null),popup=useRef(null),messages=inbox?.messages||[],unread=inbox?.unread||0;
 const date=value=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));
 useEffect(()=>{const node=dialog.current;if(!node)return;if(open&&ready&&!node.open){node.showModal();node.querySelector('button[aria-label="Close inbox"]')?.focus();}else if((!open||!ready)&&node.open)node.close();},[open,ready]);
 useEffect(()=>()=>{dialog.current?.close();},[]);
 useEffect(()=>{if(!ready){known.current=null;setOpen(false);setToast(null);return;}if(!inbox||inbox.error)return;const ids=new Set(messages.map(row=>row.id));if(known.current){const added=messages.filter(row=>!known.current.has(row.id)&&!row.readAt&&row.actorId!==user._id);if(added.length)setToast({row:added[0],count:added.length});}known.current=ids;},[inbox,ready,user._id]);
 useEffect(()=>{if(!toast)return;const node=popup.current;if(node?.showPopover&&node.isConnected){try{node.showPopover();}catch{}}const timer=setTimeout(()=>setToast(null),8000);return()=>{clearTimeout(timer);if(node?.hidePopover&&node.isConnected){try{node.hidePopover();}catch{}}};},[toast]);
 function close(){setOpen(false);setTimeout(()=>trigger.current?.focus(),0);}
 async function mark(ids,all=false){setWorking(true);setError('');try{await onRead(all?{all:true}:{ids});return true;}catch(failure){setError(failure.message||'Unable to update the inbox. Please retry.');return false;}finally{setWorking(false);}}
 async function choose(row){setSelected(row.id);if(!row.readAt)await mark([row.id]);}
 const groups=new Map();for(const row of messages){const key=threadKey(row,user);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
 const matches=row=>(!search||`${row.title} ${row.body} ${row.sender}`.toLowerCase().includes(search.toLowerCase()));
 const relevant=row=>(filter!=='unread'||!row.readAt)&&(filter!=='action'||row.needsAction)&&matches(row);
 const threads=[...groups.values()].filter(rows=>rows.some(relevant));
 const pages=Math.max(1,Math.ceil(threads.length/15)),current=Math.min(page,pages-1),message=messages.find(row=>row.id===selected),related=message?groups.get(threadKey(message,user))||[]:[];
 if(!ready)return null;
 return <div className="v2-inbox-root">
  <button ref={trigger} type="button" className="v2-inbox-trigger" aria-label={`Open inbox${unread?`, ${unread} unread`:''}`} title="Inbox" onClick={()=>{setOpen(true);setToast(null);}}><Mail size={20} aria-hidden="true"/>{unread>0&&<span className="v2-inbox-count">{unread>99?'99+':unread}</span>}</button>
  <dialog ref={dialog} className="v2-inbox-dialog" aria-labelledby="v2-inbox-title" onCancel={event=>{event.preventDefault();close();}}>
   <header className="v2-inbox-heading"><div><Mail size={25} aria-hidden="true"/><div><h2 id="v2-inbox-title">Your VOW inbox</h2><p>{sessionName} · {unread} unread</p></div></div><button type="button" aria-label="Close inbox" onClick={close}><X size={21}/></button></header>
   <div className="v2-inbox-tools"><nav aria-label="Inbox filters">{[['all','All'],['unread','Unread'],['action','Needs action']].map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>{setFilter(id);setPage(0);}}>{label}</button>)}</nav><button type="button" disabled={working||!unread} onClick={()=>mark([],true)}><CheckCheck size={17}/>Mark all read</button></div>
   {(error||inbox?.error)&&<p className="v2-inbox-error" role="alert">{error||inbox.error}</p>}
   <div className="v2-inbox-content"><section className="v2-inbox-list" aria-label="Inbox conversations"><label className="v2-inbox-search"><Search size={17} aria-hidden="true"/><span className="bubv2-sr">Search inbox</span><input aria-label="Search inbox" value={search} onChange={event=>{setSearch(event.target.value);setPage(0);}} placeholder="Search messages"/></label>
    {!threads.length&&<p className="v2-inbox-empty"><Inbox size={30} aria-hidden="true"/>{search?'No matching messages.':filter==='action'?'No outstanding actions.':'No messages in this view.'}</p>}
    {threads.slice(current*15,current*15+15).map(rows=>{const row=rows.find(relevant)||rows[0],count=rows.filter(item=>!item.readAt).length;return <button type="button" key={threadKey(row,user)} className={`v2-inbox-message ${count?'is-unread':''}`} disabled={working} aria-current={message&&threadKey(message,user)===threadKey(row,user)?'true':undefined} onClick={()=>choose(row)}><span className="v2-inbox-message-title"><strong>{row.title}</strong><V2UnreadDot count={count}/></span><span>{row.body}</span><small>{row.sender} · {date(row.at)}{rows.length>1?` · ${rows.length} updates`:''}</small>{rows.some(item=>item.needsAction)&&<em>Needs action</em>}</button>;})}
    {pages>1&&<div className="v2-inbox-paging"><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>Previous</button><span>{current+1} / {pages}</span><button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</button></div>}
   </section><section className="v2-inbox-reader" aria-label="Selected inbox message">
    {!message?<div className="v2-inbox-empty"><MailOpen size={40} aria-hidden="true"/><h3>Choose a message</h3><p>Open an update to read it and see the related activity.</p></div>:<>
     <span className="v2-inbox-status">{message.status}</span><h3 tabIndex={-1}>{message.title}</h3><p className="v2-inbox-meta">{message.sender} · <time dateTime={message.at}>{date(message.at)}</time></p><p className="v2-inbox-body">{message.body}</p>
     <button type="button" className="v2-inbox-open-task" disabled={working} onClick={()=>{if(onNavigate?.(message.target,message)!==false)close();}}>Open related activity<ArrowRight size={17}/></button>
     {message.needsAction&&<p className="v2-inbox-action-note">This item still needs attention. Marking it read does not approve or complete the activity.</p>}
     {related.length>1&&<section className="v2-inbox-history"><div><h4>Related updates</h4><button type="button" disabled={working||related.every(row=>row.readAt)} onClick={()=>mark(related.filter(row=>!row.readAt).slice(0,200).map(row=>row.id))}>Mark these read</button></div>{related.map(row=><button type="button" key={row.id} aria-current={row.id===message.id?'true':undefined} disabled={working} onClick={()=>choose(row)}><span>{row.title}<V2UnreadDot count={!row.readAt?1:0}/></span><small>{date(row.at)}</small></button>)}</section>}
    </>}
   </section></div><footer className="v2-inbox-footer">Red dots show unread updates. Pending actions stay pending until the required work or review is completed.</footer>
  </dialog>
  {toast&&<div ref={popup} popover="manual" className="v2-inbox-toast" role="status"><Mail size={22} aria-hidden="true"/><div><strong>{toast.count>1?`${toast.count} new updates`:toast.row.title}</strong><p>{toast.row.sender} · {toast.row.title}</p><button type="button" onClick={()=>{setOpen(true);choose(toast.row);setToast(null);}}>Read message</button></div><button type="button" aria-label="Dismiss inbox update" onClick={()=>setToast(null)}><X size={16}/></button></div>}
 </div>;
}
