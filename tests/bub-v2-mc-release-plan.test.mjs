import test from 'node:test';
import assert from 'node:assert/strict';
import {dueV2McReleases} from '../lib/bub-v2-mc-release-plan.js';
test('MC release automation does nothing before opening or after closure',()=>{
 for(const state of ['APPROVED','DRAFT','CLOSED'])assert.deepEqual(dueV2McReleases({day:{state},forest:{groups:[{id:'a',canRelease:{FOREST:true}}]}}),[]);
});
test('only server-eligible group stages are planned, with their approved pack versions',()=>{
 const detail={day:{state:'OPEN'},forest:{packVersion:3,groups:[{id:'a',canRelease:{FOREST:true,DISCUSSION:false}},{id:'b',canRelease:{CONNECTION:true}}]},daily:{packVersion:4,groups:[{id:'a',canRelease:{EXAMPLE_1:false,QUIZ:false}},{id:'b',canRelease:{EXAMPLE_2:true}}]},quest:{groups:[{id:'a',canRelease:false},{id:'b',canRelease:true}]},completion:{groups:[{id:'a',canReleaseEod:false},{id:'b',canReleaseEod:true}]}};
 assert.deepEqual(dueV2McReleases(detail),[
  {action:'forest-release',body:{groupId:'a',stage:'FOREST',packVersion:3}},
  {action:'forest-release',body:{groupId:'b',stage:'CONNECTION',packVersion:3}},
  {action:'daily-release',body:{groupId:'b',stage:'EXAMPLE_2',packVersion:4}},
  {action:'quest-release',body:{groupId:'b'}},
  {action:'completion-eod-release',body:{groupId:'b'}}
 ]);
});
test('pending originals and unready stages produce no releases or fabricated player actions',()=>{
 assert.deepEqual(dueV2McReleases({day:{state:'OPEN'},forest:{groups:[{id:'aarav-group',missingOriginals:[{userId:'peer'}],canRelease:{DISCUSSION:false}}]},daily:{groups:[{id:'aarav-group',canRelease:{EXAMPLE_1:false,EXAMPLE_2:false,QUIZ:false}}]},completion:{groups:[{id:'aarav-group',canReleaseEod:false}]}}),[]);
});
