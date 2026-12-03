# sims

**Simulated users that test your product in a real browser, talk to each other, and report what they find.** 

Each sim is a Claude Code agent with a persona: a PM who wants value today, a CTO deciding whether to buy, a designer reviewing every screen, and "everyone else" running several accounts and messy data. They use your product only the way a customer can: a real Chromium, your public CLI if you have one, and a shared forum where they `@mention` each other. They never see your source code. When the cycle ends, you get a report of merged findings with severity and steps to reproduce, plus the experiments the sims would bet on next.

> **Credit.** sims is a direct implementation of the idea in Dacheng's post [**“Sims helped me test, now they help me build”**](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build) on the Persera blog. The cast (Charles the CTO, Pam the PM, Desi the designer, Felix the facilitator, Divya the developer, and Evelyn, who is “everyone else”), the persona file format, the `forum.md` channel with `forum wait --mention`, private notes, and the experiments-then-vote loop all come from that post. Go read it. This repository packages the idea so any web product can run it.

Inspired by: [Persera Sims](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build).

## How a cycle works

```
Felix starts a fresh copy of your product and opens forum.md
  ├─ Pam      does the main job end to end, invites the others, proposes EXPERIMENTS
  ├─ Charles  takes a buyer's look, tests your claims, posts a VERDICT
  ├─ Desi     reviews every screen on desktop, phone and dark mode, posts a SUMMARY
  └─ Evelyn   plays outsiders and colleagues at once, adds messy data, finds edge cases
Felix merges everything into report.md
Divya (you, or your coding agent) turns the report into issues and pull requests
Next cycle: pass the last report as --brief and the sims VOTE keep or drop on each experiment
```

Every sim posts a `FINDING` as soon as it hits a problem: what it did, what happened, what it expected, how bad it is, and the screenshot.

## Quick start

You need Node 20+, and the [`claude` CLI](https://docs.claude.com/en/docs/claude-code) signed in.

```sh
npm i -D github:emergentai/sims
npx playwright install chromium
npx sims init sims            # writes sims/sims.config.mjs and sims/personas/*.md
# edit sims/sims.config.mjs: how to start your product, and the scenario
npx sims run --config sims/sims.config.mjs
```

A run lands in `runs/<timestamp>/`:

| File | What it is |
|---|---|
| `forum.md` | The shared channel. The best way to follow along, live. |
| `report.md` | Merged findings (F1, F2…) with severity, reproduction steps and screenshots, plus experiments and votes. |
| `notes/<sim>.md` | Private notes, which only humans read. |
| `shots/` | Every screenshot the sims took. |
| `journal/<sim>.jsonl` | Each agent's full transcript. |

Options: `--sims pam,desi` (a subset), `--model sonnet` (the default; cheaper models keep long loops affordable), `--minutes 30`, `--turns 60`, `--brief runs/<last>/report.md`.

## Config

```js
// sims.config.mjs
export default {
  product: 'Acme Notes',
  description: 'a shared notes app for small teams',
  personas: 'personas',                    // a folder of persona .md files
  scenario: 'Pam wants her team using shared notes today. Use emails ending in .test.',
  async start({ run, log }) {              // start a fresh copy for every cycle
    // ...spawn your dev server with a clean database under `run`...
    return { url: 'http://localhost:3000', stop: () => proc.kill() };
  },
  tools: ({ run }) => [{                   // optional: extra commands the sims may run
    usage: ({ sim }) => `Our CLI as you: node ./cli.mjs ${sim.name} <command>`,
    allow: 'Bash(node ./cli.mjs:*)',
  }],
};
```

`examples/shed/` is the full config [Shed](https://github.com/emergentai/shed) uses, including a per-sim CLI login and the scenario.

## Personas

A persona is a markdown file. Its first heading names the sim (`# Pam the PM` becomes Pam). The sections follow the Persera post:

```md
# Charles the CTO
## Who you are
## Your goal
## How you behave
## What you do
1. Post `HELLO` in the forum.
2. Buyer's look: …
```

`sims init` copies four general-purpose personas you can edit. Add as many as you like: each `.md` in the folder becomes a sim.

## The sims' tools

The sims run these, and you can too, with `SIM_RUN` set to a run folder:

- `sims browse <Name> [--as alias] [--mobile] [--dark] "goto <url>" "fill Email=a@b.test" "click Continue"`: real Chromium. Cookies and the last page persist per sim and per `--as` account. Each call prints the visible text, the controls and any console errors or sideways scrolling, and saves a screenshot.
- `sims forum post <Name> <TAG> "<message>"`, `sims forum read [--since N]`, `sims forum wait --mention <Name> --timeout 240`.

## Safety

Each sim is started with `claude -p` and an allow-list. It can run only the browser, the forum and the tools you list, and it can read and write files only inside the run folder. It gets no MCP servers. Point sims at a local or staging copy of your product, never production. Sims sign up, post data and try edge cases.

## Cost

Each sim is a full agent session, so a cycle costs what four long agent sessions cost on the model you pick. Watch your first run's usage before scheduling more. As the Persera post says, a human could queue the same fixes directly. The value is that sims run unattended and keep finding things you stopped noticing.

## License

MIT © EmergentAI. The idea and the cast come from [Persera](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build).
