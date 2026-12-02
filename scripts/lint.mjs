// A syntax check of the plugin's own PHP and JavaScript. The plugin has no build step, so this is its lint:
// every file we wrote must at least parse. Third-party folders are left alone.
import { readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawnSync } from 'node:child_process';

const SKIP = new Set(['node_modules', '.git', '.wp-test', 'test-results', 'playwright-report', 'plugin-update-checker', 'vendor']);
const files = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (['.php', '.js', '.mjs'].includes(extname(entry.name))) files.push(path);
  }
}

walk('.');

let failed = 0;
for (const file of files) {
  const php = extname(file) === '.php';
  const run = php
    ? spawnSync('php', ['-l', file], { encoding: 'utf8' })
    : spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (run.error || run.status !== 0) {
    failed += 1;
    console.error(`FAIL ${file}\n${run.error ? run.error.message : run.stdout + run.stderr}`);
  }
}

console.log(`Checked ${files.length} files, ${failed} with problems.`);
process.exit(failed ? 1 : 0);
