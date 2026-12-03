import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const run = fs.mkdtempSync(path.join(os.tmpdir(), 'sims-'));
process.env.SIM_RUN = run;
const { post, posts } = await import('../lib/forum.mjs');

test('posts are numbered, tagged and parsed back', () => {
  assert.equal(post('Pam', 'hello', 'Hi @Desi'), 1);
  assert.equal(post('Desi', 'FINDING', '[minor] Button text is unclear.\nSecond line.'), 2);
  const all = posts();
  assert.deepEqual(all.map((p) => [p.n, p.who, p.tag]), [[1, 'Pam', 'HELLO'], [2, 'Desi', 'FINDING']]);
  assert.match(all[1].text, /Second line/);
});

test('parallel posters never share a number', () => {
  const script = `process.env.SIM_RUN=${JSON.stringify(run)};const {post}=await import(${JSON.stringify(path.resolve('lib/forum.mjs'))});for(let i=0;i<10;i++)post('X','FINDING','n'+i);`;
  const procs = Array.from({ length: 4 }, () => spawnSync(process.execPath, ['--input-type=module', '-e', script]));
  procs.forEach((p) => assert.equal(p.status, 0, String(p.stderr)));
  const ns = posts().map((p) => p.n);
  assert.equal(new Set(ns).size, ns.length);
  assert.equal(ns.length, 42);
});

test('wait returns when mentioned', () => {
  post('Felix', 'KICKOFF', '@everyone start');
  const r = spawnSync(process.execPath, ['lib/forum.mjs', 'wait', '--mention', 'Pam', '--since', '0', '--timeout', '2'], { env: { ...process.env, SIM_RUN: run }, encoding: 'utf8' });
  assert.match(r.stdout, /@Desi|@everyone/);
});
