// One sims cycle. Felix, the facilitator, is this code: he starts the product, opens the
// forum, launches each sim as its own Claude Code agent, closes the cycle and has the
// findings written up into report.md.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const lib = path.dirname(fileURLToPath(import.meta.url));
const BROWSE = path.join(lib, 'browse.mjs');
const FORUM = path.join(lib, 'forum.mjs');

// "# Pam the PM" -> "Pam"
const personaName = (md, file) => (md.match(/^#\s+(\S+)/m)?.[1] || path.basename(file, '.md')).replace(/[^A-Za-z0-9-]/g, '');

export async function runCycle(config, opts = {}) {
  const root = config.root || process.cwd();
  const personasDir = path.resolve(root, config.personas || 'personas');
  const pick = opts.sims || config.sims;
  const files = fs.readdirSync(personasDir).filter((f) => f.endsWith('.md'))
    .filter((f) => !pick || pick.includes(path.basename(f, '.md')));
  if (!files.length) throw new Error(`No personas found in ${personasDir}`);
  const sims = files.map((f) => {
    const md = fs.readFileSync(path.join(personasDir, f), 'utf8');
    return { id: path.basename(f, '.md'), name: personaName(md, f), md };
  });
  const model = opts.model || config.model || 'sonnet';
  const turns = String(opts.turns || config.turns || 60);
  const minutes = +(opts.minutes || config.minutes || 30);
  const brief = opts.brief ? fs.readFileSync(opts.brief, 'utf8') : '';
  const claudeBin = opts.claude || process.env.SIMS_CLAUDE || 'claude';

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const run = path.resolve(root, config.runs || 'runs', stamp);
  for (const d of ['shots', 'notes', 'journal', 'work', 'browsers']) fs.mkdirSync(path.join(run, d), { recursive: true });
  process.env.SIM_RUN = run;
  const { post, posts } = await import('./forum.mjs');

  const target = await config.start({ run, log: path.join(run, 'product.log') });
  const ctx = { run, url: target.url, ...target };
  const extraTools = (typeof config.tools === 'function' ? config.tools(ctx) : config.tools) || [];
  const text = (v, sim) => (typeof v === 'function' ? v({ ...ctx, sim }) : v || '');

  post('Felix', 'KICKOFF', `Cycle ${stamp}. ${config.product || 'The product'} is running at ${target.url}.
${text(config.scenario)}
Post FINDING for each problem (one per post: what you did, what happened, what you expected, screenshot path). ${sims.map((s) => '@' + s.name).join(' ')}${brief ? "\nThis cycle also tests last cycle's experiments (see your brief): post VOTE keep/drop for each with one line why." : ''}`);

  const prompt = (s) => `You are a "sim": a simulated user of ${config.product || 'a product'}${config.description ? ', ' + config.description : ''}. You are taking part in a test cycle with other sims. Stay in character the whole time. Your persona is below.

Tools you have (run them with Bash; SIM_RUN is already set):
- Browser: node ${BROWSE} ${s.name} [--as <alias>] [--mobile] [--dark] "<step>" ["<step>" ...]
  Steps: "goto <url>", "click <visible text>", "fill <label>=<value>", "select <label>=<option>", "check <label>", "press Enter", "wait <ms>", "look".
  Each call keeps your cookies and last page, prints the visible text and controls, and saves a screenshot. Read the screenshot when how it looks matters.
- Forum: node ${FORUM} post ${s.name} <TAG> "<message>"   |   node ${FORUM} read [--since N]   |   node ${FORUM} wait --mention ${s.name} --timeout 240
  Tags: HELLO, FINDING, QUESTION, DONE, VERDICT, SUMMARY, EXPERIMENTS, VOTE.
- Private notes (only the humans read these): append to ${path.join(run, 'notes', s.id + '.md')} with the Write tool.
- Your own work folder: ${path.join(run, 'work', s.id)}
${extraTools.map((t) => '- ' + text(t.usage, s)).join('\n')}

Rules:
- Use the product only as a customer would. Do not read its source code; you can only read and write inside ${run}.
- ${config.product || 'The product'} is at ${target.url}.${config.rules ? '\n- ' + text(config.rules, s) : ''}
- A FINDING is one problem: what you did, what you saw, what you expected, and how bad it is (blocker / major / minor / polish), with the screenshot path. Do not post praise as findings.
- When you are waiting on someone, use forum wait instead of stopping. Do not wait more than about 4 minutes at a time; if nothing comes, carry on with what you can do.
- You have roughly ${minutes} minutes. When you are done, post DONE with a one-line summary, then stop.
${brief ? `\nBrief from the last cycle (experiments now built; check each and VOTE keep or drop):\n${brief}\n` : ''}
--- Persona ---
${s.md}`;

  const agent = (label, body) => new Promise((resolve) => {
    fs.mkdirSync(path.join(run, 'work', label), { recursive: true });
    const journal = fs.openSync(path.join(run, 'journal', label + '.jsonl'), 'a');
    const allowed = [`Bash(node ${BROWSE}:*)`, `Bash(node ${FORUM}:*)`, ...extraTools.map((t) => t.allow).flat().filter(Boolean),
      `Read(${run}/**)`, `Write(${run}/**)`, `Edit(${run}/**)`];
    const child = spawn(claudeBin, ['-p', body, '--model', model, '--max-turns', turns, '--output-format', 'stream-json', '--verbose',
      '--allowedTools', allowed.join(','), '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}'],
    { cwd: path.join(run, 'work', label), env: { ...process.env, SIM_RUN: run, ...(target.env || {}) }, stdio: ['ignore', journal, journal] });
    const kill = setTimeout(() => child.kill('SIGTERM'), (minutes + 5) * 60e3);
    child.on('exit', (code) => { clearTimeout(kill); console.log(`  ${label} finished (${code})`); resolve(code); });
  });

  console.log(`Run ${run}\n${config.product || 'Product'} ${target.url}\nSims: ${sims.map((s) => s.name).join(', ')} on ${model}`);
  try {
    await Promise.all(sims.map((s, i) => new Promise((r) => setTimeout(r, i * 4000)).then(() => agent(s.id, prompt(s)))));
    post('Felix', 'WRAP', 'Time. Thank you all. Writing up the report.');
    await agent('report', `You are Felix, the facilitator of a "sims" test cycle of ${config.product || 'a product'}. The sims have finished.
Read the forum at ${path.join(run, 'forum.md')} and the private notes in ${path.join(run, 'notes')}/ . Look at screenshots in ${path.join(run, 'shots')}/ when a finding refers to one.
Write ${path.join(run, 'report.md')}:
1. A one-paragraph summary of how the cycle went and the overall verdicts.
2. "Findings": merge duplicates. For each: an id (F1, F2...), a short title, severity (blocker/major/minor/polish), who reported it (forum post numbers), steps to reproduce, expected vs actual, and screenshot paths. Order by severity, then by how many sims hit it. Leave out praise, answered questions and a sim's own mistakes (list those briefly under "Discarded").
3. "Experiments": the proposals the sims made, each linked to the findings it answers, plus the votes on any previous experiments.
Be factual. Only include what the sims actually saw.`);
  } finally {
    await target.stop?.();
  }
  const count = posts().filter((p) => p.tag === 'FINDING').length;
  console.log(`\nDone. ${count} findings posted. Report: ${path.join(run, 'report.md')}`);
  return { run, report: path.join(run, 'report.md'), findings: count };
}
