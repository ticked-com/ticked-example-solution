# Todo Solution

Reference solution for the Ticked platform. Demonstrates the complete solution bundle format — pure domain definition with all platform tooling supplied out-of-band. Also demonstrates the CQRS pattern: commands sent by the UI are separate, explicitly defined events from the confirmed events emitted by the agent.

## Structure

```
todo/
├── manifest.json                  Solution identity and navigation entry point
├── entities/
│   └── item/
│       └── 1.json                Todo item entity schema (user-scoped, userId is implicit PK)
├── events/
│   ├── item-add/1.json            Command: user requests a new item (title, description?)
│   ├── item-complete/1.json       Command: user marks an item complete (id)
│   ├── item-delete/1.json         Command: user deletes an item (id)
│   ├── item-update/1.json         Command: user edits title or description (id, title?, description?)
│   ├── item-added/1.json          Confirmed: agent created the item (id + createdAt assigned by agent)
│   ├── item-completed/1.json      Confirmed: agent marked it complete (completedAt assigned by agent)
│   ├── item-deleted/1.json        Confirmed: agent deleted the item
│   └── item-updated/1.json        Confirmed: agent updated the item (updatedAt assigned by agent)
├── agents/
│   └── main/
│       ├── manifest.json          subscribes (commands) + writes
│       └── index.js               Agent handler using `agent.create` (`./ticked-agent-sdk` injected at bundle time)
└── views/
    ├── item.jsx                   List view — add, complete, delete; navigates to detail
    └── item-[id].jsx              Detail view — view, edit, complete, delete a single item
```

## Domain model

**Entity:** `ticked.todo.item` — a to-do item belonging to a single user.
`userId` is the implicit partition key — enforced by the platform, never declared by the solution.

**Commands (UI → agent):**

| Event | Payload | Description |
|-------|---------|-------------|
| `ticked.todo.item-add:1` | `{ title, description? }` | Request a new item — agent assigns `id`, `createdAt`, `status` |
| `ticked.todo.item-complete:1` | `{ id }` | Request completion — agent assigns `completedAt` |
| `ticked.todo.item-delete:1` | `{ id }` | Request deletion |
| `ticked.todo.item-update:1` | `{ id, title?, description? }` | Request edit — agent assigns `updatedAt` |

**Confirmed events (agent → UI):**

| Event | Payload | Description |
|-------|---------|-------------|
| `ticked.todo.item-added:1` | `{ id, title, description, status, createdAt }` | Full item state as persisted |
| `ticked.todo.item-completed:1` | `{ id, status, completedAt }` | Updated fields only |
| `ticked.todo.item-deleted:1` | `{ id }` | Tombstone |
| `ticked.todo.item-updated:1` | `{ id, title, description, status, updatedAt }` | Full item state as persisted |

Commands carry only user intent. Confirmed events carry agent-enriched state. Local UI state is updated only on the confirmed event, not on send.

## Agent handler

`agents/main/index.js` uses `agent.create(manifest)` from `./ticked-agent-sdk` — the platform runtime injected at bundle time. It returns `{ ticked, handler }`. Handlers receive a single `event` argument; pass `event` as the last positional arg to every `ticked` helper.

| Field / method | Description |
|---|---|
| `event['detail-type']` | Versioned event type |
| `event.source` | Origin of the event |
| `event.time` | ISO 8601 timestamp |
| `event.detail` | Domain payload (platform metadata stripped) |
| `event.user` | `{ userId }` — the authenticated user |
| `ticked.putEntity(type, item, event)` | Write an entity to the platform store |
| `ticked.getEntity(type, keys, event)` | Read a single entity |
| `ticked.deleteEntity(type, keys, event)` | Delete an entity |
| `ticked.sendUserEvent(type, payload, event)` | Publish a confirmed event back to EventBridge + AppSync |

No imports needed for AWS SDK or logging — the platform handles all of that.

## Views

Views are `.jsx` files — standard React components compiled to function bodies at bundle time. They have no `import` statements; the platform injects `React`, `ticked-ui` components, and the `ticked` runtime as globals before executing the compiled code.

- `item.jsx` — lists all items; provides add form and complete/delete buttons; links to the detail view
- `item-[id].jsx` — shows a single item fetched via `ticked.entities.fetch`; provides edit form and complete/delete actions; navigates back to the list on delete

> **Naming convention.** View and agent file names should describe the role within the solution, not repeat the solution's namespace — the namespace already scopes everything. Use `item.jsx` not `todo-item.jsx`; use `agents/main/` not `agents/todo-agent/`.

See the [ticked-solutions SDK reference](../README.md#solution-api-reference) for the full `ticked` API.

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked-com/ticked-tools) from the `ticked-tools` repo:

```bash
# Bundle only:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo
# Produces: /path/to/ticked-solutions/todo/dist/todo-{version}.zip

# Bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

Once published, the solution appears in the catalogue at `ticked.com/solutions`.
