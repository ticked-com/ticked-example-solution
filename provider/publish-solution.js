#!/usr/bin/env node
'use strict';

/**
 * provider/publish-solution.js
 *
 * Bundles a solution directory and publishes it to the Ticked platform.
 *
 * Steps performed:
 *   1. Bundle the solution directory using scripts/bundle-solution.js
 *   2. Upload the resulting zip to the platform S3 bundles bucket
 *   3. POST to /api/control/applications to trigger processing
 *
 * Usage:
 *   node provider/publish-solution.js <solution-dir> --token <id-token>
 *
 *   solution-dir   Path to the solution directory (absolute, or relative to CWD).
 *                  Example: ../ticked-solutions/todo
 *   --token        Cognito ID token (copy from the web app). May also be set as PROVIDER_TOKEN env var.
 *
 * Config (env vars or provider/.env):
 *   AWS_REGION       AWS region (default: us-east-1)
 *   AWS_ACCOUNT_ID   AWS account ID (used to construct bundles bucket name)
 *   TICKED_API_URL   Base URL of the Ticked platform (e.g. https://ticked.com)
 *   PROVIDER_TOKEN   Cognito ID token — copy from the web app (Settings → Developer → Copy API Token)
 *
 * Examples:
 *   node provider/publish-solution.js ../ticked-solutions/todo --token eyJ...
 *   node provider/publish-solution.js ../ticked-solutions/todo   # token read from .env
 */

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

// Load provider/.env if present
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const [key, ...rest] = line.split('=');
    if (key && rest.length && !process.env[key.trim()]) {
      process.env[key.trim()] = rest.join('=').trim();
    }
  }
}

// ── parse args ────────────────────────────────────────────────────────────────

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : null;
}

const solutionArg = process.argv[2];
if (!solutionArg || solutionArg.startsWith('--')) {
  console.error('Usage: node provider/publish-solution.js <solution-dir> --token <id-token>');
  process.exit(1);
}

const token      = getArg('--token') || process.env.PROVIDER_TOKEN;
const region     = process.env.AWS_REGION || 'us-east-1';
const accountId  = process.env.AWS_ACCOUNT_ID;
const apiUrl     = process.env.TICKED_API_URL;

if (!token) {
  console.error('Error: --token or PROVIDER_TOKEN is required.');
  process.exit(1);
}

if (!accountId) {
  console.error('Error: AWS_ACCOUNT_ID is required. Set it in provider/.env');
  process.exit(1);
}

if (!apiUrl) {
  console.error('Error: TICKED_API_URL is required (e.g. https://ticked.com). Set it in provider/.env');
  process.exit(1);
}

// ── resolve paths ─────────────────────────────────────────────────────────────

// Solution dir is resolved from CWD so both absolute and relative paths work
const SOLUTION_DIR  = path.resolve(solutionArg);
const BUNDLE_SCRIPT = path.join(__dirname, '../scripts/bundle-solution.js');

if (!fs.existsSync(SOLUTION_DIR)) {
  console.error(`Solution directory not found: ${SOLUTION_DIR}`);
  process.exit(1);
}

const manifestPath = path.join(SOLUTION_DIR, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`No manifest.json found in ${SOLUTION_DIR}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const { namespace, name, version } = manifest;
const solutionId = namespace || name;
const bundleName = `${solutionId}-${version}.zip`;
const bundlePath = path.join(SOLUTION_DIR, 'dist', bundleName);

// ── step 1: bundle ────────────────────────────────────────────────────────────

async function main() {
  console.log('=== Step 1: Bundle solution ===');
  execSync(`node "${BUNDLE_SCRIPT}" "${SOLUTION_DIR}"`, { stdio: 'inherit' });

  if (!fs.existsSync(bundlePath)) {
    console.error(`Bundle not found after bundling: ${bundlePath}`);
    process.exit(1);
  }

  // ── step 2: upload to S3 ───────────────────────────────────────────────────

  console.log('\n=== Step 2: Upload to S3 ===');

  const bucketName = `ticked-bundles-${accountId}-${region}`;
  const s3Key = `bundles/${bundleName}`;
  const s3Client = new S3Client({ region });

  console.log(`  Bucket: ${bucketName}`);
  console.log(`  Key:    ${s3Key}`);

  const zipBuffer = fs.readFileSync(bundlePath);
  await s3Client.send(new PutObjectCommand({
    Bucket: bucketName,
    Key: s3Key,
    Body: zipBuffer,
    ContentType: 'application/zip',
  }));

  console.log(`  Uploaded (${zipBuffer.length} bytes)`);

  // ── step 3: call control API ───────────────────────────────────────────────

  console.log('\n=== Step 3: Publish via control API ===');

  const controlUrl = `${apiUrl.replace(/\/$/, '')}/api/control/applications`;
  console.log(`  POST ${controlUrl}`);

  const response = await fetch(controlUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ s3Key, appNamespace: solutionId }),
  });

  const responseText = await response.text();
  let responseBody;
  try {
    responseBody = JSON.parse(responseText);
  } catch {
    responseBody = responseText;
  }

  if (!response.ok) {
    console.error(`\nControl API error (${response.status}):`);
    console.error(JSON.stringify(responseBody, null, 2));
    process.exit(1);
  }

  console.log(`\nPublished successfully (${response.status}):`);
  console.log(JSON.stringify(responseBody, null, 2));
  console.log(`\nSolution "${solutionId}" v${version} is now in the catalogue.`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});

