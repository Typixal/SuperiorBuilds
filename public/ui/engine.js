// Asks the engine, which runs in a worker so that long lists never freeze the page.

/** Sends one request to a loaded engine. `body` is text. */
export function call(engine, method, path, body = '') {
  const request = new TextEncoder().encode(`${method} ${path}\n${body}`);
  const at = engine.alloc(request.length);
  new Uint8Array(engine.memory.buffer, at, request.length).set(request);
  const answer = engine.handle(at, request.length);
  const [length, status] = new Uint32Array(engine.memory.buffer.slice(answer, answer + 8));
  const text = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, answer + 8, length));
  engine.free(answer, length + 8);
  return {status, text};
}

let worker, last = 0;
const waiting = new Map();

export function start() {
  if (worker) return;
  worker = new Worker('/ui/worker.js', {type: 'module'});
  worker.onmessage = ({data}) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    worker = null;
    for (const done of waiting.values()) done({status: 0, text: '{"error":"The damage engine could not start. Reload the page to try again."}'});
    waiting.clear();
  };
}
export async function ask(method, path, body) {
  start();
  const id = ++last;
  const {status, text} = await new Promise(done => {
    waiting.set(id, done);
    worker.postMessage({id, method, path, body: body === undefined ? '' : JSON.stringify(body)});
  });
  const answer = JSON.parse(text);
  if (status !== 200) throw Error(answer.error ?? `The engine answered with ${status}.`);
  return answer;
}
