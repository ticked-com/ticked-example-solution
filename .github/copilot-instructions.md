# Copilot Instructions — ticked-solutions

## Purpose

This repo contains Ticked-provided solution definitions published to the Ticked platform. Ticked acts as its own first provider — these solutions serve as reference implementations for third-party providers.

## Principles

**SIMPLICITY IS KEY.** Solutions must be the simplest possible domain expression. No build tooling, no framework, no imports.

## Tech Stack

Solutions in this repo deliberately use **no tech stack**:

- **No `package.json`** — no npm dependencies
- **No build step** — files are used as-is by the platform bundler
- **No imports** — agent handlers receive all dependencies via platform injection
- **Pure JavaScript** — handlers and views are plain `.js` files

## Repository Structure

```
ticked-solutions/
├── todo/                          Reference to-do solution
│   ├── manifest.json              Solution identity, version, navigation entry point
│   ├── entities/
│   │   └── {entity}/1.json        JSON Schema entity definitions
│   ├── events/
│   │   └── {event}/1.json         JSON Schema event definitions
│   ├── agents/
│   │   └── {agent}/
│   │       ├── handler.js          Pure domain logic — zero imports
│   │       └── manifest.json       subscribes + writes
│   └── views/
│       └── {view}.js              View template (platform DSL)
└── README.md
```

## Adding a Solution

Each solution is a top-level directory. Follow the same pattern as `todo/`:
1. Create `{solution-name}/manifest.json` with name, namespace, version, description, providerId
2. Define entities in `entities/{entity}/1.json`
3. Define events in `events/{event}/1.json`
4. Write agent handlers in `agents/{agent}/handler.js` — zero imports
5. Write view templates in `views/{view}.js`

## Agent Handlers

Agent handlers receive platform-injected context:
- `eventType` — versioned event type string (e.g. `todo.item-created:1`)
- `detail` — domain payload (platform metadata stripped)
- `user` — `{ userId }` from the authenticated user's JWT
- `store` — `{ get(id), put(item), remove(id), query() }` scoped to this user's data

**No imports. No AWS SDK. No console.log.** The platform handles all of that.

## View Templates

View templates export `template` (context → string) and `actions` (name → handler). Template helpers (`esc`, `list`, `when`, `unless`) must be inlined — no external dependencies.

## Bundling and Publishing

Use `ticked-tools` (separate repo) to bundle and publish:

```bash
# From ticked-tools:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

`dist/` directories are gitignored — they are generated artefacts.

## Relationship to Other Repos

| Repo | Role |
|------|------|
| `ticked-platform` | Platform runtime, CDK infra — not needed here |
| `ticked-solutions` | This repo — solution definitions only |
| `ticked-tools` | Bundler and publish CLI used to deploy these solutions |

## Do's and Don'ts

- Do NOT add `package.json` to solution subdirectories
- Do NOT add `require`/`import` statements to agent `handler.js` files
- Do NOT add platform tooling or CDK to this repo
- Template helpers (`esc`, `list`, `when`, `unless`) must be inlined in each view file
- `dist/` directories are generated — do not commit them
- Each solution must have a unique `namespace` in `manifest.json` (e.g. `todo`, `calendar`)
