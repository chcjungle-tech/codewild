import test from 'node:test';
import assert from 'node:assert/strict';
import {teamCampCheckpoint} from '../lib/bub-v2-team-camp.js';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const built=await build({entryPoints:['components/BubV2TeamCamp.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const html=team=>renderToStaticMarkup(React.createElement(loaded.exports.default,{team,userId:'a'}));
test('team checkpoint uses saved evidence rather than scheduled releases or online guesses',()=>{
 assert.equal(teamCampCheckpoint({}),'Not checked in');
 assert.equal(teamCampCheckpoint({learner:{clockAt:'saved'}}),'Handbook');
 assert.equal(teamCampCheckpoint({learner:{sodAckAt:'saved'}}),'Choose a genre');
 assert.equal(teamCampCheckpoint({discovery:{startedAt:'saved'}}),'Discovery');
 assert.equal(teamCampCheckpoint({discovery:{submittedAt:'saved'}}),'Discovery submitted');
 assert.equal(teamCampCheckpoint({originals:3}),'Discussion ready');
 assert.equal(teamCampCheckpoint({daily:{submittedAt:'saved'}}),'Daily Five submitted');
 assert.equal(teamCampCheckpoint({eod:{submittedAt:'saved'}}),'Day 1 finished');
});
test('Team Camp labels real energy, current player and missing data without inventing balances',()=>{
 const markup=html({name:'Viper Syndicate',commanderName:'Commander V',credits:{balance:500},members:[{id:'a',name:'Aarav Patel',energy:5,checkpoint:'Discovery'},{id:'b',name:'Priya Sharma',energy:0,checkpoint:'Handbook'},{id:'c',name:'Rohan Gupta',energy:null,checkpoint:'Not checked in'}]});
 assert.match(markup,/Aarav Patel energy: 5 out of 5/);assert.match(markup,/Priya Sharma energy: 0 out of 5/);assert.match(markup,/Rohan Gupta energy: unavailable/);
 assert.equal((markup.match(/class="vtc-you"/g)||[]).length,1);assert.match(markup,/Back to map/);assert.match(markup,/500/);assert.doesNotMatch(markup,/Online|SECRET/);
 assert.match(html(null),/team is being prepared/);
});
