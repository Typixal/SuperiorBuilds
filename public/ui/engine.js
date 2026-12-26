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

const failed = error => ({status: 0, text: JSON.stringify({error})});
/** Sends requests to the worker that `open` makes. One that works longer than `limit` ms is stopped, and the others go to a fresh worker. */
export function asker(open, limit = 30000) {
  let worker, timer, last = 0;
  const waiting = new Map();
  function start() {
    if (worker) return;
    worker = open();
    worker.onmessage = ({data}) => {
      clearTimeout(timer);
      if (data.began) return void (timer = setTimeout(stop, limit, data.id));
      waiting.get(data.id)?.done(data);
      waiting.delete(data.id);
    };
    worker.onerror = () => {
      clearTimeout(timer);
      worker = null;
      for (const {done} of waiting.values()) done(failed('The damage engine could not start. Reload the page to try again.'));
      waiting.clear();
    };
  }
  function stop(id) {
    worker.terminate();
    worker = null;
    waiting.get(id)?.done(failed('The damage engine took too long and was stopped. Undo the last change and try again.'));
    waiting.delete(id);
    if (!waiting.size) return;
    start();
    for (const {message} of waiting.values()) worker.postMessage(message);
  }
  async function ask(method, path, body) {
    start();
    const message = {id: ++last, method, path, body: body === undefined ? '' : JSON.stringify(body)};
    const {status, text} = await new Promise(done => {
      waiting.set(message.id, {message, done});
      worker.postMessage(message);
    });
    const answer = JSON.parse(text);
    if (status !== 200) throw Error(answer.error ?? `The engine answered with ${status}.`);
    return answer;
  }
  return {start, ask};
}
export const {start, ask} = asker(() => new Worker('/ui/worker.js', {type: 'module'}));
