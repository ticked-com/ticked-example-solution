# Provider Tools

Scripts for bundling and publishing Ticked solutions to the platform.

## Prerequisites

- Node.js 18+
- A provider account on the platform (register via the web app)
- AWS CLI configured with credentials that have `s3:PutObject` on the ticked bundles bucket

## Setup

Install dependencies from the repo root:

```bash
npm install
```

Copy and fill in the environment config:

```bash
cp provider/.env.example provider/.env
```

Edit `provider/.env`:

| Variable | Where to find it |
|---|---|
| `AWS_REGION` | Where your stack is deployed (e.g. `us-east-1`) |
| `AWS_ACCOUNT_ID` | `aws sts get-caller-identity --query Account --output text` |
| `TICKED_API_URL` | `https://ticked.com` (or your local/staging URL) |
| `PROVIDER_TOKEN` | Your Cognito ID token — see below |

## Getting your API token

Sign in to the Provider Console at `ticked.com/provider/signin`. After signing in you will land on the **Provider Dashboard** — you can upload solution bundles directly from there via the browser.

For CLI use (scripted publishing), copy your ID token from **Settings → Developer → Copy API Token** and set it as `PROVIDER_TOKEN` in `provider/.env`. Tokens expire after 1 hour.

## Bundling a solution

Bundle only (no upload):

```bash
node scripts/bundle-solution.js /path/to/my-solution
# Produces: /path/to/my-solution/dist/{namespace}-{version}.zip
```

## Publishing a solution

Bundle + upload + register in one step:

```bash
node provider/publish-solution.js /path/to/my-solution --token "$PROVIDER_TOKEN"
```

Or with the token in `provider/.env`:

```bash
node provider/publish-solution.js /path/to/my-solution
```

For example, to publish the Ticked reference todo solution from the `ticked-solutions` repo:

```bash
node provider/publish-solution.js ../ticked-solutions/todo
```

This performs three steps automatically:

1. **Bundle** — runs `scripts/bundle-solution.js` to auto-discover entities, events, agents and views from the solution folder, producing `{solution-dir}/dist/{namespace}-{version}.zip`.

2. **Upload** — uploads the zip to the platform S3 bundles bucket (`ticked-bundles-{account}-{region}`).

3. **Publish** — POSTs to `/api/control/applications` to trigger processing. The platform:
   - Registers all event and entity types in the schema registry
   - Deploys each agent as an AWS Lambda and wires EventBridge rules
   - Writes a `platform.Solution` record to the solution catalogue

On success you will see:

```json
{
  "name": "todo",
  "version": "1.0.0",
  "registeredEventTypes": ["todo.item-created", "todo.item-completed", "todo.item-deleted"],
  "registeredEntityTypes": ["todo.item"],
  "deployedAgents": ["todo-agent"]
}
```

The solution will appear in the catalogue at `ticked.com/solutions`.

## Troubleshooting

**403 Forbidden — "not authorised as a provider"**
Your token is for a regular user account, not a provider account. Make sure you are signed in with your provider account at `ticked.com/provider/signin`.

**500 error during publish**
Check CloudWatch Logs for the control plane Lambda (`/aws/lambda/ticked-ControlPlane-*`). Common causes:
- Agent `handler.js` has an error or missing `exports.handler`
- Missing IAM permissions

**Token expired**
Tokens are valid for 1 hour. Copy a fresh one from the web app.

## Solution folder structure

```
my-solution/
├── manifest.json
├── entities/{name}/1.json     JSON Schema for each entity type
├── events/{name}/1.json       JSON Schema for each event type
├── agents/{name}/
│   ├── index.js               Agent handler using createAgent (platform-injected at bundle time)
│   └── manifest.json          subscribes + writes declarations
└── views/{name}.jsx           View files — React JSX components (compiled at bundle time)
```

Views are React JSX components. The bundler compiles each `.jsx` file via Babel and stores the compiled function body in the zip — no JSX runtime is needed at deploy time. The platform injects React, ticked-ui components, and the solution runtime (`ticked`) as globals before executing the compiled view code.

See the `ticked-solutions` repo for reference implementations.
