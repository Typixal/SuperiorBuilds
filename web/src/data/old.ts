// Where the addresses of the old site lead. It kept its page behind a "#", such as /#/pages/all-builds.html#gear, and its guides were also files.
import {isHidden} from './hidden';

const classPage = (id: string) => isHidden(id) ? '/classes' : `/classes/${id}`;

const TABS: Record<string, string> = {
  builds: '/classes', pairs: '/builds?kind=pair', start: '/guides/how-builds-work', curses: '/guides/seven-curses', tree: '/guides/passive-tree',
  gear: '/database/items', spells: '/database/spells', mats: '/database/materials', terms: '/glossary',
};
/** The parts of the damage guides, by their old names. */
const PARTS: Record<string, Record<string, string>> = {
  'max-damage': {
    answer: 'the-answer', beam: 'build-1-endless-greater-lightning-beam', slam: 'build-2-worldeater-hammerfall', execute: 'add-on-ragnarök-execute', beams: 'all-greater-beams', other: 'other-damage-sources',
  },
  'max-spell': {why: 'why-blood-wins', classes: 'four-classes', passives: 'passive-tree', gear: 'gear', rotation: 'rotation', stages: 'progression'},
};
const COMMANDS: Record<string, string> = {
  start: 'do-this-first', skills: 'skills-and-classes', gear: 'weapons-armor-and-gems', spells: 'spells-and-mana', reset: 'between-attempts', damage: 'measure-damage',
  boss: 'bosses-and-difficulty', save: 'save-a-build-and-swap-back', move: 'getting-around', stats: 'read-and-change-your-stats', avoid: 'commands-to-avoid',
};

function pageOf(file: string, part: string): string | null {
  if (file === 'all-builds') {
    const [tab = '', id] = part.split('/');
    return tab === 'builds' && id ? classPage(id) : TABS[tab] ?? '/classes';
  }
  if (file === 'commands') return COMMANDS[part] ? `/commands?group=${COMMANDS[part]}` : '/commands';
  if (!PARTS[file]) return null;
  return `/guides/${file}${PARTS[file][part] ? `#${PARTS[file][part]}` : ''}`;
}

/** The page of today for an address of the old site, or null for any other address. A guide build comes as "guide:beam-epic", because the settings can hide it. */
export function newAddress(path: string, hash: string): string | null {
  let url = path + hash;
  if (path === '/') {
    url = hash.slice(1);
    try { url = decodeURIComponent(url); } catch { /* a lone % stays as it is */ }
    if (url.startsWith('search:')) return `/search?${new URLSearchParams({q: url.slice(7)})}`;
    if (url === '/builder') return '/build/start';
    if (url === '/api/builder/combos') return '/builds';
    const [, kind, name] = url.match(/^\/api\/(table|builder\/guide)\/([\w-]+)$/) ?? [];
    if (kind) return kind === 'table' ? `/database/${name}` : `guide:${name}`;
  }
  const [, file, part = ''] = url.match(/^\/pages\/([\w-]+)\.html(?:#(.*))?$/) ?? [];
  if (file) return pageOf(file, part);
  const [codex, id] = url.match(/^\/codex(?:\/(?:index\.html)?)?(?:#(.*))?$/) ?? [];
  if (!codex) return null;
  return !id || id === 'all' ? '/classes' : id === 'combos' ? '/guides/combos' : id === 'builds' ? '/guides/codex-builds' : classPage(id);
}
