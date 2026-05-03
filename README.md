# ticked-example-solution

This repository contains a reference solution (`todo/`) plus the tooling (`scripts/`, `provider/`, `agent/`) that any provider uses to bundle and publish solutions to a Ticked platform deployment.

**For platform architecture, data model, deployment, and provider handbook, see [ticked-platform](https://github.com/ticked-com/ticked-platform).**

Ticked acts as its own first provider. The `todo/` solution serves as a reference implementation for third-party providers building on the platform.

---

## Contents

```
ticked-example-solution/
├── agent/
│   └── index.js                   Zero-import runtime injected into every agent zip as ./ticked-agent-sdk
├── scripts/
│   ├── bundle-solution.js         Auto-discovers, compiles, and bundles a solution directory → zip
│   └── compile-view.js            Compiles a .jsx view file to a pre-built function body string
├── provider/
│   ├── publish-solution.js        Bundle + S3 upload + control plane register in one step
│   ├── README.md                  Provider setup and usage guide
│   └── .env.example               Environment variable template
├── todo/                          The reference solution
│   ├── manifest.json
│   ├── entities/...
│   ├── events/...
│   ├── agents/main/...
│   ├── views/...
│   └── README.md
├── package.json
└── package-lock.json
```

---

## Requirements

- **Node.js 18+** (uses built-in `fetch`)
- AWS credentials available to the shell (the `provider/publish-solution.js` script uses `@aws-sdk/client-s3`)
- A registered provider account on Ticked — see [Provider self-registration](https://github.com/ticked-com/ticked-platform#provider-handbook)

---

## Quick start

```bash
npm install
cp provider/.env.example provider/.env
# fill in AWS_ACCOUNT_ID, TICKED_API_URL, PROVIDER_TOKEN, BUNDLES_BUCKET
```

### Bundle the example solution

```bash
node scripts/bundle-solution.js todo
# → todo/dist/todo-{version}.zip
```

The path can be absolute or relative to the current working directory.

### Bundle + publish in one step

```bash
node provider/publish-solution.js todo --token "$PROVIDER_TOKEN"
```

This script:
1. Calls the bundler to produce a zip
2. Uploads to the platform's bundle S3 bucket
3. POSTs the S3 key to the control plane at `https://ticked.com/api/control/applications`

The control plane processes the bundle asynchronously (returns 202 Accepted) and the UI receives a `platform.bundle-deployed:1` or `platform.bundle-failed:1` event when it completes.

### Publish via the Provider Console (recommended)

Sign in at **[ticked.com/provider](https://ticked.com/provider)** as the provider account whose `custom:providerId` matches `manifest.providerId` in your bundle. The dashboard has an **Upload bundle (.zip)** file picker. The console subscribes via AppSync to bundle processing events and updates in real time — no polling, no refresh.

---

## Solution bundle format

A solution is a fully self-contained, runtime-published bundle of domain logic and UI. **100% domain-specific** — no platform infrastructure, no build tooling, no `package.json`, no framework imports.

The platform provides all runtime services: event routing, agent hosting, data persistence, user identity, UI hosting (iframe + injected runtime).

### Folder structure

```
my-solution/
├── manifest.json                  Solution identity, navigation
├── entities/{name}/1.json         JSON Schema entity definitions
├── events/{name}/1.json           JSON Schema event definitions
├── agents/{name}/
│   ├── manifest.json              subscribes + writes
│   └── index.js                   Pure domain logic — zero imports
└── views/{name}.jsx               JSX view component (compiled at bundle time)
```

No `package.json`, no `src/`, no `dist/`, no `node_modules/`. All platform tooling is provided out-of-band by the bundler (`scripts/bundle-solution.js`).

### Naming conventions

- **Provider ID** — lowercase, short, globally unique (e.g. `ticked`, `acme-corp`). Registered once via `/provider`; serves as the top-level prefix for all the provider's event/entity types. Reserved IDs (`platform`, `system`, `admin`, `api`, `ticked-com`, `www`) cannot be claimed.
- **Namespace** — lowercase, short, scoped to a single solution (e.g. `todo`, `calendar`). Unique only within a provider — two providers can each have a `todo` solution and they will not collide.
- **Entity names** — lowercase hyphen-separated, unnamespaced within the folder (e.g. `item`). Wire format: `{providerId}.{namespace}.{name}` (e.g. `ticked.todo.item`).
- **Event names** — lowercase hyphen-separated past-tense for confirmations, imperative for commands. Wire format: `{providerId}.{namespace}.{event-name}:{version}` (e.g. `ticked.todo.item-created:1`).
- **Platform built-ins** — use `platform` as the reserved provider prefix: `platform.solution-subscribe:1`, `platform.bundle-uploaded:1`, `platform.alert:1`, etc.
- **Agent names** — lowercase hyphen-separated.
- **View names** — lowercase hyphen-separated. Parameterised filenames use `[param]` (e.g. `item-[id].jsx` matches `/view/todo/item-123` with `params.id = "123"`).

> **Don't repeat the namespace in file names.** The solution's namespace (e.g. `todo`) already scopes everything inside it — name views and agent folders by their role, not the namespace. Use `views/item.jsx` (not `todo.jsx`), `views/item-[id].jsx` (not `todo-[id].jsx`), `agents/main/` (not `agents/todo-agent/`).

### Solution manifest

```json
{
  "name": "Todo",
  "namespace": "todo",
  "version": "1.0.0",
  "description": "Simple to-do list — reference solution",
  "providerId": "ticked",
  "main-nav-item": {
    "label": "My Todos",
    "view": "item"
  }
}
```

`main-nav-item` is the single entry point the platform hooks into the workspace sidebar. `label` is the sidebar label; `view` is the view key (maps to `views/{key}.jsx`).

> **Sub-navigation (`nav-items`) is not yet implemented in the workspace shell.** Solutions can declare nested children but the current sidebar only renders the top-level entry. Planned for a future release.

### Solution entity schemas

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Item",
  "type": "object",
  "required": ["id", "title", "status"],
  "properties": {
    "id":     { "type": "string" },
    "title":  { "type": "string" },
    "status": { "type": "string", "enum": ["pending", "completed"] }
  },
  "_entityPolicies": { "segmentBy": ["userId"] }
}
```

No `_entityConfig` — the platform always sets pk = `userId` (from JWT) and sk = `id`. Providers cannot override these.

### Solution agent handler — zero imports

```js
// agents/main/index.js
const agent    = require('./ticked-agent-sdk');   // injected by bundler
const manifest = require('./manifest.json');

const { ticked, handler } = agent.create(manifest);

ticked.on('ticked.todo.item-created:1', (event) =>
  ticked.putEntity('ticked.todo.item', {
    userId: event.user.userId,
    id: event.detail.id,
    title: event.detail.title,
    status: 'pending',
  }, event)
);

ticked.on('ticked.todo.item-completed:1', (event) =>
  ticked.updateEntity('ticked.todo.item',
    { userId: event.user.userId, id: event.detail.id },
    { status: 'completed', completedAt: event.detail.completedAt },
    event)
);

module.exports = { handler };
```

The bundler (`scripts/bundle-solution.js`) injects `agent/index.js` into each agent zip as `./ticked-agent-sdk`. Solution agents have **no other imports** — the AWS SDK lives inside the runtime, and DynamoDB key derivation is handled automatically (pk = userId from JWT).

### Solution view — JSX React components

Solution views are **JSX React components** — not a string-template DSL.

```jsx
// views/item.jsx
import { Button, TextField } from 'ticked-view-sdk';   // editor hint only — stripped at bundle time

export default function ItemList() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    ticked.entities.fetch('ticked.todo.item').then(setItems);
  }, []);

  ticked.on('ticked.todo.item-created:1', (event) =>
    setItems(prev => [...prev, event.detail])
  );

  const add = (title) => ticked.sendUserEvent('ticked.todo.item-created:1', {
    id: crypto.randomUUID(),
    title,
  });

  return (
    <section className="tk-section">
      {items.length === 0
        ? <div className="tk-empty">No todos yet.</div>
        : items.map(item => <div key={item.id}>{item.title}</div>)}
      <TextField onSubmit={add} />
    </section>
  );
}
```

#### Compilation pipeline

`scripts/compile-view.js`:

1. Strips `import` and `export` statements (they're hints only).
2. Runs Babel `@babel/plugin-transform-react-jsx` → React.createElement calls.
3. Wraps in a preamble that pulls hooks + `ticked-ui` components + the `ticked` runtime off `window.React`, `window.TickedUI`, `window.ticked`.
4. Output is stored as `views/{name}.js` in the bundle and uploaded to S3 by the bundle processor.

#### Runtime — iframe-isolated security boundary

Each solution view loads in a **per-namespace sandboxed iframe** at `/view/:namespace/:viewId`:

- The iframe page fetches the compiled view from `/api/control/views/{namespace}/{viewId}` and executes it with `new Function(code)()`.
- The platform injects `window.React`, `window.TickedUI`, and a curated `window.ticked` runtime.
- Views **never** get direct access to the parent's `localStorage`, JWT, or DOM.
- Cross-frame navigation uses `postMessage({ type: 'ticked:navigate', to })` to the parent.
- This isolation is the security boundary between third-party provider code and the host platform.

---

## Solution API reference

Views are React JSX components. The platform injects three globals before the compiled view code runs:

| Global | Contents |
|--------|----------|
| `window.React` | The platform React instance — share the same reconciler as the shell |
| `window.TickedUI` | All `ticked-ui` components available to views |
| `window.ticked` | The solution runtime — `entities`, `sendEvent`, `onEvent`, `view`, `navigate` |

The bundler strips `import` statements from view source — imports are not needed. The preamble that the compiler injects makes every hook and component directly available:

```js
// Available without import in every view file:
useState, useEffect, useCallback, useRef, useMemo   // React hooks
List, ListItem, Button, Form, FieldGroup, TextField, Link, Alert  // ticked-ui
ticked                                               // solution runtime
```

### ticked.entities

```js
ticked.entities.fetch(entityType)        // → Promise<item[]>  (collection)
ticked.entities.fetch(entityType, sk)    // → Promise<item>    (single item)
```

Fetches entity data for the current user. Returns a Promise — use inside `useEffect`.

- One argument → full collection; resolves to an array
- Two arguments → single item by sort key; resolves to the item object

The entity type is the full provider-prefixed name, e.g. `ticked.todo.item`. Sort key is passed as a separate argument so type names containing dots are unambiguous.

```js
// Collection
useEffect(() => {
  ticked.entities.fetch('ticked.todo.item').then(data => setItems(data ?? []))
}, [])

// Single item
useEffect(() => {
  ticked.entities.fetch('ticked.todo.item', id).then(data => setItem(data))
}, [])
```

### ticked.sendUserEvent

```js
ticked.sendUserEvent(eventType, detail)
```

Sends a command event to the platform event bus. The platform injects the current user context — never include user identity in the detail payload. (Alias `ticked.sendEvent` is retained for one release.)

Format: `'{providerId}.{namespace}.event-name:version'` e.g. `'ticked.todo.item-add:1'`

### ticked.on

```js
ticked.on(eventType, handler)
```

Subscribes to a confirmed event delivered via AppSync after the agent has processed a command. Call at component top level — not inside `useEffect` or a callback. The handler is always the latest closure, the subscription is registered once, and it cleans up automatically on unmount. (Alias `ticked.onEvent` is retained for one release.)

The view-side `ticked.on` and the agent-side `ticked.on` (from `agent.create(...)`) share the same vocabulary on purpose: views and agents bind to events the same way.

```js
ticked.on('ticked.todo.item-added:1', event =>
  setItems(prev => [...prev, event.detail])
)
```

The `handler` receives the full event envelope — `{ 'detail-type', source, time, detail }` — so handlers can read `event.time` or `event.source` if needed. Use `event.detail` for the domain payload.

### ticked.view

Named parameters extracted from the view filename pattern. Parameters in `[brackets]` in the filename become properties of `ticked.view`:

```
views/item-[id].jsx   →  ticked.view.id = '{id from the URL}'
```

### ticked.navigate

```js
ticked.navigate.to(viewId)   // Navigate to another view in this solution
```

---

## CQRS — commands and confirmed events

Each interaction involves two **separate, explicitly defined events** — a command sent by the UI and a confirmed event emitted by the agent. They have independent schemas; the relationship between them is domain logic, not a platform convention.

| Role | Who sends it | Example |
|------|-------------|---------|
| **Command** | UI → EventBridge → agent | `todo.item-add:1` |
| **Confirmed event** | Agent → EventBridge → UI | `todo.item-added:1` |

Commands carry user intent (and any client-generated identifiers needed for optimistic rendering). Confirmed events carry agent-enriched state (final `createdAt`, derived fields, etc.).

### Optimistic UI is the default

For responsive UX, **apply the mutation locally on send and reconcile when the confirmation arrives.** Generate a UUID client-side so the optimistic row has a stable identity from the moment it appears, and pass it through the command:

```js
const add = (title) => {
  const id = crypto.randomUUID()
  // Optimistic insert — flagged _pending so the UI can render a "saving…" hint
  setItems(prev => [...prev, { id, title, status: 'pending', _pending: true }])
  ticked.sendUserEvent('ticked.todo.item-add:1', { id, title })
}

// Confirmation: replace the optimistic row by id (clears _pending implicitly)
ticked.on('ticked.todo.item-added:1', event =>
  setItems(prev => {
    const idx = prev.findIndex(i => i.id === event.detail.id)
    if (idx === -1) return [...prev, event.detail]
    const next = prev.slice(); next[idx] = event.detail; return next
  })
)
```

The agent must honour the supplied `id` (declare `id` as a required field on the command schema and use `event.detail.id` when writing the entity).

For platform-side React code (not iframe-runtime solutions), the same pattern is available as a composable hook: `useOptimisticCollection`. See the platform README "Hooks and contexts".

---

## View filename → route mapping

Filenames encode the route pattern. Parameters in `[brackets]` are extracted from the hash and exposed via `ticked.view`:

```
views/item.jsx          →  hash: #item
views/item-[id].jsx     →  hash: #item-{id}   →  ticked.view.id = '{id}'
```

Navigate between views with `ticked.navigate.to('item')` or use a `Link` component:

```jsx
<Link href="#item">Back to list</Link>
<Link href={`#item-${item.id}`}>{item.title}</Link>
```

> **Naming convention.** View files (and agent folders) should describe the role within the solution, not repeat the solution's namespace — the namespace already scopes everything. Use `item.jsx` not `todo-item.jsx`; use `agents/main/` not `agents/todo-agent/`.

---

## ticked-ui components

These components are available in every view without import:

| Component | Description |
|-----------|-------------|
| `<List>` | Container for a list of items |
| `<ListItem key={...}>` | A single item within a `<List>` — `key` must be unique |
| `<Button type="button" onClick={...}>` | Action button |
| `<Button type="submit">` | Form submit button |
| `<Form onSubmit={...}>` | Form wrapper |
| `<FieldGroup>` | Groups related fields (platform lays them out) |
| `<TextField name label type defaultValue>` | Text input; `type` defaults to `text` |
| `<Link href={...}>` | Navigation link |
| `<Alert>` | Message demanding attention |

---

## CSS utility classes

Platform-provided classes for common view patterns:

| Class | Use |
|-------|-----|
| `tk-section` | A content section within the view |
| `tk-row` | Horizontal arrangement of children |
| `tk-stack` | Vertical flex column |
| `tk-heading` | Sub-heading (`<h2>`) |
| `tk-text` | Body paragraph (`<p>`) |
| `tk-hint` | Secondary / muted inline text (`<span>`) |
| `tk-empty` | Empty-state placeholder |
| `tk-loading` | Loading placeholder |

---

## Bundling a solution

The bundler discovers entities, events, agents, and views by folder convention — no explicit lists needed in `manifest.json`.

```bash
node scripts/bundle-solution.js todo
# → todo/dist/todo-{version}.zip
```

The path can be absolute or relative to the current working directory.

The bundler produces a zip containing:

- `manifest.json` (enriched with discovered entities/events/agents/views arrays)
- `entities/*/1.json`
- `events/*/1.json`
- `agents/*.zip` (one per agent — `index.js` + `agent/index.js` injected as `./ticked-agent-sdk` + `manifest.json`)
- `views/*.js` (compiled from `.jsx`)

---

## Publishing a solution

There are two ways to publish a bundle once it's built.

### Option A — Provider Console (recommended)

Sign in at **[ticked.com/provider](https://ticked.com/provider)** as the provider account whose `custom:providerId` matches `manifest.providerId` in your bundle. The dashboard has an **Upload bundle (.zip)** file picker.

What happens when you click Upload:

1. Browser `POST`s the zip to `/api/control/applications`.
2. Control plane writes the bundle to `s3://{bundles-bucket}/uploads/{uuid}.zip`, fires `platform.bundle-uploaded:1`, and **returns `202 Accepted` immediately** — the HTTP request never blocks on processing.
3. The `bundle-processor` Lambda subscribes to `platform.bundle-uploaded:1` and processes the bundle asynchronously (registers schemas, deploys agent Lambdas, creates EventBridge rules, writes the `platform.solution` catalogue record).
4. The Provider Console subscribes via AppSync to `platform.bundle-deployed:1` and `platform.bundle-failed:1` — when the result arrives, the page updates in real time. No polling, no refresh.

Each new upload must have a `version` in `manifest.json` strictly greater than what's currently deployed (e.g. bump `2.3.0` → `2.3.1`). The platform stores every version as a separate `platform.solution` row keyed by `id` + `version`.

### Option B — Command line (`publish-solution.js`)

For CI pipelines or scripted workflows:

```bash
# All-in-one: bundle → S3 upload → control plane register
node provider/publish-solution.js todo --token "$PROVIDER_TOKEN"
```

Requires a provider Cognito JWT in `$PROVIDER_TOKEN`. See [`provider/README.md`](provider/README.md) for `.env` setup.

### Environment variables (`provider/.env`)

| Var | Purpose |
|-----|---------|
| `AWS_ACCOUNT_ID` | The AWS account that hosts the Ticked platform you are publishing to |
| `TICKED_API_URL` | Base URL of the platform API (defaults to `https://ticked.com/api`) |
| `PROVIDER_TOKEN` | Cognito JWT for an authenticated provider user (must have `custom:isProvider: true`) |
| `BUNDLES_BUCKET` | S3 bucket name for bundle uploads (output by the platform CDK stack) |

---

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

---

## Updating the agent runtime

The runtime is duplicated at `ticked-platform/lib/agent/` (used by **platform** agents) and this repo's `agent/index.js` (injected into **solution** agents).

When the platform's runtime contract changes, the corresponding update must land here too — keep the public methods (`on`, `putEntity`, `sendUserEvent`, etc.) in sync.

> **Source of truth:** [`ticked-platform/lib/agent/`](https://github.com/ticked-com/ticked-platform/tree/master/lib/agent).

---

## Do's and Don'ts

- ✅ Always resolve solution paths from CWD — support absolute and relative paths.
- ✅ Keep `agent/index.js` zero-dependency at runtime — Lambda only has the AWS SDK and what we inject.
- ✅ Solution agents are zero-import other than the bundler-injected `./ticked-agent-sdk`.
- ✅ Views use a stable set of utility classes (`tk-section`, `tk-row`, etc.) that the platform theme styles.
- ✅ Pass `event` as the last positional arg to every `ticked` helper in agent handlers: `ticked.putEntity(type, data, event)`, `ticked.sendUserEvent(type, detail, event)`, etc. This is how user/tenant scoping and per-invocation publish buffering flow through.
- ✅ Solution entities are always user-scoped — `userId` is the implicit pk; providers may not declare `pkField`.
- ✅ New UI components introduced by a solution are contributed back to `ticked-ui`.
- ❌ Do not add CDK, constructs, or platform-internal libraries to this repo.
- ❌ Do not add a build step — every script must run with bare `node`.
- ❌ Do not switch to `node-fetch` or `axios` — use built-in `fetch` (Node 18+).
- ❌ Do not require providers to install anything beyond `npm install` at the repo root.
- ❌ Do not add `package.json`, `require`, or `import` to solution agent handlers (other than the bundler-injected `./ticked-agent-sdk` and `./manifest.json`).
- ❌ Do not poll. Use `ticked.on` with local state updates to react to confirmed events.
- ❌ Do not write raw CSS in solutions — use the platform CSS classes plus the imported `ticked-ui` components.
- ❌ Do not extract the JWT manually in views — use `ticked.sendUserEvent` for writes and `ticked.entities.fetch` for reads.

---

## Adding a new solution

Create a new subdirectory following the standard solution structure:

```
{solution-name}/
├── manifest.json                  Solution identity and navigation entry point
├── entities/
│   └── {entity}/
│       └── 1.json                JSON Schema entity definition
├── events/
│   └── {event}/
│       └── 1.json                JSON Schema event definition
├── agents/
│   └── {agent}/
│       ├── index.js               Agent handler using `agent.create` (SDK injected at bundle time)
│       └── manifest.json          subscribes + writes declarations
└── views/
    └── {view}.jsx                 View — React JSX component (compiled at bundle time)
```

No `package.json`, no build step. The bundler compiles views and injects the platform runtime. Everything else — identity, routing, persistence, WebSocket push — is provided at runtime by the platform.
