# ticked-tools

Tooling shared between the Ticked platform and solution providers. Gives providers everything they need to bundle, compile, and publish solutions without depending on the platform repository.

> **For full architecture context — what a solution is, how the bundle is processed, the agent runtime contract, and the view runtime contract — read the umbrella repo's [`README.md`](https://github.com/ticked-com/ticked/blob/master/README.md).**

## Contents

```
ticked-tools/
├── agent/
│   └── index.js              Zero-import runtime injected into every agent zip as ./agent
├── scripts/
│   ├── bundle-solution.js    Auto-discovers, compiles, and bundles a solution directory → zip
│   └── compile-view.js       Compiles a .jsx view file to a pre-built function body string
├── plugins/                  Reserved for future bundler plugins
└── provider/
    ├── publish-solution.js   Bundle + S3 upload + control plane register in one step
    ├── README.md             Provider setup and usage guide
    └── .env.example          Environment variable template
```

## Requirements

- **Node.js 18+** (uses built-in `fetch`)
- AWS credentials available to the shell (the `provider/publish-solution.js` script uses `@aws-sdk/client-s3`)
- A registered provider account on Ticked — see [Provider self-registration](https://github.com/ticked-com/ticked/blob/master/README.md#provider-handbook)

## Quick start

```bash
npm install
cp provider/.env.example provider/.env
# fill in AWS_ACCOUNT_ID, TICKED_API_URL, PROVIDER_TOKEN
```

### Bundle a solution

```bash
node scripts/bundle-solution.js /path/to/my-solution
# → /path/to/my-solution/dist/{namespace}-{version}.zip
```

The path can be absolute or relative to the current working directory.

### Bundle + publish in one step

```bash
node provider/publish-solution.js /path/to/my-solution --token "$PROVIDER_TOKEN"
```

This script:
1. Calls the bundler to produce a zip
2. Uploads to the platform's bundle S3 bucket
3. POSTs the S3 key to `https://ticked.com/api/control/applications`

The control plane processes the bundle asynchronously (returns 202 Accepted) and the UI receives a `platform.bundle-deployed:1` or `platform.bundle-failed:1` event when it completes. See the umbrella README for the full flow.

## Environment variables (`provider/.env`)

| Var | Purpose |
|-----|---------|
| `AWS_ACCOUNT_ID` | The AWS account that hosts the Ticked platform you are publishing to |
| `TICKED_API_URL` | Base URL of the platform API (defaults to `https://ticked.com/api`) |
| `PROVIDER_TOKEN` | Cognito JWT for an authenticated provider user (must have `custom:isProvider: true`) |
| `BUNDLES_BUCKET` | S3 bucket name for bundle uploads (output by the platform CDK stack) |

## Bundle format

A solution directory must contain:

```
my-solution/
├── manifest.json              Solution identity + main-nav-item
├── entities/{name}/1.json     User-scoped entity schemas (no pkField — userId is implicit)
├── events/{name}/1.json       Event schemas
├── agents/{name}/
│   ├── index.js               Pure handler — exports.handler = async ({ eventType, detail, user, store }) => ...
│   └── manifest.json          { name, subscribes: [...], writes: [...] }
└── views/{name}.jsx           React component, default-exported
```

The bundler:
- **Discovers** entities, events, agents, and views from folder structure — no explicit list in `manifest.json`.
- **Injects** `agent/index.js` into each agent zip as `./ticked-agent-sdk` so handlers can `const agent = require('./ticked-agent-sdk')` and call `agent.create(manifest)` without bundling the runtime. The agent's `manifest.json` is also copied into the zip.
- **Compiles** each `.jsx` view using `scripts/compile-view.js`: strips imports, runs Babel JSX→`React.createElement`, prepends a preamble that destructures `window.React`, `window.TickedUI`, and `window.ticked`. Output is a function body string the iframe can evaluate at runtime.

See the umbrella README's *Provider Handbook* section for the full agent + view contracts.

## Agent runtime contract (`agent/index.js`)

The injected `./ticked-agent-sdk` module exposes a single factory:

```js
const agent    = require('./ticked-agent-sdk')
const manifest = require('./manifest.json')

const { ticked, handler } = agent.create(manifest)

ticked.on('todo.item-created:1', (event) =>
  ticked.putEntity('todo.item', { id: event.detail.id, title: event.detail.title }, event)
)

module.exports = { handler }
```

`ticked` exposes `on`, `putEntity` / `getEntity` / `updateEntity` / `deleteEntity` / `queryEntities`, `sendUserEvent`, `sendSystemEvent`, and `onError`. The agent name and metadata come from `manifest.json` — never hard-coded. `createAgent` is retained as an alias for one release.

Solution agents must not `require` anything else.

## Updating the agent runtime

The runtime is duplicated at `ticked-platform/lib/agent/` (used by **platform** agents) and `ticked-tools/agent/` (injected into **solution** agents). When the platform's runtime contract changes, the corresponding update must land here too — keep the public methods (`entity`, `sendEvent`, etc.) in sync.

## Do's and Don'ts

- ✅ Always resolve solution paths from CWD — support absolute and relative paths.
- ✅ Keep `agent/index.js` zero-dependency at runtime — Lambda only has the AWS SDK and what we inject.
- ❌ Do not add CDK, constructs, or platform-internal libraries to this repo.
- ❌ Do not add a build step — every script must run with bare `node`.
- ❌ Do not switch to `node-fetch` or `axios` — use built-in `fetch` (Node 18+).
- ❌ Do not require providers to install anything beyond `npm install` at the repo root.
