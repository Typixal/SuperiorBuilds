// Rebuilds the finished site in public/: node tools/build.mjs
import {execFileSync, spawn} from 'node:child_process';
import {copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), site = path.join(root, 'public'), extra = path.join(root, 'ui/static');
// Without this, the public engine would name folders of this computer.
const cargoHome = process.env.CARGO_HOME ?? path.join(homedir(), '.cargo');
const sysroot = execFileSync('rustc', ['--print', 'sysroot'], {encoding: 'utf8'}).trim();
const RUSTFLAGS = `--remap-path-prefix=${sysroot}=rust --remap-path-prefix=${cargoHome}=cargo --remap-path-prefix=${root}=web`;
const cargo = (args, env = {}) => new Promise((done, failed) =>
  spawn('cargo', args, {cwd: root, stdio: 'inherit', env: {...process.env, ...env}}).on('error', failed).on('exit', code => code === 0 ? done() : failed(Error(`cargo ${args[0]} stopped with ${code}`))));

// The owner edits this file by hand, so it outlives a rebuild.
const settings = path.join(site, 'settings.json');
const chosen = existsSync(settings) ? readFileSync(settings) : '{\n  "hideGuideBuilds": false\n}\n';
if (existsSync(site)) rmSync(site, {recursive: true});
mkdirSync(site);
writeFileSync(settings, chosen);
// Separate folders, so that the two do not wait for each other.
await Promise.all([
  cargo(['build', '--profile', 'web', '--lib', '--target', 'wasm32-unknown-unknown', '--target-dir', 'target/web'], {RUSTFLAGS}),
  cargo(['run', '--release', '--bin', 'site', '--', site]),
]);
copyFileSync(path.join(root, 'target/web/wasm32-unknown-unknown/web/superior_builds.wasm'), path.join(site, 'engine.wasm'));
if (existsSync(extra)) cpSync(extra, site, {recursive: true});
console.log('The site is ready in public/');
