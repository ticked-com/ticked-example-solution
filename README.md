# ticked-solutions

Ticked-provided solution definitions published to the Ticked platform. Each subdirectory is a complete, self-contained solution bundle — pure domain logic with no platform tooling or build steps required.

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
│       ├── index.js               Pure domain logic — zero imports
│       └── manifest.json          subscribes declarations
└── views/
    └── {view}.tml.js              View template (TML — Ticked Markup Language)
```

No `package.json`, no build step, no imports. The platform provides all runtime services.

---

## ticked-solutions-sdk API

Views are written as `.tml.js` files and import one binding from the SDK. Everything else — user identity, event routing, persistence — is provided by the platform.

### State

`ticked.state` is the single state API. Pass a plain value for local reactive state, or wrap `ticked.entities.get(...)` to bind to platform entity data.

**Local state:**

```js
const [getValue, setValue] = ticked.state(false)

setValue(true)                  // direct assignment
setValue(prev => !prev)         // updater function
const current = getValue()      // read current value
```

**Entity collection** (all items for the current user):

```js
const [items, mutate] = ticked.state(ticked.entities.get('namespace.entityType'))
```

| | Description |
|---|---|
| `items.length` | Number of items currently in state |
| `items.map(fn)` / `items.find(fn)` / `items.filter(fn)` | Standard array iteration — always reads current state |
| `mutate.add(event)` | Appends the event payload as a new item |
| `mutate.update(event)` | Replaces the item matching `event.id` with the updated payload |
| `mutate.remove(event)` | Removes the item matching `event.id` |

Any call to a `mutate` method triggers a re-render automatically.

**Entity single item** (one record by its SK, typically from `ticked.view`):

```js
const [item, mutate] = ticked.state(ticked.entities.get(`namespace.entityType.${ticked.view.id}`))
```

| | Description |
|---|---|
| `item()` | Returns the current item object, or `null` while loading |
| `mutate.update(data)` | Merges `data` into the item |
| `mutate.remove()` | Clears the item from state |

`ticked.entities.get(ref)` returns a descriptor — it does not fetch data itself. The platform fetches initial data when the view loads; `ticked.state` wires it up.

### CQRS — commands and confirmed events

Each interaction involves two **separate, explicitly defined events** — a command sent by the UI and a confirmed event emitted by the agent. They are independent event types with their own schemas; the relationship between them is domain logic, not a platform naming convention.

| Role | Who sends it | Schema owner | Example |
|------|-------------|--------------|---------|
| **Command** | UI → EventBridge → agent | Provider defines in `events/` | `todo.item-add:1` |
| **Confirmed event** | Agent → EventBridge → UI | Provider defines in `events/` | `todo.item-added:1` |

Commands and confirmed events may carry **different payloads**. For example:
- `todo.item-add:1` (command): `{ title, description }` — only what the user provided; no id
- `todo.item-added:1` (confirmed): `{ id, title, description, status, createdAt }` — enriched by the agent

Never update local state in the action handler. Wait for the confirmed event:

```js
const [items, mutate] = ticked.state(ticked.entities.get('todo.item'))

// Send a command — the UI does not know what the agent will set on the item
ticked.sendEvent('todo.item-add:1', { title: 'Buy milk' })

// Update local state only when the agent confirms — with the full enriched payload
ticked.onEvent('todo.item-added:1', event => mutate.add(event))
```

The agent manifest declares which command events it subscribes to:

```json
{
  "subscribes": ["todo.item-add:1"]
}
```

### Events

```js
ticked.sendEvent(eventType, detail)
```
Sends a command event to the platform event bus. The platform injects the current user context — providers never include user identity in the detail payload.  
Format: `'namespace.event-name:version'` e.g. `'todo.add-item:1'`

```js
ticked.onEvent(eventType, handler)
```
Registers a listener for confirmed events delivered via AppSync after the agent has processed a command.

### Actions

Local functions bound to `onSubmit` on `<form>` or `onClick` on `<button>` elements. Each receives a `context` argument. Named exports from the view module are automatically wired as actions by the platform renderer.

| Trigger | `context.data` value |
|---------|----------------------|
| `<form onSubmit="add">` | Object of field values keyed by `name` e.g. `{ title, description }` |
| `<button onClick="remove" data="{id}">` | The value of the `data` attribute e.g. the item id string |

```js
const add = context => { /* context.data = { title, description } */ }

export { add, complete, remove }   // named exports = available actions
export default view => `...`       // default export = view renderer
```

### Navigation and view parameters

Hash routing is file-system driven — the filename encodes the route pattern. Parameters in `[brackets]` are extracted from the hash and exposed via `ticked.view`:

```
views/
  todo.tml.js          →  #todo
  todo-[id].tml.js     →  #todo-{id}   →  ticked.view.id = '{id}'
```

```js
ticked.view.id          // Named param extracted from the hash; name matches [bracket] in filename
ticked.navigate.to('#todo')  // Programmatic navigation e.g. after delete
```

TML link elements navigate declaratively:

```
<a href="#todo">           Main view
<a href="#todo-{id}">      Detail view for a specific item
```

---

## TML tag reference

Views are content-only — the platform provides the page shell, sidebar, and title. The following tags are supported and each maps to a `ticked-ui` component or semantic HTML element.

### Layout

| Tag | Renders as | Description |
|-----|-----------|-------------|
| `<section>` | `<section>` | A content section within the view |
| `<row>` | `<div className="tk-row">` | Horizontal arrangement of children |
| `<stack>` | `<div className="tk-stack">` | Vertical arrangement of children |

### Typography

| Tag | Renders as | Description |
|-----|-----------|-------------|
| `<heading>` | `<h2>` | Sub-heading within a section |
| `<text>` | `<p>` | Body text paragraph |
| `<label>` | `<span>` | Inline text, e.g. an item title in a list |
| `<hint>` | `<span>` | Secondary / muted inline text |
| `<empty>` | `<p>` | Empty-state placeholder — shown when a list has no items |

### Collections

| Tag | Attributes | Renders as | Description |
|-----|-----------|-----------|-------------|
| `<list>` | — | `List` (ticked-ui) | Container for a set of items |
| `<item>` | `key="{id}"` | `ListItem` (ticked-ui) | A single item within a `<list>` — `key` must be unique |

### Navigation

| Tag | Attributes | Renders as | Description |
|-----|-----------|-----------|-------------|
| `<link>` | `to="{hash}"` | `Link` (ticked-ui) | Declarative hash navigation, e.g. `to="#todo-{id}"` |
| `<a>` | `href="{hash}"` | `Link` (ticked-ui) | Equivalent to `<link>` — prefer `<link>` in TML |

### Actions and forms

| Tag | Attributes | Renders as | Description |
|-----|-----------|-----------|-------------|
| `<button>` | `action="{name}"` `data="{value}"` | `Button` (ticked-ui, `type="button"`) | Calls the named action; `context.data` = `data` attribute value |
| `<button>` | _(no action)_ | `Button` (ticked-ui, `type="submit"`) | Submits the enclosing `<form>` |
| `<form>` | `action="{name}"` | `Form` (ticked-ui) | On submit, collects field values and calls the named action; `context.data` = `{ fieldName: value, … }` |
| `<field>` | `name` `type` `label` `placeholder` `value` | `TextField` (ticked-ui) | A form input; `type` defaults to `text`; supports `text` and `checkbox` |

### Unrecognised tags

Any tag not listed above is rendered as `<div className="tk-{tag}">` so it will not break the view but will have no built-in styling.

---

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked/ticked-tools) to bundle and publish solutions:

```bash
# From the ticked-tools repo:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo

# Or bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

See the ticked-tools `provider/README.md` for setup and full usage.
