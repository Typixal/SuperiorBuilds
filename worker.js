// Cloudflare runs this only for addresses without a file. Pages all get index.html, but a missing file has to be a 404:
// otherwise the browser would keep the page in its place. vercel.json says the same for Vercel.
export default {
  async fetch(request, env) {
    if (/^\/(assets|data|pictures)\//.test(new URL(request.url).pathname)) return new Response('Not found', {status: 404});
    return env.ASSETS.fetch(request);
  },
};
