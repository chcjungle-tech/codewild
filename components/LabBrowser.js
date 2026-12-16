"use client";
import {useRef,useState,useEffect} from 'react';
import {ArrowLeft,ArrowRight,RotateCw,ExternalLink,Monitor,Smartphone} from 'lucide-react';
export default function LabBrowser({src,srcDoc,title='Application preview',frameRef,children,srcDocSandbox='allow-scripts'}){
 const own=useRef(),frame=frameRef||own;
 const [address,setAddress]=useState(src||''),[entries,setEntries]=useState(src?[src]:[]),[index,setIndex]=useState(src?0:-1),[mobile,setMobile]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{if(src){setEntries([src]);setIndex(0);setAddress(src);}else{setEntries([]);setIndex(-1);setAddress('');}},[src]);
 const current=entries[index]||src;
 function navigate(event){event.preventDefault();try{const next=new URL(address,current||src);if(!src||!['http:','https:'].includes(next.protocol)||next.origin!==new URL(src).origin)throw Error('Use a path on this running application.');setEntries(old=>[...old.slice(0,index+1),next.href]);setIndex(index+1);setAddress(next.href);setNotice('');}catch(error){setNotice(error.message);}}
 return <div className="lab-browser" data-viewport={mobile?'mobile':'desktop'}>
  <div className="lab-browser-bar">
   <button type="button" aria-label="Back to previous preview address" disabled={index<=0} onClick={()=>{setIndex(index-1);setAddress(entries[index-1]);}}><ArrowLeft size={15}/></button>
   <button type="button" aria-label="Forward to next preview address" disabled={index>=entries.length-1} onClick={()=>{setIndex(index+1);setAddress(entries[index+1]);}}><ArrowRight size={15}/></button>
   <button type="button" aria-label="Reload browser preview" disabled={!src&&!srcDoc} onClick={()=>{if(current)frame.current.src=current;else if(srcDoc)frame.current.srcdoc=srcDoc;}}><RotateCw size={15}/></button>
   <form onSubmit={navigate}><input aria-label="Preview address" value={srcDoc&&!src?'preview://application':address} readOnly={!src} placeholder="Run the app to open its browser" onChange={e=>setAddress(e.target.value)}/></form>
   <button type="button" aria-label="Desktop preview" aria-pressed={!mobile} onClick={()=>setMobile(false)}><Monitor size={15}/></button>
   <button type="button" aria-label="390 pixel mobile preview" aria-pressed={mobile} onClick={()=>setMobile(true)}><Smartphone size={15}/></button>
   {current&&<a href={current} target="_blank" rel="noopener noreferrer" aria-label="Open application in a browser tab"><ExternalLink size={15}/></a>}
  </div>
  {notice&&<p role="status">{notice}</p>}
  <div className="lab-browser-page">{src||srcDoc?<iframe ref={frame} title={title} src={srcDoc?undefined:current} srcDoc={srcDoc} sandbox={srcDoc?srcDocSandbox:'allow-scripts allow-forms allow-same-origin'} allow="cross-origin-isolated"/>:children||<p>Run the app to view its page here.</p>}</div>
 </div>;
}
