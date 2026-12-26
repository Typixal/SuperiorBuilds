// The pictures of items, spells and passives. The site keeps them in packs of 256, written by src/bin/site.rs.
const PACK = 256, packs = new Map(), ready = new Map();

/** The pictures of a pack as addresses for an img. */
export function unpack(buffer) {
  const at = new DataView(buffer), count = Math.min(PACK, buffer.byteLength >> 2), out = [];
  // Every pack but the last is full. In the last one the first end tells nothing about the count, so the total does.
  let n = count;
  while (n && n * 4 + at.getUint32((n - 1) * 4, true) !== buffer.byteLength) n--;
  for (let i = 0, from = 0; i < n; i++) {
    const end = at.getUint32(i * 4, true);
    out.push('data:image/png;base64,' + btoa(String.fromCharCode(...new Uint8Array(buffer, n * 4 + from, end - from))));
    from = end;
  }
  return out;
}
function load(n) {
  if (!packs.has(n)) packs.set(n, fetch(`/pictures/${n}.bin`).then(async r => {
    if (!r.ok) throw Error(r.status);
    unpack(await r.arrayBuffer()).forEach((src, i) => ready.set(n * PACK + i, src));
  }).catch(() => packs.delete(n)));
  return packs.get(n);
}
let watch;
/** Gives `img` its picture: at once if its pack is here, otherwise when it comes into view. */
export function picture(img, n) {
  if (ready.has(n)) return (img.src = ready.get(n));
  watch ??= new IntersectionObserver(seen => {
    for (const {isIntersecting, target} of seen) if (isIntersecting) {
      watch.unobserve(target);
      const n = +target.dataset.pic;
      load((n / PACK) | 0).then(() => { if (ready.has(n)) target.src = ready.get(n); });
    }
  }, {rootMargin: '200px'});
  img.dataset.pic = n;
  watch.observe(img);
}
