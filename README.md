# ticked-tools

Tooling shared between the Ticked platform and solution providers. Gives providers everything they need to bundle, compile, and publish solutions without needing the platform repository.

## Contents

```
ticked-tools/
├── scripts/
│   ├── bundle-solution.js     Auto-discovers, compiles, and bundles a solution directory → zip
│   └── compile-view.js        Compiles a .jsx view file to a pre-built function body string
├── runtime/
│   └── agent-runtime.js       Platform Lambda wrapper injected into agent zips at bundle time
└── provider/
    ├── publish-solution.js    Bundle + upload + register in one step
    ├── README.md              Provider setup and usage guide
    └── .env.example           Environment variable template
```

## Quick start

```bash
npm install
cp provider/.env.example provider/.env
# fill in AWS_ACCOUNT_ID, TICKED_API_URL, PROVIDER_TOKEN
```

Bundle a solution:

```bash
node scripts/bundle-solution.js /path/to/my-solution
```

Bundle and publish in one step:

```bash
node provider/publish-solution.js /path/to/my-solution --token "$PROVIDER_TOKEN"
```

See [`provider/README.md`](provider/README.md) for full setup and usage details.
