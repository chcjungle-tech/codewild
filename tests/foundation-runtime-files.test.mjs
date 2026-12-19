import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { foundationRuntimeFiles, runtimeSourceWarnings } from '../lib/foundation-runtime-files.js';

async function runFiles(files) {
  const parent = resolve(tmpdir()), directory = await mkdtemp(join(parent, 'vow-runtime-test-'));
  try {
    for (const [path, content] of Object.entries({ 'package.json': '{"type":"module"}', ...files })) {
      const target = join(directory, path);
      await mkdir(resolve(target, '..'), { recursive: true });
      await writeFile(target, content);
    }
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', 'test/learning.test.js'], { cwd: directory, env, windowsHide: true });
    let output = '';
    child.stdout.on('data', chunk => output += chunk);
    child.stderr.on('data', chunk => output += chunk);
    const timer = setTimeout(() => child.kill(), 15000);
    const code = await new Promise((done, reject) => { child.once('exit', done); child.once('error', reject); });
    clearTimeout(timer);
    return { code, output };
  } finally {
    if (!resolve(directory).startsWith(parent + sep) || !directory.includes('vow-runtime-test-')) throw Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  }
}

test('a stalled HTTP route fails with actionable output and does not hang test teardown', { timeout: 20000 }, async () => {
  const files = { 'test/learning.test.js': `import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
let server,root;
before(async()=>{server=http.createServer((req,res)=>{if(req.url==='/hang')return;res.end('ready');}).listen(0,'127.0.0.1');await new Promise(done=>server.once('listening',done));root='http://127.0.0.1:'+server.address().port;});
after(async()=>{if(server)await new Promise(done=>server.close(done));});
test('stalled request',async()=>{await fetch(root+'/hang');});
test('following request still runs',async()=>{assert.equal(await (await fetch(root+'/ready')).text(),'ready');});
` };
  const original = JSON.stringify(files), started = Date.now();
  const result = await runFiles(foundationRuntimeFiles(files));
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /No HTTP response within 4 seconds/);
  assert.match(result.output, /return on its own line/);
  assert.match(result.output, /ok 2 - following request still runs/);
  assert.ok(Date.now() - started < 12000);
  assert.equal(JSON.stringify(files), original, 'runtime copies never change assessed tests');
});

test('runtime markup checks accept reordered attributes and reject an actually missing required field', async () => {
  const moduleUrl = pathToFileURL(resolve('lib/foundation-markup-checks.js')).href;
  const files = { 'public/missions/frontend/semantic-camp.html': '<main><h1>Camp desk</h1><label for="crew-name">Crew name</label><input required name="crewName" id="crew-name"><output aria-live="polite">Ready</output></main>',
    'test/learning.test.js': `import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test("semantic-camp: Build the camp screen",async()=>{throw Error('Old spelling check must be replaced');});
` };
  const options = { markupSource: `export {htmlChecks,cssChecks} from ${JSON.stringify(moduleUrl)};` };
  let result = await runFiles(foundationRuntimeFiles(files, options));
  assert.equal(result.code, 0, result.output);
  result = await runFiles(foundationRuntimeFiles({ ...files, 'public/missions/frontend/semantic-camp.html': files['public/missions/frontend/semantic-camp.html'].replace(' required', '') }, options));
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /required/);
});

test('runtime warns about a detached return without changing the learner source', () => {
  const source = "router.use((req,res,next)=>{if(!req.get('owner')){return\n res.status(400).json({error:'Owner required'});}next();});";
  const warnings = runtimeSourceWarnings({ 'server/guard.js': source });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /server\/guard.js.*JavaScript exits/);
  assert.equal(runtimeSourceWarnings({ 'server/guard.js': source.replace('return\n ', 'return ') }).length, 0);
});

test('runtime tests check a valid owner header as well as the missing-header rejection', async () => {
  const files = { 'test/learning.test.js': `import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
let server,root;
before(async()=>{server=http.createServer((req,res)=>{res.statusCode=req.headers.owner?200:400;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.headers.owner?{ok:true}:{error:'Owner required'}));}).listen(0,'127.0.0.1');await new Promise(done=>server.once('listening',done));root='http://127.0.0.1:'+server.address().port;});
after(async()=>{if(server)await new Promise(done=>server.close(done));});
test('express-middleware: reject missing header',async()=>{assert.equal((await fetch(root+'/api/mission/express-middleware/case')).status,400);});
` };
  const result = await runFiles(foundationRuntimeFiles(files));
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /A supplied x-owner-id must pass the middleware/);
});
