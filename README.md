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
│       ├── handler.js             Pure domain logic — zero imports
│       └── manifest.json          subscribes + writes declarations
└── views/
    └── {view}.tml.js              View template (TML — Ticked Markup Language)
```

No `package.json`, no build step, no imports. The platform provides all runtime services.

---

## ticked-solutions-sdk API

Views are written as `.tml.js` files and import one binding from the SDK. Everything else — user identity, event routing, persistence — is provided by the platform.

### State

```js
const items = ticked.state('namespace.entityType')
```

Binds a reactive local collection to a solution entity type. Always scoped to the current user — the platform enforces this; providers never handle user identity directly. Populated on view load and kept in sync by `onEvent` listeners.

| Method | Description |
|--------|-------------|
| `collection.add(event)` | Appends the event payload as a new item |
| `collection.update(event)` | Replaces the item matching `event.id` with the updated payload |
| `collection.remove(event)` | Removes the item matching `event.id` |

### CQRS — commands and confirmed events

Each interaction involves two **separate, explicitly defined events** — a command sent by the UI and a confirmed event emitted by the agent. They are independent event types with their own schemas; the relationship between them is domain logic, not a platform naming convention.

| Role | Who sends it | Schema owner | Example |
|------|-------------|--------------|---------|
| **Command** | UI → EventBridge → agent | Provider defines in `events/` | `todo.add-item:1` |
| **Confirmed event** | Agent → EventBridge → UI | Provider defines in `events/` | `todo.item-created:1` |

Commands and confirmed events may carry **different payloads**. For example:
- `todo.add-item:1` (command): `{ title, description }` — only what the user provided; no id
- `todo.item-created:1` (confirmed): `{ id, title, description, status, createdAt }` — enriched by the agent

Never update local state in the action handler. Wait for the confirmed event:

```js
// Send a command — the UI does not know what the agent will set on the item
ticked.sendEvent('todo.add-item:1', { title: 'Buy milk' })

// Update local state only when the agent confirms — with the full enriched payload
ticked.onEvent('todo.item-created:1', event => items.add(event))
```

The agent manifest declares both sides:

```json
{
  "subscribes": ["todo.add-item:1"],
  "publishes":  ["todo.item-created:1"]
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

Local functions bound to `onSubmit` on `<form>` or `onClick` on `<button>` elements. Each receives a `context` argument:

| Trigger | `context.data` value |
|---------|----------------------|
| `<form onSubmit="add">` | Object of field values keyed by `name` e.g. `{ title, description }` |
| `<button onClick="remove" data="{id}">` | The value of the `data` attribute e.g. the item id string |

### Navigation

```
<a href="#todo">           Main view (root hash matches manifest nav entry)
<a href="#todo-{id}">      Detail view — hash routed to todo-detail.tml.js
```

```js
ticked.navigate.parts      // Current hash split by '-': ['todo'] or ['todo', '{id}']
ticked.navigate('#todo')   // Programmatic navigation e.g. after delete
```

Detail views read the dynamic segment from the hash:

```js
const id = ticked.navigate.parts[1]   // e.g. 'abc123' from #todo-abc123
```

### Utilities

```js
ticked.randomId()   // Generates a UUID for use as a client-generated entity id
```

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
