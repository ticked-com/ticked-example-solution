# Todo Solution

Reference solution for the Ticked platform. Demonstrates the complete solution bundle format — pure domain definition with all platform tooling supplied out-of-band.

**This solution is 100% domain-specific.** No `package.json`, no build step, no imports, no framework. The platform provides everything at runtime.

## Structure

```
todo/
├── manifest.json                  Solution identity and navigation entry point
├── entities/
│   └── item/
│       └── 1.json                Todo item entity schema (user-scoped)
├── events/
│   ├── item-created/
│   │   └── 1.json                User created a todo item
│   ├── item-completed/
│   │   └── 1.json                User completed a todo item
│   └── item-deleted/
│       └── 1.json                User deleted a todo item
├── agents/
│   └── todo-agent/
│       ├── manifest.json          Declares subscribed events and written entities
│       └── handler.js             Pure domain logic — zero imports
└── views/
    └── todo-list.js               Main view template + actions
```

## Domain model

**Entity:** `todo.item` — a to-do item belonging to a single user.  
Scoped by `userId` — each user sees only their own items.

**Events (client → platform):**
- `todo.item-created:1` — `{ id, title, description? }`
- `todo.item-completed:1` — `{ id, completedAt }`
- `todo.item-deleted:1` — `{ id }`

The agent (`todo-agent`) subscribes to all three and maintains the `todo.item` entity view accordingly.

## Agent handler

`agents/todo-agent/handler.js` exports a single `handler` function. The platform injects:

| Parameter | Description |
|-----------|-------------|
| `eventType` | Versioned event type — e.g. `todo.item-created:1` |
| `detail` | Event payload (platform metadata stripped) |
| `user` | `{ userId }` — the authenticated user |
| `store` | `{ get, put, remove, query }` — entity store scoped to this user |

No imports. No AWS SDK. No logging. The platform handles all of that.

## Views

`views/todo-list.js` exports `template` (data → string) and `actions` (name → function). Template helpers (`esc`, `list`, `when`, `unless`) are inlined — no external dependencies.

The platform renderer parses the template string and renders the appropriate `ticked-ui` components. The solution has no knowledge of React.

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked/ticked-tools) from the `ticked-tools` repo:

```bash
# Bundle only:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo
# Produces: /path/to/ticked-solutions/todo/dist/todo-1.0.0.zip

# Bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

Once published, the solution appears in the catalogue at `ticked.com/solutions`.

