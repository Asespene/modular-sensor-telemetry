#!/usr/bin/env node
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PREVIEWS_DIR = path.join(ROOT, '.agents', 'ui', 'previews');

function parseArgs(argv) {
  const args = { route: '/dev/overview', name: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--route' && argv[i + 1]) args.route = argv[++i];
    if (argv[i] === '--name' && argv[i + 1]) args.name = argv[++i];
  }
  if (!args.name) {
    args.name = args.route.replace(/^\/+/, '').replace(/^dev\//, '').replace(/[^a-z0-9-]+/gi, '-') || 'overview';
  }
  return args;
}

function findChrome() {
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      return execFileSync('which', [bin], { encoding: 'utf8' }).trim();
    } catch {
      // continue
    }
  }
  throw new Error('No Chrome/Chromium binary found in PATH.');
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const { route, name } = parseArgs(process.argv.slice(2));
  const chrome = findChrome();
  fs.mkdirSync(PREVIEWS_DIR, { recursive: true });

  const port = 4179;
  const baseUrl = `http://127.0.0.1:${port}`;
  const targetUrl = `${baseUrl}${route.startsWith('/') ? route : `/${route}`}`;

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: path.join(ROOT, 'frontend'),
    stdio: 'ignore',
  });

  try {
    await waitForServer(baseUrl);

    const viewports = [
      { label: 'desktop', size: '1280,800' },
      { label: 'mobile', size: '360,800' },
    ];

    for (const vp of viewports) {
      const outPath = path.join(PREVIEWS_DIR, `${name}-${vp.label}.png`);
      execFileSync(
        chrome,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--user-data-dir=/tmp/telemetry-preview-chrome',
          '--hide-scrollbars',
          `--window-size=${vp.size}`,
          '--virtual-time-budget=2000',
          `--screenshot=${outPath}`,
          targetUrl,
        ],
        {
          stdio: 'pipe',
          env: {
            ...process.env,
            XDG_CONFIG_HOME: '/tmp/telemetry-chrome-cfg',
            XDG_CACHE_HOME: '/tmp/telemetry-chrome-cache',
          },
        },
      );
      console.log(`Saved ${path.relative(ROOT, outPath)} (${vp.size})`);
    }
  } finally {
    vite.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
