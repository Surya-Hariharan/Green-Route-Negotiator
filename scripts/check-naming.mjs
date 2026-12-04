// Enforces the file and directory names described in docs/development.md#naming-conventions.
import { readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['__pycache__', 'node_modules']);

const PASCAL = /^[A-Z][A-Za-z0-9]*\.tsx$/;
const CAMEL = /^[a-z][A-Za-z0-9]*(\.test)?\.ts$/;
const KEBAB_DIR = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const typescript = {
  dir: KEBAB_DIR,
  files: [PASCAL, CAMEL, /^main\.tsx$/, /^vite-env\.d\.ts$/, /^[a-z][a-z0-9-]*\.css$/],
};
const python = { dir: /^[a-z][a-z0-9_]*$/, files: [/^(__init__|[a-z][a-z0-9_]*)\.py$/] };
// Application code also carries its seed data and the Alembic template.
const application = { ...python, files: [...python.files, /^[a-z][a-z0-9_]*\.json$/, /^script\.py\.mako$/] };

const RULES = {
  'backend/app': application,
  'backend/tests': python,
  'frontend/src': typescript,
  'mobile/src': typescript,
  docs: { dir: KEBAB_DIR, files: [/^(README|[a-z][a-z0-9-]*)\.md$/] },
  scripts: { dir: KEBAB_DIR, files: [/^[a-z][a-z0-9-]*\.mjs$/] },
};

const problems = [];

function walk(path, rule) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const child = join(path, entry.name);
    const shown = relative(root, child).replaceAll('\\', '/');
    if (entry.isDirectory()) {
      if (!rule.dir.test(entry.name)) problems.push(`${shown}/  (directory name)`);
      walk(child, rule);
    } else if (!rule.files.some((pattern) => pattern.test(entry.name))) {
      problems.push(shown);
    }
  }
}

for (const [folder, rule] of Object.entries(RULES)) walk(join(root, folder), rule);

if (problems.length) {
  console.error(`Names that break the convention:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('Naming conventions: OK');
