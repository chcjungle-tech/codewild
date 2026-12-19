// Browser/server-safe parsing only. Never fetch a pasted URL during validation.
export function copiedConversationLink(value) {
  let raw = String(value || "").replace(/^[\s\u200b\u200e\u200f]+|[\s\u200b\u200e\u200f]+$/g, "");
  const markdown = raw.match(/^\[[^\]\r\n]*\]\((https:\/\/[^\s)]+)\)$/i);
  if (markdown) raw = markdown[1];
  if (/^<https:\/\/[^\s<>]+>$/i.test(raw)) raw = raw.slice(1, -1);
  return raw;
}

const harmlessParameter = key => key === "locale" || key === "source" || /^utm_(source|medium|campaign|term|content|id)$/.test(key);
const invalid = message => { throw Object.assign(new Error(message), { code: "INVALID_LINK" }); };
export function chatGptConversationLink(value, {publicOnly=false}={}) {
  const raw = copiedConversationLink(value);
  if (!raw || /[\s\u0000-\u001f\u007f\u200b\u200e\u200f]/.test(raw) || raw.length > 2048)
    invalid("Paste one complete HTTPS ChatGPT conversation link, without extra text.");
  let url;
  try { url = new URL(raw); } catch { invalid("Paste a complete HTTPS ChatGPT conversation link."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !["chatgpt.com", "chat.openai.com"].includes(url.hostname))
    throw Object.assign(new Error("Use an HTTPS ChatGPT conversation link, not another website or a URL containing sign-in details."), { code: "UNSUPPORTED_LINK" });
  const match = /^\/(share|c)\/([A-Za-z0-9-]{1,200})\/?$/.exec(url.pathname);
  if (!match || publicOnly&&match[1]!=="share") invalid(publicOnly?"This is not a ChatGPT shared-conversation link. In ChatGPT, use Share → Copy link; the address must contain /share/, not /c/.":"Use a ChatGPT conversation link containing /c/ or /share/, not the homepage or another page.");
  if ([...url.searchParams.keys()].some(key => !harmlessParameter(key)))
    invalid("This shared-conversation link has unsupported parameters. Use Share → Copy link in ChatGPT and paste that link directly.");
  // Language, copy attribution and fragments do not identify the conversation.
  return { id: match[2], url: `${url.origin}/${match[1]}/${match[2]}`, access:match[1]==="c"?"PRIVATE":"SHARED" };
}

export function chatGptShareLink(value) {return chatGptConversationLink(value,{publicOnly:true});}

export function chatGptConversationStatus(value) {
  try { return {valid:true,...chatGptConversationLink(value)}; }
  catch(error) {return {valid:false,message:error.message};}
}

export function chatGptShareStatus(value) {
  try { return { valid: true, ...chatGptShareLink(value) }; }
  catch (error) { return { valid: false, message: error.message }; }
}
