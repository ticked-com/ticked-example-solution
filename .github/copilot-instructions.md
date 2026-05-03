# Copilot Instructions — ticked-example-solution

> **This is the rules-and-conventions file for AI coding agents working on a Ticked solution and the bundling/publishing tooling that goes with it.**
>
> For platform architecture, APIs, the event envelope, the entity engine, AppSync push, and CDK constructs, see the platform repo: [`ticked-com/ticked-platform`](https://github.com/ticked-com/ticked-platform). The platform README is the source of truth for *what the system is*. This file is the source of truth for *how to author solutions and tooling in this repo*.

This repo contains:

- `todo/` — a reference solution. 100% domain logic; no `package.json`, no build step, no imports.
- `agent/index.js` — the solution-agent runtime, injected into every agent zip by the bundler as `./ticked-agent-sdk`.
- `scripts/` — `bundle-solution.js`, `compile-view.js`. Bundles a solution directory into a deployable zip.
- `provider/` — `publish-solution.js` plus `.env.example`. Bundle + S3 upload + control-plane register in one step.

---

## Principles

### Simplicity above all

- **Less is more.** Delete code before adding it.
- **No abstraction without evidence.** Don't introduce a wrapper until the same logic is needed in at least two distinct places.
- **No build step.** Every script in this repo runs with bare `node` (Node 18+).
- **Reduce duplication by moving things to their source of truth** — not by wrapping them.

### Event-driven architecture — non-negotiable

This is a platform-wide constraint. Solutions never mutate platform state by any other means.

**Commands flow through the event bus.**
- ❌ Never mutate state via direct API calls.
- ✅ Views send versioned commands via `ticked.sendUserEvent('ticked.todo.item-add:1', {...})`.
- ✅ Agents react to events with `ticked.on('ticked.todo.item-add:1', handler)` and persist via `ticked.putEntity` / `ticked.updateEntity` / `ticked.deleteEntity`.

**UI reactions come from subscriptions, never polling.**
- ❌ No `setInterval`, no GET-after-POST retry loops.
- ✅ Use `ticked.on('ticked.todo.item-added:1', handler)` to react to agent confirmations.

### Provider and solution identity — distinct concepts

- A **provider** is identified by `providerId` (e.g. `"ticked"`).
- A **solution** is identified by its `namespace` (e.g. `"todo"`).
- These are **separate**. A single provider can deploy many solutions with different namespaces.
- The bundler auto-prefixes `{providerId}.{namespace}.` — solution authors only write the bare name in folders/files.

---

## Coding conventions

### Languages and runtimes

- **Solution agents (`{solution}/agents/{name}/index.js`)**: JavaScript CommonJS. `require` / `module.exports`. No TypeScript.
- **Solution views (`{solution}/views/{name}.jsx`)**: JSX React components. Imports are stripped at bundle time and exist only as IDE/Babel hints.
- **Tooling (`scripts/`, `provider/`, `agent/`)**: JavaScript CommonJS. `require` / `module.exports`. Node 18+ built-ins (no `node-fetch`, no `axios` — use built-in `fetch`).

### Naming

- **Event types** — versioned: `{name}:{version}` (e.g. `item-created:1`). The version suffix is mandatory. Wire format after bundling: `{providerId}.{namespace}.{name}:{version}` — e.g. `ticked.todo.item-created:1`.
- **Entity types** — folder name = type. Wire format: `{providerId}.{namespace}.{name}` — e.g. `ticked.todo.item`.
- **Agent names** — lowercase hyphen-separated. Use the role within the solution, not the namespace. `agents/main/` not `agents/todo-agent/`.
- **View names** — lowercase hyphen-separated. Don't repeat the namespace: `views/item.jsx` not `views/todo.jsx`. Parameterised filenames use square brackets: `views/item-[id].jsx` exposes `params.id`.

### Solution agents — zero imports

```js
// agents/main/index.js
const agent    = require('./ticked-agent-sdk');   // injected by the bundler
const manifest = require('./manifest.json');

const { ticked, handler } = agent.create(manifest);

ticked.on('ticked.todo.item-add:1', (event) =>
  ticked.putEntity('ticked.todo.item', {
    id: event.detail.id,
    title: event.detail.title,
    status: 'pending',
  }, event)
);

module.exports = { handler };
```

- Pass the agent's own `manifest.json` to `agent.create(...)` so the agent name and metadata stay declarative — never hard-code the name in the call. `agent.create` returns `{ ticked, handler }`. Legacy `createAgent` named export is retained as an alias for one release.
- Bind with `ticked.on(eventType, handler)`. Handlers receive a single `event` argument — the full envelope plus platform enrichments: `event['detail-type']`, `event.source`, `event.time`, `event.detail`, `event.user`, `event.tenant`, `event.service`, `event.commandId`.
- **Access event fields inline** — `event.detail.id`, `event.user.userId`. Do not partially destructure.
- **No `console.log` in handlers.** The `ticked` helpers log all entity and event operations automatically.
- **Pass `event` as the last positional arg** to every `ticked` helper. This is how user/tenant scoping and per-invocation publish buffering flow through.
- Write handlers in **expression style** — `.then()` chains return promises; no manual `try/catch` unless wrapping with `.catch(ticked.onError(...))`.
- **Solution agents are zero-import** other than the bundler-injected `./ticked-agent-sdk` and the agent's own `./manifest.json`. The AWS SDK lives inside the runtime.
- Export the Lambda entry point as `module.exports = { handler }`.

### Solution views

- Views are **JSX React components**. Default-export the component.
- Import statements at the top of a view file are stripped at bundle time — they exist only as IDE/Babel hints. The compiler injects `window.React` (hooks), `window.TickedUI` (component library), and `window.ticked` (runtime) as preamble.
- Use the injected `window.ticked` runtime: `ticked.entities.fetch`, `ticked.sendUserEvent` (alias `sendEvent`), `ticked.on` (alias `onEvent`), `ticked.navigate.to`, `ticked.view.params`. The shape mirrors the agent SDK exactly — `ticked.on` and `ticked.sendUserEvent` work identically on both sides.
- Use the platform CSS classes: `tk-section`, `tk-row`, `tk-stack`, `tk-heading`, `tk-text`, `tk-hint`, `tk-empty`, `tk-loading`. Do not write raw CSS in solutions.
- Use only the components exposed via `window.TickedUI` (`Button`, `Form`, `FieldGroup`, `TextField`, `Link`, `List`, `ListItem`, `Alert`). If a new pattern is needed, contribute the component back to `ticked-ui` in the platform repo — do not inline raw HTML.

### Manifest and schemas

- **Solution manifest** (`{solution}/manifest.json`) declares `name`, `namespace`, `version`, `description`, `providerId`, and `main-nav-item`. The bundler discovers entities, events, agents, and views from folder structure — no explicit lists in the manifest.
- **Entity schemas** are JSON Schema draft-07. Solution entities are always user-scoped — `userId` is the implicit pk — providers may not declare `pkField`.
- **Event schemas** are JSON Schema draft-07. Define commands and confirmations as separate, explicitly versioned events.

### CQRS — commands and confirmed events

Each interaction involves two **separate, explicitly defined events** — a command sent by the UI and a confirmed event emitted by the agent. They have independent schemas.

| Role | Who sends it | Example |
|------|-------------|---------|
| **Command** | UI → EventBridge → agent | `ticked.todo.item-add:1` |
| **Confirmed event** | Agent → EventBridge → UI | `ticked.todo.item-added:1` |

Optimistic UI is the default — apply the mutation locally on send, reconcile when the confirmation arrives. Generate a UUID client-side so the optimistic row has a stable identity from the moment it appears, and pass it through the command. The agent must honour the supplied `id` when writing the entity.

### Tooling code (`scripts/`, `provider/`, `agent/`)

- Each script does one thing. Do not bundle multiple unrelated commands into a single file.
- Resolve solution paths from CWD — support both absolute and relative paths.
- Keep `agent/index.js` zero-dependency at runtime — Lambda only ships the AWS SDK.
- No build step. Every script must run with bare `node`.

### Style

- Only comment code that needs a bit of clarification. Do not comment otherwise.
- One component per file; file name matches component name.
- Conventional commits: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`.

---

## Tool usage and workflow

### Sub-agents

Prefer sub-agents (via the `task` tool) for complex multi-step work. When sub-agents are available, your role is a manager — utilise them efficiently.

### Searching

Preferred order: code intelligence tools (if available) → LSP-based tools → `glob` → `grep` with glob pattern → `bash`.

### Parallelism

When you need to perform multiple independent operations (reads, edits to different files), make all tool calls in a single response. Sequential calls are only for cases where one call depends on a previous result.

### Plans

For multi-phase work, write `plan.md` in the session workspace and reflect todos into the SQL database.

### Commit trailer

Always include this trailer when creating git commits:

```
Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
```

---

## Agent runtime contract — keep in lockstep with `ticked-platform`

The runtime at `agent/index.js` (used by **solution** agents) and the platform-side runtime at [`ticked-platform/lib/agent/`](https://github.com/ticked-com/ticked-platform/tree/master/lib/agent) (used by **platform** agents) share the same public surface. When the platform changes the agent context shape, update `agent/index.js` to match.

---

## Do's and Don'ts

- ✅ Every interaction must support multi-tenancy. The platform injects `event.user` / `event.tenant` from verified JWT claims — never include user identity in command payloads.
- ✅ Solution entities are always user-scoped — `userId` is the implicit pk.
- ✅ Generate IDs client-side and pass them through commands so optimistic UI has a stable identity.
- ✅ Resolve solution paths from CWD in tooling scripts — support absolute and relative paths.
- ✅ Keep `agent/index.js` zero-dependency at runtime.
- ❌ Do not add `package.json`, `require`, or `import` to solution agent handlers (other than the bundler-injected `./ticked-agent-sdk`).
- ❌ Do not add a build step to solutions or to the tooling scripts.
- ❌ Do not switch to `node-fetch` or `axios` — use built-in `fetch` (Node 18+).
- ❌ Do not poll. Use `ticked.on` with local state to update the UI.
- ❌ Do not write raw HTML form elements (`<form>`, `<input>`, `<button>`) in views — use the `TickedUI` components.
- ❌ Do not introduce CDK, constructs, or platform-internal libraries to this repo.

---

## Code change rules

- Make precise, surgical changes that **fully** address the user's request. A complete solution is preferred over a minimal one.
- Don't fix pre-existing issues unrelated to your task — but if you discover bugs directly caused by or tightly coupled to the code you're changing, fix those too.
- Update documentation when it's directly related to the changes.
- Prefer ecosystem tools (npm init, refactoring tools, linters) over manual changes.

---

## When in doubt

1. Read [`README.md`](../README.md) at the repo root for the solution authoring + bundling guide.
2. For platform architecture, read the [platform repo's README](https://github.com/ticked-com/ticked-platform/blob/master/README.md).
3. Use `ask_user` to confirm scope, behaviour, or implementation choices when multiple reasonable options exist. Never ask via plain text — always use the tool.
