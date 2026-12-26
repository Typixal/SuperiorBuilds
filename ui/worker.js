// Runs the engine, compiled from Rust.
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
async function answer({id, method, path, body}) {
  let using, ready;
  try {
    // Another request may have brought the engine down while this one waited.
    do ready = await (using = engine ??= load()); while (using !== engine);
  } catch (e) {
    if (using === engine) engine = null;
    return fail(`The damage engine could not be loaded (${e.message}). Check your connection and try again.`);
  }
  // From here to the answer nothing else runs, so the page can time it.
  self.postMessage({id, began: true});
  try {
    return call(ready, method, path, body);
  } catch {
    // Its memory may be damaged now, so the next request gets a fresh engine.
    engine = null;
    return fail('The damage engine stopped on this build. Undo the last change and try again.');
  }
}
self.onmessage = ({data}) => answer(data).then(r => self.postMessage({id: data.id, ...r}));
