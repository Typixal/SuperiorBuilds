// Rebuilds the engine and the pictures in web/public/: node tools/build.mjs. Then run `npm run data` in web/.
// It only writes these files. The others there, such as settings.json, are edited by hand or written by site-data.mjs.
import {execFileSync, spawn} from 'node:child_process';
import {copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), site = path.join(root, 'web/public');
// Keeps local folder names out of the engine.
const cargoHome = process.env.CARGO_HOME ?? path.join(homedir(), '.cargo');
const sysroot = execFileSync('rustc', ['--print', 'sysroot'], {encoding: 'utf8'}).trim();
const RUSTFLAGS = `--remap-path-prefix=${sysroot}=rust --remap-path-prefix=${cargoHome}=cargo --remap-path-prefix=${root}=web`;
const cargo = (args, env = {}) => new Promise((done, failed) =>
  spawn('cargo', args, {cwd: root, stdio: 'inherit', env: {...process.env, ...env}}).on('error', failed).on('exit', code => code === 0 ? done() : failed(Error(`cargo ${args[0]} stopped with ${code}`))));

// Separate folders, so that the two do not wait for each other.
await Promise.all([
  cargo(['build', '--profile', 'web', '--lib', '--target', 'wasm32-unknown-unknown', '--target-dir', 'target/web'], {RUSTFLAGS}),
  cargo(['run', '--release', '--bin', 'site', '--', path.join(site, 'pictures')]),
]);
copyFileSync(path.join(root, 'target/web/wasm32-unknown-unknown/web/superior_builds.wasm'), path.join(site, 'engine.wasm'));
console.log('The engine and the pictures are ready in web/public/');
