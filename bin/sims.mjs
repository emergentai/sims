#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const lib = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../lib');
const [cmd, ...rest] = process.argv.slice(2);
const opt = (name) => { const i = rest.indexOf('--' + name); return i >= 0 ? rest[i + 1] : undefined; };

const HELP = `sims: simulated users that test your product and report what they find.

  sims run [--config sims.config.mjs] [--sims pam,desi] [--model sonnet] [--minutes 30] [--turns 60] [--brief last/report.md]
  sims init [folder]              write a starter config and personas
  sims browse <Name> <step>...    the sims' browser (needs SIM_RUN)
  sims forum post|read|wait ...   the sims' forum (needs SIM_RUN)

Docs: https://github.com/emergentai/sims`;

if (cmd === 'run') {
  const file = path.resolve(opt('config') || 'sims.config.mjs');
  if (!fs.existsSync(file)) { console.error(`No config at ${file}. Run \`sims init\` to make one.`); process.exit(1); }
  const config = (await import(pathToFileURL(file))).default;
  config.root ||= path.dirname(file);
  const { runCycle } = await import('../lib/runner.mjs');
  await runCycle(config, { sims: opt('sims')?.split(','), model: opt('model'), minutes: opt('minutes'), turns: opt('turns'), brief: opt('brief') });
} else if (cmd === 'browse' || cmd === 'forum') {
  const child = spawn(process.execPath, [path.join(lib, cmd + '.mjs'), ...rest], { stdio: 'inherit' });
  child.on('exit', (c) => process.exit(c ?? 1));
} else if (cmd === 'init') {
  const dir = path.resolve(rest[0] || 'sims');
  const src = path.resolve(lib, '..', 'personas');
  fs.mkdirSync(path.join(dir, 'personas'), { recursive: true });
  for (const f of fs.readdirSync(src)) if (!fs.existsSync(path.join(dir, 'personas', f))) fs.copyFileSync(path.join(src, f), path.join(dir, 'personas', f));
  const cfg = path.join(dir, 'sims.config.mjs');
  if (!fs.existsSync(cfg)) fs.writeFileSync(cfg, `// sims config. See https://github.com/emergentai/sims
import { spawn } from 'node:child_process';
import fs from 'node:fs';

export default {
  product: 'My app',
  description: 'a web app for ...',
  scenario: 'Describe the situation the sims are in, the accounts they should use, and anything they need to know.',
  personas: 'personas',
  // Start a fresh copy of your product for each cycle and say where it is.
  async start({ run, log }) {
    const out = fs.openSync(log, 'a');
    const proc = spawn('npm', ['run', 'dev'], { stdio: ['ignore', out, out] });
    const url = 'http://localhost:3000';
    for (let i = 0; i < 100; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
    return { url, stop: () => proc.kill() };
  },
};
`);
  fs.appendFileSync(path.join(dir, '.gitignore'), 'runs/\n');
  console.log(`Wrote ${cfg} and ${path.join(dir, 'personas')}/. Edit them, then: npx sims run --config ${path.relative(process.cwd(), cfg)}`);
} else {
  console.log(HELP);
  if (cmd && cmd !== 'help' && cmd !== '--help') process.exit(1);
}
