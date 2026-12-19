import test from "node:test";
import assert from "node:assert/strict";
import { chatGptShareLink, chatGptShareStatus, chatGptConversationStatus, copiedConversationLink } from "../lib/conversation-link.js";
import { sharedChatAddress, readSharedChat } from "../lib/shared-chat-reader.js";
import { v2Evidence } from "../lib/bub-v2-discovery-rules.js";
import { threadUrl } from "../lib/day-one-rules.js";
import { researchThread, researchLinkStatus } from "../lib/research-thread.js";

const id="12345678-1234-1234-1234-123456789abc",url=`https://chatgpt.com/share/${id}`;
test("private chat links can be submitted while public reading remains unavailable",async()=>{
  const privateUrl="https://chatgpt.com/c/6b21e8c1-0d80-83ec-b1f4-12530a931e94";
  for(const value of [privateUrl,`[${privateUrl}](${privateUrl})`,`${privateUrl}?locale=en-US&utm_source=copy#conversation`]){
    const result=chatGptConversationStatus(value);
    assert.equal(result.valid,true);assert.equal(result.access,"PRIVATE");assert.equal(result.url,privateUrl);
    assert.equal(v2Evidence({conversationUrl:value,findings:"My own findings."},true).conversationUrl,privateUrl);
    assert.equal(researchLinkStatus(value).valid,true);
    assert.equal(chatGptShareStatus(value).valid,false);
    assert.throws(()=>sharedChatAddress(value));
    const read=await readSharedChat(value,{fetchImpl:()=>assert.fail("Private conversations must not be fetched")});
    assert.equal(read.ok,false);
  }
});
for(const [name,value] of Object.entries({plain:url,whitespace:` \n${url}\t`,invisibleEdges:`\u200b${url}\u200b`,markdown:`[My conversation](${url})`,autolink:`<${url}>`,locale:`${url}?locale=en-US`,attribution:`${url}?utm_source=copy&utm_medium=link&source=copy`,fragment:`${url}#conversation`,legacy:`https://chat.openai.com/share/${id}/?locale=en-US`})){
  test(`shared conversation remains usable across Day 1, later flights and reader: ${name}`,()=>{
    const parsed=chatGptShareLink(value);
    assert.equal(parsed.id,id);
    assert.equal(chatGptShareStatus(value).valid,true);
    assert.equal(v2Evidence({conversationUrl:value,findings:"Independent findings."},true).conversationUrl,parsed.url);
    assert.equal(sharedChatAddress(value).canonicalUrl,url);
    assert.equal(sharedChatAddress(threadUrl(value)).canonicalUrl,url);
    assert.equal(sharedChatAddress(researchThread(value)).canonicalUrl,url);
    assert.equal(researchLinkStatus(value).valid,true);
  });
}

test("normalization never extracts a URL from prose or combines multiple conversations",()=>{
  for(const bad of [`Read ${url}`,`${url} ${url}`,`[One](${url}) [Two](${url})`,`<${url}> <${url}>`,`${url.slice(0,30)}\u200b${url.slice(30)}`,`${url}\nhttps://evil.example/path`]){
    assert.equal(chatGptShareStatus(bad).valid,false,bad);
    assert.throws(()=>sharedChatAddress(bad));
    assert.throws(()=>threadUrl(bad));
    assert.equal(researchLinkStatus(bad).valid,false);
  }
});
test("shared-link fixes retain provider, private-chat, credential and redirect protections",()=>{
  for(const bad of [url.replace("https:","http:"),url.replace("chatgpt.com","chatgpt.com.evil.example"),url.replace("https://","https://user:secret@"),url.replace("chatgpt.com","chatgpt.com:8443"),url+"?secret=x",url+"?redirect=https://evil.example",url+"/extra",url.replace(id,"%2fprivate"),"javascript:alert(1)","https://127.0.0.1/share/"+id]){
    assert.equal(chatGptShareStatus(bad).valid,false,bad);
    assert.throws(()=>v2Evidence({conversationUrl:bad,findings:"My findings."},true));
    assert.throws(()=>sharedChatAddress(bad));
  }
});
test("generic provider threads and original-evidence checks retain existing rules",()=>{
  assert.equal(threadUrl("https://other.example/conversation/one"),"https://other.example/conversation/one");
  assert.equal(copiedConversationLink(`[Chat](${url})`),url);
  assert.equal(researchLinkStatus(`[Chat](${url}?locale=en-US)`,[url]).valid,false);
  assert.deepEqual(v2Evidence({conversationUrl:"unfinished draft",findings:""}),{conversationUrl:"unfinished draft",findings:""});
});
