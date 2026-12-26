// Runs the engine: the same Rust code as in the desktop app, compiled for browsers.
import {call} from './engine.js';

let module, engine;
const fail = error => ({status: 500, text: JSON.stringify({error})});

async function load() {
  if (!module) {
    const file = await fetch('/engine.wasm');
    if (!file.ok) throw Error(`status ${file.status}`);
    module = await WebAssembly.compile(await file.arrayBuffer());
  }
  return (await WebAssembly.instantiate(module, {})).exports;
}
async function answer({method, path, body}) {
  try {
    engine ??= load();
    await engine;
  } catch (e) {
    engine = null;
    return fail(`The damage engine could not be loaded (${e.message}). Check your connection and try again.`);
  }
  try {
    return call(await engine, method, path, body);
  } catch {
    // Its memory may be damaged now, so the next request gets a fresh engine.
    engine = null;
    return fail('The damage engine stopped on this build. Undo the last change and try again.');
  }
}
self.onmessage = async ({data}) => self.postMessage({id: data.id, ...await answer(data)});
