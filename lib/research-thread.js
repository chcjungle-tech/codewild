import { threadUrl } from "./day-one-rules.js";
import { copiedConversationLink } from "./conversation-link.js";

export function researchThread(value, originals = []) {
  const raw = copiedConversationLink(value);
  const url = threadUrl(raw);
  const same = source => {
    try { const a=new URL(source), b=new URL(url); return a.origin===b.origin && a.pathname.replace(/\/$/,"")===b.pathname.replace(/\/$/,""); } catch { return false; }
  };
  if (originals.filter(Boolean).some(same)) throw Error("This is your original research link. Paste the new conversation for this flight.");
  return url;
}
export function researchLinkStatus(value, originals = []) {
  if (!String(value || "").trim()) return { valid:false, message:"Paste the shared link to your new AI conversation." };
  try { return {valid:true,url:researchThread(value,originals),message:"Conversation link ready. Public access will be checked during review."}; }
  catch(e) { return {valid:false,message:`AI link needs attention: ${e.message} Use Share → Copy link in your AI chat, then paste the full conversation link here.`}; }
}
