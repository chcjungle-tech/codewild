"use client";
import {BookOpen,Coffee,Flame,Leaf,ListChecks,MessageCircle,ShieldCheck,Tent,Trees} from "lucide-react";

const chapters={
 break:{name:"Rest clearing",title:"Let the forest slow you down.",copy:"Your protected pause. No tasks, no energy cost.",Icon:Coffee},
 forest:{name:"Knowledge grove",title:"Small questions. Deeper roots.",copy:"Research what, why and where. Discover your own examples.",Icon:Trees},
 discussion:{name:"Campfire",title:"Bring your own thinking to the circle.",copy:"Share, listen and connect after the group's independent work.",Icon:Flame},
 practice:{name:"Guide’s clearing",title:"Watch the thinking take shape.",copy:"Two MC-led demonstrations. Guided practice, without a score.",Icon:BookOpen},
 daily:{name:"Challenge clearing",title:"Five questions. Your next discovery.",copy:"One shared answer window. Your own saved work.",Icon:ListChecks},
 eod:{name:"Base camp",title:"Every trail leaves you with something.",copy:"Save what you learned, what remains unclear and what comes next.",Icon:Tent},
 help:{name:"Ranger’s station",title:"A little help along the trail.",copy:"Ask for ordinary help, or choose a Question Quest competition entry.",Icon:MessageCircle},
};
export default function ForestChapter({kind,status,children}){
 const row=chapters[kind],Icon=row.Icon;
 return <header className={`vfc-chapter vfc-${kind}`} data-forest-scene={kind}><div className="vfc-chapter-copy"><p><Leaf size={13}/>DAY 1 · {row.name.toUpperCase()}</p><h2>{row.title}</h2><span>{row.copy}</span>{status&&<strong className="vfc-chapter-status"><ShieldCheck size={13}/>{status}</strong>}{children}</div><span className="vfc-location-icon" aria-hidden="true"><Icon size={39}/></span></header>;
}

export function ForestOriginalStatus({responses=[],userId}){
 return <ul className="vfc-original-checks" aria-label="Your independent research receipts">{[["NETWORK","Network"],["CACHE","Cache"],["CONNECTION","Connection"]].map(([id,label])=>{const saved=responses.some(row=>row.userId===userId&&row.activity===id&&row.originalId);return <li key={id} data-saved={saved}><ShieldCheck size={17}/><span>{label}<small>{saved?"Original saved":"Original needed"}</small></span></li>;})}</ul>;
}

export function ForestChallengeProgress({mainGame,attempt}){
 const stages=[["Browser approved",Boolean(mainGame)],["Draft saved",Boolean(attempt?.savedAt||attempt?.submittedAt)],["Submitted",Boolean(attempt?.submittedAt)]];
 return <ol className="vfc-challenge-progress" aria-label="Daily Five saved progress">{stages.map(([label,done],index)=><li key={label} data-saved={done}><span>{done?<ShieldCheck size={15}/>:String(index+1).padStart(2,"0")}</span>{label}</li>)}</ol>;
}
