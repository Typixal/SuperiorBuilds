// Starts Vitest. On Windows it finds no tests when the drive letter of the folder is in lower case, as in some terminals.
import {spawnSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import path from 'node:path';

const web = realpathSync.native(path.resolve(import.meta.dirname, '..'));
const {status} = spawnSync(process.execPath, [path.join(web, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], {cwd: web, stdio: 'inherit'});
process.exit(status ?? 1);
