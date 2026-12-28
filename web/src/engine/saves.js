// Saved builds. Each has its own entry in the browser, so two open tabs cannot overwrite each other's builds.
const BUILD = 'build:', DAMAGED = 'damaged:';
const GONE = 'That build is no longer there.';
const isBuild = b => b !== null && typeof b === 'object' && Array.isArray(b.classes);
export const newId = () => Date.now().toString(16) + Math.random().toString(16).slice(2, 8);
const same = (a, b) => JSON.stringify({...a, id: ''}) === JSON.stringify({...b, id: ''});

export function saves(storage) {
  let message = null;
  const keys = () => Array.from({length: storage.length}, (_, n) => storage.key(n)).filter(k => k.startsWith(BUILD));

  /** Moves an entry that cannot be read out of the way. It is kept and never overwritten. */
  function setAside(id) {
    const text = storage.getItem(BUILD + id);
    if (text === null) return;
    storage.removeItem(BUILD + id);
    try {
      storage.setItem(`${DAMAGED}${id}:${newId()}`, text);
    } catch {
      storage.setItem(BUILD + id, text);
    }
    message = 'A saved build could not be read. It was set aside in this browser’s storage.';
  }
  function read(id) {
    try {
      const entry = JSON.parse(storage.getItem(BUILD + id));
      if (isBuild(entry?.build)) return {at: Number(entry.at) || 0, build: {...entry.build, id}};
    } catch {}
    return null;
  }
  function write(build, at = Date.now()) {
    try {
      storage.setItem(BUILD + build.id, JSON.stringify({at, build}));
    } catch {
      throw Error('The browser has no room for this build. Download a backup, then delete builds you no longer need.');
    }
    return build;
  }
  /** Newest first. */
  function list() {
    const all = [];
    for (const key of keys()) {
      const id = key.slice(BUILD.length), entry = read(id);
      if (entry) all.push(entry);
      else setAside(id);
    }
    return all.sort((a, b) => b.at - a.at).map(e => e.build);
  }
  const get = id => {
    const entry = read(id);
    if (!entry) throw Error(GONE);
    return entry.build;
  };
  return {
    list, get, setAside,
    message: () => message,
    save: build => write({...build, id: build.id || newId()}),
    copy: id => {
      const build = get(id);
      return write({...build, id: newId(), name: build.name + ' (copy)'});
    },
    /** Nothing else changes, so the build also keeps its place in the list. */
    rename: (id, name) => {
      const entry = read(id);
      if (!entry) throw Error(GONE);
      return write({...entry.build, name}, entry.at);
    },
    remove: id => {
      if (storage.getItem(BUILD + id) === null) throw Error(GONE);
      storage.removeItem(BUILD + id);
    },
    /** The same layout as the desktop app's builds.json. */
    backup: () => JSON.stringify({version: 1, builds: list()}),
    /** Adds builds without replacing any. Returns how many were new and how many were there already. */
    add: builds => {
      const mine = list(), now = Date.now();
      let added = 0, known = 0;
      // The first in the file is the newest, so it also gets the latest time here.
      builds.forEach((b, n) => {
        if (mine.some(m => same(m, b))) return void known++;
        const taken = !b.id || storage.getItem(BUILD + b.id) !== null;
        mine.push(write({...b, id: taken ? newId() : b.id}, now - n));
        added++;
      });
      return {added, known};
    },
  };
}

/** The builds in a backup file or in the desktop app's builds.json. */
export function readBackup(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {}
  if (!Array.isArray(file?.builds)) throw Error('That is not a backup of builds. Choose a file you downloaded here, or builds.json from the desktop app.');
  return file.builds;
}
