# Copilot Instructions — ticked-tools

## Purpose

This repo provides tooling shared between the Ticked platform team and third-party solution providers. It is designed to be standalone — providers clone or reference it without needing the `ticked-platform` repo.

## Principles

**SIMPLICITY IS KEY.** Prefer the simplest working solution. Do not add abstractions that don't have an immediate use case.

## Tech Stack

- **Node.js 18+** (CommonJS — `require`/`module.exports`)
- **No TypeScript**
- **No framework dependencies** in scripts — only `adm-zip` (bundler) and `@aws-sdk/client-s3` (publish)

## Repository Structure

```
ticked-tools/
├── scripts/
│   └── bundle-solution.js     Bundles a solution directory into a zip for the Ticked control plane
├── runtime/
│   └── agent-runtime.js       Lambda wrapper injected into every agent zip at bundle time
│                              Bridges Lambda/EventBridge contract → zero-import handler interface
├── provider/
│   ├── publish-solution.js    Bundle + S3 upload + control plane register
│   ├── README.md              Provider setup guide
│   └── .env.example           Required env vars
├── package.json               Root package (deps: adm-zip, @aws-sdk/client-s3)
├── README.md                  Repo overview
└── .gitignore
```

## Relationship to Other Repos

| Repo | Role |
|------|------|
| `ticked-platform` | Platform runtime, infra, CDK constructs — **not needed by providers** |
| `ticked-solutions` | Ticked-provided reference solutions (todo, etc.) |
| `ticked-tools` | This repo — bundler, runtime wrapper, publish CLI for all providers |

## Key Files

### `scripts/bundle-solution.js`

Standalone bundler. Accepts any solution directory path (absolute or CWD-relative). Discovers entities, events, agents and views by convention. Injects `runtime/agent-runtime.js` into each agent zip.

### `runtime/agent-runtime.js`

The Lambda handler injected into every agent zip. Bridges EventBridge invocation → `handler({ eventType, detail, user, store })`. **Kept in sync with the version in `ticked-platform/platform/runtime/`.** When the platform updates the runtime, this file must be updated to match.

### `provider/publish-solution.js`

Three-step workflow: bundle → S3 upload → POST to `/api/control/applications`. Reads config from `provider/.env`.

## Do's and Don'ts

- Solution directories passed to these scripts are always **resolved from CWD** — support both relative and absolute paths
- Do not add platform-internal dependencies (CDK, constructs, agent lib) to this repo
- `runtime/agent-runtime.js` must stay in sync with `ticked-platform/platform/runtime/agent-runtime.js`
- Do not add a build step to this repo — scripts run directly with `node`
- Node 18+ built-in `fetch` is used in publish-solution.js — do not add `node-fetch` or `axios`
