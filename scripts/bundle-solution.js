'use strict';

/**
 * scripts/bundle-solution.js
 *
 * Bundles a solution directory into a self-contained zip ready to upload to
 * the Ticked platform control plane API.
 *
 * Auto-discovers everything from the solution folder structure:
 *   entities/{name}/1.json        → entity type  ({providerId}.{namespace}.{name} / 1)
 *   events/{name}/1.json          → event type   ({providerId}.{namespace}.{name} / 1)
 *   agents/{name}/index.js        → agent Lambda source
 *   agents/{name}/manifest.json   → agent metadata (subscribes, writes)
 *   views/{name}.js               → view template
 *
 * Bundle zip contents:
 *   manifest.json                  (augmented with eventTypes/entityTypes/agents/views arrays)
 *   schemas/events/{type}.json
 *   schemas/entities/{type}.json
 *   agents/{name}.zip              (index.js + platform agent.js injected by this script)
 *   views/{name}.js
 *
 * Usage:
 *   node scripts/bundle-solution.js <solution-dir> [--out <output-dir>]
 *
 * Examples:
 *   node scripts/bundle-solution.js ../ticked-solutions/todo
 *   node scripts/bundle-solution.js /absolute/path/to/my-solution
 *   node scripts/bundle-solution.js ../ticked-solutions/todo --out /tmp/bundles
 */

const path = require('path');
const fs   = require('fs');
const AdmZip = require('adm-zip');
const { compileView } = require('./compile-view');

// ── CLI args ─────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
if (!args.length || args[0].startsWith('--')) {
  console.error('Usage: node scripts/bundle-solution.js <solution-dir> [--out <dir>]');
  process.exit(1);
}

// Resolve solution dir from CWD (supports relative and absolute paths)
const SOLUTION_DIR = path.resolve(args[0]);
const outIdx       = args.indexOf('--out');
const OUT_DIR      = outIdx !== -1 ? path.resolve(args[outIdx + 1]) : path.join(SOLUTION_DIR, 'dist');

// ── load manifest ─────────────────────────────────────────────────────────────

const manifestPath = path.join(SOLUTION_DIR, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`No manifest.json found in ${SOLUTION_DIR}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const { namespace, name, version, providerId } = manifest;
const solutionId = namespace || name;

if (!providerId) {
  console.error(`manifest.json must declare a providerId (e.g. "ticked")`);
  process.exit(1);
}
if (!namespace) {
  console.error(`manifest.json must declare a namespace (e.g. "todo")`);
  process.exit(1);
}

// Type prefix for all events and entities in this bundle.
// Format: {providerId}.{namespace}.{name} — globally unique per provider.
const typePrefix = `${providerId}.${namespace}`;

console.log(`Bundling ${solutionId} v${version} from ${SOLUTION_DIR}`);
console.log(`Type prefix: ${typePrefix}\n`);
fs.mkdirSync(OUT_DIR, { recursive: true });

// ── discover entities ─────────────────────────────────────────────────────────

const entityTypes = [];
const entitiesDir = path.join(SOLUTION_DIR, 'entities');
if (fs.existsSync(entitiesDir)) {
  for (const entry of fs.readdirSync(entitiesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const schemaPath = path.join(entitiesDir, entry.name, '1.json');
    if (!fs.existsSync(schemaPath)) continue;
    const typeName = `${typePrefix}.${entry.name}`;
    entityTypes.push({
      type: typeName,
      version: '1',
      schemaFile: `schemas/entities/${typeName}.json`,
      sourcePath: schemaPath,
    });
    console.log(`  Entity: ${typeName}`);
  }
}

// ── discover events ───────────────────────────────────────────────────────────

const eventTypes = [];
const eventsDir = path.join(SOLUTION_DIR, 'events');
if (fs.existsSync(eventsDir)) {
  for (const entry of fs.readdirSync(eventsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const schemaPath = path.join(eventsDir, entry.name, '1.json');
    if (!fs.existsSync(schemaPath)) continue;
    const typeName = `${typePrefix}.${entry.name}`;
    eventTypes.push({
      type: typeName,
      version: '1',
      schemaFile: `schemas/events/${typeName}.json`,
      sourcePath: schemaPath,
    });
    console.log(`  Event: ${typeName}`);
  }
}

// ── discover and zip agents ───────────────────────────────────────────────────

const agents = [];
const agentsDir = path.join(SOLUTION_DIR, 'agents');
const agentLibSrc = path.join(__dirname, '../agent/index.js');

if (fs.existsSync(agentsDir)) {
  for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const agentDir = path.join(agentsDir, entry.name);
    const handlerPath = path.join(agentDir, 'index.js');
    const agentManifestPath = path.join(agentDir, 'manifest.json');

    if (!fs.existsSync(handlerPath)) {
      console.warn(`  Skipping agent ${entry.name}: no index.js found`);
      continue;
    }

    const agentManifest = fs.existsSync(agentManifestPath)
      ? JSON.parse(fs.readFileSync(agentManifestPath, 'utf8'))
      : {};

    // Bundle index.js + real platform agent SDK as `ticked-agent-sdk.js`.
    // index.js requires('./ticked-agent-sdk') — the library is injected here
    // at bundle time. The Lambda entry point is index.handler.
    const agentZip = new AdmZip();
    agentZip.addLocalFile(handlerPath, '');
    if (fs.existsSync(agentManifestPath)) {
      agentZip.addLocalFile(agentManifestPath, '');
    }
    if (fs.existsSync(agentLibSrc)) {
      agentZip.addFile('ticked-agent-sdk.js', fs.readFileSync(agentLibSrc));
    } else {
      console.warn(`  Warning: agent library not found at ${agentLibSrc} — agents will not work at runtime`);
    }

    const agentZipName = `${entry.name}.zip`;
    const agentZipPath = path.join(OUT_DIR, agentZipName);
    agentZip.writeZip(agentZipPath);

    agents.push({
      name: entry.name,
      version,
      eventTypes: agentManifest.subscribes || [],
      writes: agentManifest.writes || [],
      codeFile: `agents/${agentZipName}`,
      agentZipPath,
    });

    console.log(`  Agent: ${entry.name} (${fs.statSync(agentZipPath).size} bytes)`);
  }
}

// ── discover and compile views ────────────────────────────────────────────────

const views = [];
const viewsDir = path.join(SOLUTION_DIR, 'views');
if (fs.existsSync(viewsDir)) {
  for (const file of fs.readdirSync(viewsDir)) {
    if (!file.endsWith('.jsx') && !file.endsWith('.js')) continue;
    const viewName = file.replace(/\.jsx?$/, '');
    const sourcePath = path.join(viewsDir, file);
    const source = fs.readFileSync(sourcePath, 'utf8');
    const compiled = compileView(source, file);
    // Store compiled view as .js in the bundle (runtime-ready function body)
    const compiledFile = `views/${viewName}.js`;
    views.push({ name: viewName, file: compiledFile, compiledSource: compiled });
    console.log(`  View: ${viewName} (compiled from ${file})`);
  }
}

// ── assemble bundle zip ───────────────────────────────────────────────────────

const bundleManifest = {
  ...manifest,
  eventTypes:  eventTypes.map(({ type, version: v, schemaFile }) => ({ type, version: v, schemaFile })),
  entityTypes: entityTypes.map(({ type, version: v, schemaFile }) => ({ type, version: v, schemaFile })),
  agents:      agents.map(({ name: n, version: v, eventTypes: et, writes: w, codeFile }) => ({ name: n, version: v, eventTypes: et, writes: w, codeFile })),
  views:       views.map(({ name: n, file }) => ({ name: n, file })),
};

const bundleZip = new AdmZip();
bundleZip.addFile('manifest.json', Buffer.from(JSON.stringify(bundleManifest, null, 2)));

for (const et of eventTypes)  bundleZip.addFile(et.schemaFile,  fs.readFileSync(et.sourcePath));
for (const ent of entityTypes) bundleZip.addFile(ent.schemaFile, fs.readFileSync(ent.sourcePath));
for (const agent of agents)   bundleZip.addLocalFile(agent.agentZipPath, 'agents');
for (const view of views)     bundleZip.addFile(view.file, Buffer.from(view.compiledSource, 'utf8'));

const bundleName = `${solutionId}-${version}.zip`;
const bundlePath = path.join(OUT_DIR, bundleName);
bundleZip.writeZip(bundlePath);

// Clean up intermediate agent zips
for (const agent of agents) fs.unlinkSync(agent.agentZipPath);

console.log(`\nBundle: ${bundlePath} (${fs.statSync(bundlePath).size} bytes)`);
