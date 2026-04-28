# ticked-solutions

Ticked-provided solution definitions published to the Ticked platform. Each subdirectory is a complete, self-contained solution bundle — pure domain logic with no platform tooling or build steps.

Ticked acts as its own first provider. These solutions serve as reference implementations for third-party providers building on the platform.

## Solutions

| Solution | Namespace | Description |
|----------|-----------|-------------|
| [`todo/`](todo/) | `todo` | Simple to-do list — reference implementation |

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
│       ├── index.js               Agent handler using createAgent (platform-injected at bundle time)
│       └── manifest.json          subscribes + writes declarations
└── views/
    └── {view}.jsx                 View — React JSX component (compiled at bundle time)
```

No `package.json`, no build step. The bundler compiles views and injects the platform runtime. Everything else — identity, routing, persistence, WebSocket push — is provided at runtime by the platform.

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

The view-side `ticked.on` and the agent-side `ticked.on` (from `createAgent(...)`) share the same vocabulary on purpose: views and agents bind to events the same way.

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
| `tk-heading` | Sub-heading (`<h2>`) |
| `tk-text` | Body paragraph (`<p>`) |
| `tk-hint` | Secondary / muted inline text (`<span>`) |
| `tk-empty` | Empty-state placeholder |
| `tk-loading` | Loading placeholder |

---

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked-com/ticked-tools) to bundle and publish solutions:

```bash
# From the ticked-tools repo:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo

# Or bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

The bundler compiles each `.jsx` view via Babel, injects the platform preamble, and stores the compiled function body in the zip. No JSX or React knowledge required at runtime — views execute as pre-compiled function bodies.

See the ticked-tools `provider/README.md` for setup and full usage.
