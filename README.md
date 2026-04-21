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
    └── {view}.js                  View template (platform DSL)
```

No `package.json`, no build step, no imports. The platform provides all runtime services.

## Bundling and publishing

Use [`ticked-tools`](https://github.com/ticked/ticked-tools) to bundle and publish solutions:

```bash
# From the ticked-tools repo:
node scripts/bundle-solution.js /path/to/ticked-solutions/todo

# Or bundle + publish in one step:
node provider/publish-solution.js /path/to/ticked-solutions/todo
```

See the ticked-tools `provider/README.md` for setup and full usage.
