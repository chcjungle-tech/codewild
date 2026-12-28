import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {v2DemoFlow} from '../lib/bub-v2-demo-rules.js';
const bundle=await build({entryPoints:['components/BubV2DemoWorkspace.js','components/BubV2SharedDemo.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,outdir:'out',alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const components=bundle.outputFiles.map(file=>{const module={exports:{}};new Function('require','module','exports',file.text)(createRequire(import.meta.url),module,module.exports);return module.exports.default;});
const [Workspace,Shared]=components,render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,props));
const daily={canDemonstrate:true,serverTime:'2026-12-17T06:40:00Z',packVersion:1,briefing:{examples:[{id:'example-1',title:'A teaching problem',prompt:'How would you research this?'}],questions:[{acceptedAnswers:['PRIVATE ANSWER KEY']}]},groups:[{id:'g',releases:[{stage:'EXAMPLE_1',at:'2026-12-17T06:35:00Z'}]}],demonstrations:[]};
test('MC workspace has separate editing and delivery controls without a private answer key',()=>{
 const html=render(Workspace,{daily,allTeams:true,onAction:async()=>false});
 for(const label of ['Publish to my teams','Save draft','Demo Individual findings','Demo Full conversation link','Present published demonstration'])assert.ok(html.includes(label),label);
 assert.equal((html.match(/<textarea/g)||[]).length,1);assert.equal((html.match(/<input/g)||[]).length,1);
 assert.doesNotMatch(html,/PRIVATE ANSWER KEY|Research prompt|Research notes|My understanding|Start demonstration|Finish demonstration|<select|<details/);
 assert.match(html,/Discovery demonstration/);assert.match(html,/Full conversation link/);assert.match(html,/aria-required="true"/);assert.match(html,/Required to publish/);
});
test('Shared MC workspace names all assigned teams and does not require a team-by-team selector',()=>{
 const html=render(Workspace,{daily:{...daily,groups:[...daily.groups,{id:'g2',name:'Team Two',releases:[]}],teaching:[]},allTeams:true,onAction:async()=>false});
 assert.match(html,/All my teams · 2/);assert.match(html,/Team Two/);assert.match(html,/Publish to my teams/);assert.match(html,/Waiting for release/);assert.doesNotMatch(html,/<select|Group in view/);
});
test('An unchanged publication is labelled Published and does not disable example navigation',()=>{
 const draft={prompt:'',notes:'',understanding:'Saved findings',chatLink:'https://chatgpt.com/share/saved-demo'};
 const data={...daily,teaching:[{exampleId:'example-1',revision:2,draft,shared:{...draft,at:'2026-12-17T06:40:00Z'},savedAt:'2026-12-17T06:39:00Z',audience:[{id:'g',name:'Team One',shared:true,ready:true}]}]};
 const html=render(Workspace,{daily:data,allTeams:true,onAction:async()=>false});assert.match(html,/already published to all your teams/);assert.match(html,/Draft saved/);
 const pending=render(Workspace,{daily:data,allTeams:true,busy:true,onAction:async()=>false});
 const navigation=pending.match(/<nav[^>]*aria-label="Demonstration example"[^>]*>(.*?)<\/nav>/)?.[1]||'';
 const tabs=navigation.match(/<button[^>]*>/g)||[];assert.ok(tabs.length);assert.ok(tabs.every(tab=>!tab.includes(' disabled')));
});
test('Player shared demonstration never renders private drafts or unsafe links',()=>{
 const html=render(Shared,{demo:{startedAt:'now',draft:{notes:'PRIVATE DRAFT'},shared:{prompt:'Shared prompt',notes:'Shared findings',understanding:'Shared explanation',chatLink:'https://chatgpt.com/c/demo-link'}}});
 assert.match(html,/Individual findings/);assert.match(html,/Shared explanation/);assert.match(html,/may only open for MC/);assert.doesNotMatch(html,/PRIVATE DRAFT|Shared prompt|Shared findings|textarea|<input/);
 assert.doesNotMatch(render(Shared,{demo:{shared:{chatLink:'javascript:alert(1)'}}}),/href=/);
});
test('Published examples show the MC name and publication time without attendance claims',()=>{
 const html=render(Shared,{demo:{shared:{understanding:'Saved explanation',mcName:'Commander Maya',at:'2026-12-17T06:40:00Z'}}});assert.match(html,/Published demonstration/);assert.match(html,/Commander Maya/);assert.match(html,/dateTime="2026-12-17T06:40:00Z"/i);assert.doesNotMatch(html,/Demonstration finished|Demonstration in progress/);
});
test('Shared Forest demonstration shows only the independent explanation, preserving old fields without displaying them',()=>{
 const html=render(Shared,{flow:v2DemoFlow(1),demo:{finishedAt:'now',shared:{prompt:'Old prompt',notes:'Research sources',understanding:'My own example',chatLink:'https://chatgpt.com/share/old-forest-link'}}});
 assert.match(html,/Forest demonstration/);assert.match(html,/Your independent explanation/);assert.match(html,/My own example/);assert.doesNotMatch(html,/href=|Research sources|Old prompt|Full conversation link/);
});
