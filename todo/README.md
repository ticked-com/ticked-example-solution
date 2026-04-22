# Todo Solution

Reference solution for the Ticked platform. Demonstrates the complete solution bundle format — pure domain definition with all platform tooling supplied out-of-band. Also demonstrates the CQRS pattern: commands sent by the UI are separate, explicitly defined events from the confirmed events emitted by the agent.

**This solution is 100% domain-specific.** No `package.json`, no build step, no imports, no framework. The platform provides everything at runtime.

## Structure

```
todo/
├── manifest.json                  Solution identity and navigation entry point
├── entities/
│   └── item/
│       └── 1.json                Todo item entity schema (user-scoped, userId is implicit PK)
├── events/
│   ├── add-item/1.json            Command: user requests a new item (title, description)
│   ├── complete-item/1.json       Command: user marks an item complete (id)
│   ├── delete-item/1.json         Command: user deletes an item (id)
│   ├── update-item/1.json         Command: user edits title or description (id, title?, description?)
│   ├── item-created/1.json        Confirmed: agent created the item (id + createdAt assigned by agent)
│   ├── item-completed/1.json      Confirmed: agent marked it complete (completedAt assigned by agent)
│   ├── item-deleted/1.json        Confirmed: agent deleted the item
│   └── item-updated/1.json        Confirmed: agent updated the item (updatedAt assigned by agent)
├── agents/
│   └── todo-agent/
│       ├── manifest.json          subscribes (commands) + publishes (confirmed) + writes
│       └── handler.js             Pure domain logic — zero imports
└── views/
    ├── todo.tml.js              List view — add, complete, delete; navigates to detail
    └── todo-[id].tml.js       Detail view — view, edit, complete, delete a single item
```

## Domain model

**Entity:** `todo.item` — a to-do item belonging to a single user.
`userId` is the implicit partition key — enforced by the platform, never declared by the solution.

**Commands (UI → agent):**

| Event | Payload | Description |
|-------|---------|-------------|
| `todo.add-item:1` | `{ title, description? }` | Request a new item — agent assigns `id`, `createdAt`, `status` |
| `todo.complete-item:1` | `{ id }` | Request completion — agent assigns `completedAt` |
| `todo.delete-item:1` | `{ id }` | Request deletion |
| `todo.update-item:1` | `{ id, title?, description? }` | Request edit — agent assigns `updatedAt` |

**Confirmed events (agent → UI):**

| Event | Payload | Description |
|-------|---------|-------------|
| `todo.item-created:1` | `{ id, title, description, status, createdAt }` | Full item state as persisted |
| `todo.item-completed:1` | `{ id, status, completedAt }` | Updated fields only |
| `todo.item-deleted:1` | `{ id }` | Tombstone |
| `todo.item-updated:1` | `{ id, title, description, status, updatedAt }` | Full item state as persisted |

Commands and confirmed events have **different schemas** — commands carry only user intent; confirmed events carry agent-enriched state. Local UI state is updated only on the confirmed event, not on send.

## Agent handler

`agents/todo-agent/handler.js` exports a single `handler` function. The platform runtime injects:

| Parameter | Description |
|-----------|-------------|
| `eventType` | Versioned event type — e.g. `todo.add-item:1` |
| `detail` | Event payload (platform metadata stripped) |
| `user` | `{ userId }` — the authenticated user |
| `store` | `{ get(id), put(item), remove(id), query() }` — entity store scoped to this user |
| `emit` | `emit(eventType, payload)` — publishes a confirmed event back to EventBridge; the runtime re-attaches `_user` so the event-dispatcher routes it to the user's AppSync channel |

No imports. No AWS SDK. No logging. The platform handles all of that.

## Views

Views are `.tml.js` files that import one binding from `ticked-solutions-sdk`. The SDK provides `ticked.state()`, `ticked.sendEvent()`, `ticked.onEvent()`, `ticked.navigate`, and `ticked.randomId()`. See the [ticked-solutions SDK reference](../README.md#ticked-solutions-sdk-api).

- `todo.tml.js` — lists all items, provides add form and complete/delete buttons, links to `#todo-{id}` for detail
- `todo-[id].tml.js` — shows a single item by id from `ticked.navigate.parts[1]`; provides edit form and complete/delete actions

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked/ticked-tools) from the `ticked-tools` repo:

```bash
# Bundle only:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo
# Produces: /path/to/ticked-solutions/todo/dist/todo-2.0.0.zip

# Bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

Once published, the solution appears in the catalogue at `ticked.com/solutions`.
