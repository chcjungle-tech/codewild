"use client";
import {ArrowLeft,Coins,Flag,ShieldCheck,Trees,Users,Zap} from 'lucide-react';

const initials=name=>(name||'Explorer').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
export default function BubV2TeamCamp({team,userId,onClose}){
 if(!team)return <div className="vtc-empty"><Trees size={36} aria-hidden="true"/><h3>Your team is being prepared</h3><p>Ask your MC to check your team assignment, then refresh the map.</p><button type="button" className="vpp-secondary" onClick={onClose}>Back to map</button></div>;
 return <section className="vtc" aria-label="Team Camp">
  <header className="vtc-summary"><span className="vtc-crest" aria-hidden="true"><Trees size={34}/></span><div className="vtc-team-name"><small>YOUR EXPEDITION TEAM</small><h3>{team.name}</h3><p><ShieldCheck size={15} aria-hidden="true"/>MC: {team.commanderName}</p></div><div className="vtc-credits"><Coins size={26} aria-hidden="true"/><span><small>GROUP CREDITS</small><strong>{team.credits?.balance??'—'}</strong></span></div></header>
  {team.credits?.correctionDebt>0&&<p className="vtc-debt">Credit correction pending: {team.credits.correctionDebt}. Group spending is paused until repaid.</p>}
  <div className="vtc-roster-heading"><span><Users size={16} aria-hidden="true"/>{team.members.length} explorers</span><small>Saved Day 1 progress</small></div>
  <ul className="vtc-roster" aria-label="Your team members">{team.members.map(member=><li key={member.id} className={member.id===userId?'is-you':''}>
   <span className="vtc-avatar" aria-hidden="true">{initials(member.name)}</span><div className="vtc-member"><div><strong>{member.name}</strong>{member.id===userId&&<span className="vtc-you">You</span>}</div><span className="vtc-checkpoint"><Flag size={12} aria-hidden="true"/>{member.checkpoint}</span></div>
   <div className="vtc-energy" aria-label={`${member.name} energy: ${member.energy===null?'unavailable':`${member.energy} out of 5`}`}><Zap size={19} aria-hidden="true"/><div><strong>{member.energy===null?'Unavailable':`${member.energy} / 5`}</strong><span className="vtc-energy-segments" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i} className={member.energy!==null&&i<member.energy?'is-filled':''}/>)}</span></div></div>
  </li>)}</ul>
  <footer className="vtc-footer"><p><ShieldCheck size={14} aria-hidden="true"/>Energy is individual. Credits belong to your team.</p><button type="button" className="vpp-secondary" onClick={onClose}><ArrowLeft size={16} aria-hidden="true"/>Back to map</button></footer>
 </section>;
}
