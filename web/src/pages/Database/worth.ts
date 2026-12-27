// What an entry of the database would do in the open build, and how it gets there.
import type {EntryType} from '../../data/load';
import {addSlot} from '../../engine/logic.js';
import type {Build, Catalog, Item} from '../../engine/types';
import type {Ranking} from '../../state/useGains';
import {edited} from '../../state/edited';
import {choicesFor, placesOf, type Choice, type Gains} from '../Builder/choices';
import {isFilled} from '../Builder/gearViews';
import {pickChoices, PICKS, type PickKind} from '../Builder/picks';
import {gearIn, placeOf, plain, slotsOf, type Slot} from '../Builder/slots';

export type Worth = Choice & {
  /** The step of the Builder that shows it, and what that step gets to know. */
  to: string;
  state?: {class: string; skill: string};
  /** Names it while it is on trial, as that step does. */
  key: string;
  /** What else comes with it. */
  warning?: string;
};
/** One place for gear, with the items that belong there. */
type Spot = {slot: Slot; fits: (item: Item) => boolean; ranking: Ranking; /** The build does not have this place yet. */ missing?: string};

const isMain = ({category}: Item) => category === 'Weapon' || category === 'Tool', isShield = ({category}: Item) => category === 'Shield';
/** Ranks the same change for many ids. */
const eachOf = (id: string, ids: string[], put: (build: Build, id: string) => void): Ranking => ({id: `database ${id}`, builds: build => Object.fromEntries(ids.map(x => [x, edited(build, b => put(b, x))]))});

function spots(catalog: Catalog, build: Build): Spot[] {
  const [weapon, offhand, ...rest] = slotsOf(build) as [Slot, Slot, ...Slot[]], shields = catalog.items.filter(isShield), seen = new Set<string>();
  const kinds = [...new Set(catalog.items.flatMap(i => i.slots))].filter(kind => !build.curios.some(c => c.slot === kind));
  return [
    {slot: weapon, fits: isMain, ranking: placeOf(weapon)},
    // Ranking the whole offhand would take as long as all weapons.
    {slot: offhand, fits: isShield, ranking: eachOf('shields', shields.map(i => i.id), (b, id) => { b.offhand.item = id; b.offhand.parts = null; })},
    ...rest.flatMap((slot): Spot[] => {
      const [place] = placesOf(build, slot) as [Ranking], id = JSON.stringify(place);
      // Two empty rings are the same to a ring.
      if (seen.has(id)) return [];
      seen.add(id);
      return [{slot, fits: () => true, ranking: place}];
    }),
    ...kinds.map((kind): Spot => {
      const slot = slotsOf(edited(build, b => addSlot(b, kind))).find(s => s.kind === kind)!, ids = catalog.items.filter(i => i.slots.includes(kind)).map(i => i.id);
      return {slot, fits: () => true, missing: kind, ranking: eachOf(kind, ids, (b, id) => { addSlot(b, kind); gearIn(b, slot).item = id; })};
    }),
  ];
}
function itemWorth(catalog: Catalog, build: Build, gains?: Gains[]): Worth[] {
  const best = new Map<string, Worth & {empty: boolean}>(), worn = new Map(slotsOf(build).flatMap(slot => { const {item} = gearIn(build, slot); return item ? [[item, slot] as const] : []; }).reverse());
  spots(catalog, build).forEach(({slot, fits, missing}, n) => {
    const at = missing ? edited(build, b => addSlot(b, missing)) : build, empty = !isFilled(at, slot);
    for (const choice of choicesFor(catalog, at, slot, gains?.[n])) {
      if (!fits(choice.item!)) continue;
      const there = best.get(choice.id), here = worn.get(choice.id), more = (choice.gain ?? 0) - (there?.gain ?? 0);
      // In the place where it does most, and rather in an empty one than in place of something.
      if (there && (missing || more < 0 || (more === 0 && (there.empty || !empty)))) continue;
      const on = here ?? slot;
      best.set(choice.id, {
        ...choice, worn: !!here, empty, to: `/build/gear?slot=${on.key}`, key: `${on.key} item ${choice.id}`,
        ...(missing && {put: b => { addSlot(b, missing); choice.put(b); }, warning: `Your build has no ${plain(missing).toLowerCase()} slot yet. This adds one.`}),
      });
    }
  });
  return [...best.values()].map(({empty: _, ...worth}) => worth);
}

const RANK = 5;
/** Learns a skill at its highest rank, with its class if the build does not have it. */
function learn(build: Build, id: string) {
  const [classId, skill] = id.split('|') as [string, string];
  let pick = build.classes.find(c => c.id === classId);
  if (!pick) build.classes.push(pick = {id: classId, skills: {}, picks: [], mastery: []});
  pick.skills[skill] = RANK;
}
function skillWorth({classes}: Catalog, build: Build, gains?: Gains): Worth[] {
  return classes.flatMap(c => {
    const pick = build.classes.find(p => p.id === c.id);
    return c.skills.map((s): Worth => {
      const id = `${c.id}|${s.name}`, gain = gains?.[id], counted = gain !== undefined && Math.round(gain) !== 0;
      const needs = s.requires && !pick?.skills[s.requires], warning = [!pick && `Your build does not have ${c.name}. This adds the class too.`, needs && `${pick ? 'This skill' : 'It'} needs ${s.requires} first.`].filter(Boolean).join(' ');
      return {
        id, name: s.name, icon: s.icon, group: c.name, kind: s.kind, mod: '', note: '', worn: !!pick?.skills[s.name], put: b => learn(b, id),
        gain: counted ? gain : undefined, none: gain !== undefined && !counted ? 'Not counted' : undefined,
        to: '/build/skills', state: {class: c.id, skill: s.name}, key: `skill ${id}`, ...(warning && {warning}),
      };
    });
  });
}
/** The engine ranks a second one as well. In a list it would stand before what is new. */
const once = (choice: Choice): Choice => choice.worn && choice.gain !== undefined ? {...choice, gain: 0} : choice;
const pickWorth = (of: PickKind, catalog: Catalog, build: Build, gains?: Gains): Worth[] => pickChoices(of, catalog, build, gains).map(c => ({...once(c), to: `/build/${of}`, key: `${of} add ${c.id}`}));

/** What to rank for a kind. Empty for one that is not put into a build by itself. */
export function rankingsOf(type: EntryType, catalog: Catalog, build: Build): Ranking[] {
  if (type === 'items') return spots(catalog, build).map(s => s.ranking);
  if (type === 'skills') return [eachOf('skills', catalog.classes.flatMap(c => c.skills.map(s => `${c.id}|${s.name}`)), learn)];
  return type === 'passives' ? [PICKS.passives.place] : type === 'spells' || type === 'beams' ? [PICKS.spells.place] : [];
}
/** By id. `gains` are the answers to `rankingsOf`. */
export function worthOf(type: EntryType, catalog: Catalog, build: Build, gains?: Gains[]): Map<string, Worth> {
  const all = type === 'items' ? itemWorth(catalog, build, gains) : type === 'skills' ? skillWorth(catalog, build, gains?.[0])
    : type === 'passives' ? pickWorth('passives', catalog, build, gains?.[0]) : type === 'spells' || type === 'beams' ? pickWorth('spells', catalog, build, gains?.[0]) : [];
  return new Map(all.map(w => [w.id, w]));
}
