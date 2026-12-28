import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const result=await build({entryPoints:['components/BubV2QuizBrowserSetup.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const html=daily=>renderToStaticMarkup(React.createElement(loaded.exports.default,{daily}));
test('early browser setup explains its limited purpose without exposing quiz tasks or starting answers',()=>{
 const waiting=html({canRequestSession:true});assert.match(waiting,/does not start or unlock Daily Five/);assert.match(waiting,/Request main-game answer access/);assert.doesNotMatch(waiting,/Start Daily Five answers|role="timer"/);
 const requested=html({canRequestSession:true,browserSession:{state:'REQUESTED',code:'CODE-1'}});assert.match(requested,/CODE-1/);assert.doesNotMatch(requested,/Request main-game answer access/);
 const approved=html({canRequestSession:true,mainGame:true});assert.match(approved,/still needs its quiz release/);assert.doesNotMatch(approved,/Request main-game answer access/);
 assert.equal(html({quiz:{releasedAt:'saved'}}),'');
});
