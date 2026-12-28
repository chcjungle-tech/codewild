"use client";
import {BookOpen,ExternalLink,Radio} from 'lucide-react';
import {chatGptConversationStatus} from '@/lib/conversation-link.js';
import {v2DemoFlow} from '@/lib/bub-v2-demo-rules.js';

export default function BubV2SharedDemo({demo,flow=v2DemoFlow(0),timeZone='Asia/Kolkata'}){
 const shared=demo?.shared,link=chatGptConversationStatus(shared?.chatLink);
 const publishedAt=shared?.at&&Number.isFinite(+new Date(shared.at))?new Intl.DateTimeFormat('en-GB',{timeZone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}).format(new Date(shared.at)):null;
 return <section className="v2-shared-demo" aria-label="MC shared demonstration">{flow&&<p className="v2-demo-flow-label">{flow.label}</p>}<header><Radio size={19} aria-hidden="true"/><h3>{shared?'Published demonstration':'Waiting for MC publication'}</h3></header>
 {!shared?<p>MC has not published this demonstration yet. Follow the projector demonstration or check again shortly.</p>:<>
  <div className="v2-demo-author"><strong>Published by {shared.mcName||'Mission Commander'}</strong><span>Mission Commander</span>{publishedAt&&<span>Published <time dateTime={shared.at}>{publishedAt}</time></span>}</div>
  {flow.chatRequired&&link.valid&&<section><h4>Full conversation link</h4><a href={link.url} target="_blank" rel="noopener noreferrer">Open full conversation <ExternalLink size={15} aria-hidden="true"/></a>{link.access==='PRIVATE'&&<p className="bubv2-muted">This is a private /c/ link. It may only open for MC; ask for a shared link if you need access.</p>}</section>}
  <section><h4>{flow.findingsLabel}</h4><p>{shared.understanding||'Not shared yet.'}</p></section>
  <p className="bubv2-muted">Published work is read-only. It does not submit your work or award rewards.</p>
 </>}
 </section>;
}
