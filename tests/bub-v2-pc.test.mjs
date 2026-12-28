import test from "node:test";
import assert from "node:assert/strict";
import {v2PcScreen} from "../lib/bub-v2-pc.js";

test("V2 accepts Windows, Mac, Linux and touch-enabled PCs with usable game space",()=>{
  for(const device of [{userAgent:"Windows NT 10.0",platform:"Win32"},{userAgent:"Macintosh",platform:"MacIntel"},{userAgent:"X11; Linux x86_64",platform:"Linux x86_64"},{userAgent:"Windows NT 10.0",platform:"Win32",touchPoints:10}])assert.equal(v2PcScreen({...device,width:1280,height:720}),"ready");
  assert.equal(v2PcScreen({width:1024,height:600}),"ready");
});
test("phones and tablets stay blocked in portrait, landscape and a wide desktop-style viewport",()=>{
  for(const device of [{userAgent:"iPhone"},{userAgent:"Android; Pixel"},{userAgent:"iPad"},{userAgent:"Macintosh",platform:"MacIntel",touchPoints:5},{userAgent:"Chrome",mobile:true},{userAgent:"Silk; Kindle"}])for(const [width,height]of [[390,844],[844,390],[1440,900]])assert.equal(v2PcScreen({...device,width,height}),"mobile");
});
test("a small PC window requests more room without misidentifying the PC as a phone",()=>{
  for(const [width,height]of [[800,900],[1440,500],[1023,600],[1024,599]])assert.equal(v2PcScreen({userAgent:"Windows NT 10.0",width,height}),"small-window");
});
