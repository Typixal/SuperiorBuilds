import {GUIDES} from '../data/guides';
import type {Files, SearchRow, SearchType, Settings} from '../data/load';
import {fold, guideShown, pageShown} from '../engine/logic.js';

export type HitType = SearchType | 'guides';
export type Hit = {type: HitType; name: string; sub: string; icon: number | null; to: string};

/** Every kind, in the order of the filters, with its name for many and for one. */
export const TYPES: Record<HitType, [many: string, one: string]> = {
  items: ['Items', 'Item'],
  spells: ['Spells', 'Spell'],
  skills: ['Skills', 'Skill'],
  passives: ['Passives', 'Passive'],
  classes: ['Classes', 'Class'],
  builds: ['Builds', 'Build'],
  gems: ['Gems', 'Gem'],
  affixes: ['Affixes', 'Affix'],
  enchantments: ['Enchantments', 'Enchantment'],
  materials: ['Materials', 'Material'],
  guides: ['Guides', 'Guide'],
  commands: ['Commands', 'Command'],
  terms: ['Terms', 'Term'],
};

const query = (values: Record<string, string>) => `?${new URLSearchParams(values)}`;
function address(type: HitType, key: string): string {
  switch (type) {
    case 'classes': case 'builds': case 'guides': return `/${type}/${key}`;
    case 'commands': return `/commands${query({q: key})}`;
    case 'terms': return `/glossary${query({q: key})}`;
    default: return `/database/${type}${query({item: key})}`;
  }
}

/** Only letters and digits, with one space between words. "Dead Man's Dance" is also found as "dead mans dance". */
const plain = (text: string) => fold(text).replace(/'/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Makes the search over the list and the guides, without what the settings hide. */
export function matcher(rows: Files['search'], settings: Settings | null): (query: string) => Hit[] {
  const all: [HitType, SearchRow[]][] = Object.keys(TYPES).map(key => {
    const type = key as HitType;
    if (type === 'guides') return [type, GUIDES.filter(g => pageShown(settings, `/pages/${g.name}.html`)).map(g => [g.title, 'Guide', null, g.name])];
    return [type, rows[type].filter(([, , , , guide]) => !guide || guideShown(settings, guide))];
  });
  const entries = all.flatMap(([type, list]) => list.map(([name, sub, icon, key]) => ({
    hit: {type, name, sub, icon, to: address(type, key)} satisfies Hit,
    name: ` ${plain(name)}`, below: plain(`${sub} ${TYPES[type][0]}`),
  })));
  return text => {
    const whole = plain(text), words = whole.split(' ').filter(Boolean);
    if (!words.length) return [];
    /** The lower the better: the start of the name, the start of a word in it, inside a word, and last the line below the name. */
    const rank = ({name, below}: {name: string; below: string}) => {
      if (name === ` ${whole}`) return 0;
      let sum = 0;
      for (const word of words) sum += name.startsWith(` ${word}`) ? 1 : name.includes(` ${word}`) ? 2 : name.includes(word) ? 4 : below.includes(word) ? 7 : Infinity;
      return sum;
    };
    return entries.map(entry => ({hit: entry.hit, rank: rank(entry)})).filter(x => x.rank < Infinity)
      .sort((a, b) => a.rank - b.rank || a.hit.name.length - b.hit.name.length || a.hit.name.localeCompare(b.hit.name)).map(x => x.hit);
  };
}
