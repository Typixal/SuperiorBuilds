// Shows web/dist in a browser the way Vercel serves it, after `npm run build` in web/: node tools/preview.mjs [port]
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {brotliCompressSync, constants} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), config = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8')), site = path.join(root, config.outputDirectory);
const TYPES = {html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', wasm: 'application/wasm', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8'};
const port = Number(process.argv[2] ?? 8123), packed = new Map(), matches = (source, url) => new RegExp(`^${source}$`).test(url);

async function find(name) {
  const file = path.join(site, name);
  if (!file.startsWith(site + path.sep)) throw Error('outside');
  return {file, body: await readFile(file)};
}

createServer(async (request, response) => {
  try {
    const url = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    for (const {source, headers} of config.headers) if (matches(source, url)) for (const {key, value} of headers) response.setHeader(key, value);
    // A file comes first. Any other address is a page, and all pages are one file.
    let {file, body} = await find(url).catch(error => {
      const page = config.rewrites.find(r => matches(r.source, url));
      if (!page) throw error;
      return find(page.destination);
    });
    const type = TYPES[path.extname(file).slice(1)];
    if (type && !type.startsWith('font') && /\bbr\b/.test(request.headers['accept-encoding'] ?? '')) {
      const key = file + body.length;
      if (!packed.has(key)) packed.set(key, brotliCompressSync(body, {params: {[constants.BROTLI_PARAM_QUALITY]: 5}}));
      body = packed.get(key);
      response.setHeader('Content-Encoding', 'br');
    }
    response.writeHead(200, {'Content-Type': type ?? 'application/octet-stream'}).end(body);
  } catch {
    response.writeHead(404, {'Content-Type': 'text/plain'}).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
