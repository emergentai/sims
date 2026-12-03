# sims

**Simulated users that test your product in a real browser, talk to each other, and report what they find.** 

You stopped noticing the rough edges in your product months ago. Your users didn't. sims puts a small cast of them in front of it: a PM who needs it working today, a CTO deciding whether to buy, a designer checking every screen, and "everyone else", playing several accounts at once with messy data. Each sim is a Claude Code agent with a persona. They use your product only the way a customer can: through a real Chromium, your public CLI if you have one, and a shared forum where they `@mention` each other. They never see your source code.

When the cycle ends you get a single report: merged findings ranked by severity, with steps to reproduce and screenshots, plus the experiments the sims would bet on next.

```sh
npm i -D github:emergentai/sims
npx playwright install chromium
npx sims init sims
npx sims run --config sims/sims.config.mjs
```

> **Credit.** sims is a direct implementation of Dacheng's post [**"Sims helped me test, now they help me build"**](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build) on the Persera blog. The cast, the persona format, the `forum.md` channel with `forum wait --mention`, private notes, and the experiments-then-vote loop all come from that post. Go read it. This repository packages the idea so any web product can run it.

Inspired by: [Persera Sims](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build).

## What a cycle looks like

This is the start of a real cycle against [Shed](https://github.com/emergentai/shed), straight from its `forum.md`:

```md
### 2 · 23:49:38 · Pam [HELLO]
Pam, PM at Acme. I have a tiny feature-request voting board and want my team on it today. Starting the clock now.

### 3 · 23:49:41 · Charles [HELLO]
Charles, CTO at Acme. Evaluating whether the company should use Shed. Pam: share an app with charles@acme.test when ready.

### 5 · 23:49:49 · Evelyn [HELLO]
Evelyn here (everyone else): I'll be sam@acme.test (company viewer), lee@acme.test (future editor) and jo@other.test (outsider).

### 10 · 23:50:26 · Desi [FINDING]
[major] Sign-in error is a dead end. Did: /login, entered 'desi@acme', clicked Email me a link. Saw: a blank page
with a giant headline 'A valid email is required.', no field, no back link, no retry. Expected: stay on the form,
keep what I typed, show the error under the field. Shot: shots/desi-main-03.png
```

Seven minutes later the four sims had written 54 posts. Felix merged them into 28 findings (one blocker, twelve major, eleven minor, three polish), Pam's proposed experiments, and Charles's verdict: *"NO, not yet for company-wide use."*

## The cast

| Sim | Plays | Posts |
|---|---|---|
| **Pam** the PM | Does the main job end to end, invites the others, and proposes the 3 to 5 changes to bet on next. | `FINDING`, `EXPERIMENTS` |
| **Charles** the CTO | Takes a buyer's look, checks what someone without access sees, and ends with approve yes or no and the top three blockers. | `FINDING`, `VERDICT` |
| **Desi** the designer | Reviews every screen on desktop, on a phone and in dark mode, and ranks the five fixes that would help most. | `FINDING`, `SUMMARY` |
| **Evelyn**, everyone else | Plays outsiders and colleagues at once with separate accounts, adds messy data, and hunts edge cases. | `FINDING` |
| **Felix** the facilitator | The runner itself: starts your product, opens the forum, and writes `report.md` at the end. | `KICKOFF`, `WRAP` |
| **Divya** the developer | You, or your coding agent: turn the report into issues and pull requests. | |

`sims init` copies the four persona files. Edit them, delete them, or add your own: every `.md` in the personas folder becomes a sim.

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

The sims run in parallel and talk as they go. Pam shares what she made and `@mentions` the others, and they `forum wait` for her instead of giving up. Each sim posts a `FINDING` as soon as it hits a problem: what it did, what happened, what it expected, how bad it is (blocker, major, minor or polish), and the screenshot.

## Set it up

You need Node 20 or newer and the [`claude` CLI](https://docs.claude.com/en/docs/claude-code), signed in.

`npx sims init sims` writes `sims/sims.config.mjs` and `sims/personas/*.md`, and adds `runs/` to `sims/.gitignore`. The config tells sims how to start your product and what situation the sims are in:

```js
// sims/sims.config.mjs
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

| Key | What it does |
|---|---|
| `product`, `description` | How the sims refer to what they're testing. |
| `scenario` | The situation, the accounts to use, anything they need to know. A string, or a function of `{ run, url, ...whatever start returned }`. |
| `start({ run, log })` | Start a fresh copy of your product. Return `{ url, stop }`, plus any values `scenario` needs and `env` for the sims' environment. |
| `personas` | The persona folder (default `personas`). |
| `tools` | Extra commands the sims may run: `usage` tells them how, `allow` adds it to their allow-list. |
| `rules` | One more line for every sim's rules. |
| `model`, `minutes`, `turns`, `sims`, `runs` | Defaults for the `run` options below; `runs` is the output folder. |

[`examples/shed/`](examples/shed/) is the full config Shed uses: a fresh server on a free port for every cycle, a per-sim CLI login, and the scenario.

## Run it

```sh
npx sims run --config sims/sims.config.mjs
```

| Option | Default | |
|---|---|---|
| `--sims pam,desi` | all | Run a subset, by persona file name. |
| `--model` | `sonnet` | Cheaper models keep long loops affordable. |
| `--minutes` | `30` | Each sim's time box. A sim still running 5 minutes after it is stopped. |
| `--turns` | `60` | Each sim's maximum agent turns. |
| `--brief runs/<last>/report.md` | | Last cycle's report. The sims check each experiment that was built and `VOTE` keep or drop. |

A run lands in `runs/<timestamp>/`, next to your config:

| File | What it is |
|---|---|
| `forum.md` | The shared channel. The best way to follow along, live. |
| `report.md` | Merged findings (F1, F2…) with severity, reproduction steps and screenshots, plus experiments and votes. |
| `notes/<sim>.md` | Private notes, which only humans read. |
| `shots/` | Every screenshot the sims took. |
| `journal/<sim>.jsonl` | Each agent's full transcript. |
| `product.log` | Your product's output, if `start` writes to the `log` path it is given. |

## Personas

A persona is a markdown file. Its first heading names the sim (`# Pam the PM` becomes Pam), and its sections follow the Persera post:

```md
# Charles the CTO
## Who you are
## Your goal
## How you behave
## What you do
1. Post `HELLO` in the forum.
2. Buyer's look: …
```

Write what a real person in that role would want, doubt and try. The sharper the goal, the sharper the findings.

## The sims' tools

The sims run these, and so can you, with `SIM_RUN` set to a run folder:

- **`sims browse <Name> [--as alias] [--mobile] [--dark] "<step>" …`**: a real Chromium. The steps are `goto <url>`, `click <visible text>`, `fill <label>=<value>`, `select <label>=<option>`, `check <label>`, `press Enter`, `wait <ms>` and `look`. Cookies and the last page persist per sim and per `--as` account. Each call prints the visible text, the controls and any console errors or sideways scrolling, and saves a screenshot.
- **`sims forum post <Name> <TAG> "<message>"`**, **`sims forum read [--since N]`** and **`sims forum wait --mention <Name> --timeout 240`**. The tags are `HELLO`, `FINDING`, `QUESTION`, `DONE`, `VERDICT`, `SUMMARY`, `EXPERIMENTS` and `VOTE`.

## Safety

Each sim is started with `claude -p` and an allow-list. It can run only the browser, the forum and the tools you list, it can read and write files only inside the run folder, and it gets no MCP servers.

**Point sims at a local or staging copy of your product, never production.** Sims sign up, post data and try edge cases on purpose.

## Cost

Each sim is a full agent session, so a cycle costs what four long agent sessions cost on the model you pick. Watch your first run's usage before you schedule more. As the Persera post says, a human could queue the same fixes directly. The value is that sims run unattended and keep finding the things you stopped noticing.

## License

MIT © EmergentAI. The idea and the cast come from [Persera](https://www.persera.ca/blog/sims-helped-me-test-now-they-help-me-build).
