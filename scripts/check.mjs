// Runs every check CI runs. Usage: node scripts/check.mjs
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const windows = process.platform === 'win32';
const venv = join(root, 'backend', '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
const python = existsSync(venv) ? `"${venv}"` : 'python';

const STEPS = [
  ['.', 'node scripts/check-naming.mjs'],
  ['backend', `${python} -m ruff check app tests`],
  ['backend', `${python} -m pytest -q`],
  ['frontend', 'npm run lint'],
  ['frontend', 'npm test'],
  ['frontend', 'npm run build'],
  ['mobile', 'npm run typecheck'],
];

const failed = STEPS.filter(([folder, command]) => {
  console.log(`\n== ${folder}: ${command.replace(python, 'python')}`);
  return spawnSync(command, { cwd: join(root, folder), stdio: 'inherit', shell: true }).status !== 0;
});

if (failed.length) {
  console.error(`\n${failed.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll checks passed.');
