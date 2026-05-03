# ticked-example-solution — Outstanding Work

> Operational backlog for the example solution and the bundling/publishing tooling. Solution authoring + tooling docs live in [README.md](./README.md). Platform backlog lives in [`ticked-platform/BUSINESS-TODO.md`](https://github.com/ticked-com/ticked-platform/blob/master/BUSINESS-TODO.md).

## Recently shipped

- ✅ `todo` reference solution (v3.x) — full CQRS + optimistic UI: `Add` generates a client-side UUID and prepends a `_pending: true` row before sending `ticked.todo.item-add:1`; the agent honours the supplied `id`; the `item-added:1` confirmation replaces the optimistic row by id. `Complete`, `Delete`, and `Update (detail view)` follow the same pattern.
- ✅ Solution agents are zero-import — bundler injects `./ticked-agent-sdk` at bundle time. Agents call `agent.create(manifest)` and bind handlers with `ticked.on(...)`.
- ✅ View runtime mirrors the agent SDK — `ticked.on` and `ticked.sendUserEvent` work identically in views and agents.
- ✅ Bundler discovers entities, events, agents, and views by folder convention — no explicit lists needed in `manifest.json`.
- ✅ `provider/publish-solution.js` does bundle → S3 upload → control-plane register in one step (CI-friendly).

---

## Backlog

### sol-1 · Optimistic-collection helper for solution views

The platform's `useOptimisticCollection` hook lives inside the platform's web app and is not exposed to iframe-runtime views. Solutions currently hand-roll optimistic state with `useState` + `ticked.on`. Investigate whether a thin equivalent can be injected onto `window.ticked` so view authors don't have to repeat the command/confirm/alert reconcile pattern.

Depends on the matching platform-side change tracked in [`ticked-platform/BUSINESS-TODO.md`](https://github.com/ticked-com/ticked-platform/blob/master/BUSINESS-TODO.md) ("Expose the hook (or equivalent template helpers) to iframe-runtime solutions").

### sol-2 · Bundler validation feedback

`scripts/bundle-solution.js` currently fails fast with terse messages when manifest fields, agent manifests, or view filenames are malformed. Improve to:

- Validate `manifest.json` shape (required fields, value formats) and report all errors at once.
- Validate that every event referenced by an agent's `subscribes`/`writes` has a schema in `events/`.
- Validate that view filenames match `^[a-z0-9-]+(-\[[a-z0-9-]+\])*\.jsx$`.
- Surface the specific solution path / file / line in every error message.

### sol-3 · Bundle integrity check before upload

`provider/publish-solution.js` should verify the produced zip can be unpacked and that each agent zip is valid before uploading to S3. Catches local corruption before it reaches the platform's `bundle-processor`.

### sol-4 · Multi-solution publish

`provider/publish-solution.js` accepts a single solution path. Add a flag to publish every immediate subdirectory that contains a `manifest.json`, in lexical order, so a provider can release several solutions in one CI step.

### sol-5 · CHANGELOG.md

Add a top-level changelog now that the repo has stabilised. Standard "Keep a Changelog" format. Track every release of the `todo` reference solution and any breaking changes to the bundler / agent runtime contract.
