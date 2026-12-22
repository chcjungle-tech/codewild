"use client";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { BubV2Dialog } from "./BubV2Guidance";

export function BubV2DeleteSessionButton({programme,busy,onClick,expanded=false}) {
  return <button type="button" className="btn bubv2-delete-trigger bubv2-delete-compact" aria-label={`Delete session: ${programme.name}`} title="Delete session" aria-haspopup="dialog" aria-expanded={expanded} disabled={busy} onClick={onClick}><Trash2 size={16} aria-hidden="true"/>Delete</button>;
}

export function BubV2DeleteSessionDialog({programme,busy,onAction,onClose}) {
  const [reason,setReason]=useState("");
  const pending=useRef(false),intent=useRef(null);
  function close(){if(!busy&&!pending.current)onClose();}
  return <BubV2Dialog portal title="Delete this Day 1 session?" kicker="VOW 2.0 / SESSION" close={close}>
      <p><strong>{programme.name}</strong> will be removed from session selection for CC, MC and Players. Players will no longer be able to continue this session.</p>
      <p>Saved work, account balances and transaction history will remain in the database for audit. You can prepare a new session using this name after deletion.</p>
      <form className="bubv2-delete-form" onSubmit={async event=>{event.preventDefault();if(pending.current||busy||reason.trim().length<10)return;
        const body={reason},signature=JSON.stringify(body);
        if(intent.current?.signature!==signature)intent.current={signature,id:globalThis.crypto.randomUUID()};
        pending.current=true;try{if(await onAction("session-delete",{...body,requestId:intent.current.id}))onClose();}finally{pending.current=false;}
      }}><fieldset disabled={busy}><legend className="bubv2-sr">Confirm session deletion</legend>
        <label>Deletion reason (at least 10 characters)<textarea aria-label="Session deletion reason" value={reason} onChange={event=>setReason(event.target.value)} minLength={10} maxLength={2000} required/></label>
        <div className="bubv2-actions"><button type="submit" className="btn bubv2-delete-trigger" disabled={busy||reason.trim().length<10}>Confirm deletion</button><button type="button" className="btn" onClick={close}>Keep session</button></div>
      </fieldset></form>
    </BubV2Dialog>;
}

export default function BubV2DeleteSession({programme,busy,onAction,onBeforeOpen=()=>true}) {
  const [open,setOpen]=useState(false);
  return <><BubV2DeleteSessionButton programme={programme} busy={busy} expanded={open} onClick={()=>{if(onBeforeOpen())setOpen(true);}}/>
    {open&&<BubV2DeleteSessionDialog programme={programme} busy={busy} onAction={onAction} onClose={()=>setOpen(false)}/>}
  </>;
}
