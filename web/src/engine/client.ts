// The only way from the pages to the damage engine.
import {isHidden} from '../data/hidden';
import {asker} from './engine.js';
import {summaries as eachSummary} from './logic.js';
import type {Build, Catalog, Evaluation, Place, Summary} from './types';

const open = () => new Worker(new URL('./worker.js', import.meta.url), {type: 'module'});
// Ranking a long list takes a second or two, so it has a worker of its own and never holds up the rest.
const main = asker(open), ranker = asker(open);
const get = (path: string) => main.ask('GET', `/api/builder/${path}`);
const post = (path: string, body: object) => main.ask('POST', `/api/builder/${path}`, body);

let catalog: Promise<Catalog> | undefined;
export function getCatalog(): Promise<Catalog> {
  catalog ??= get('catalog').then(withoutHidden).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

function withoutHidden(all: Catalog): Catalog {
  const names = all.classes.filter(c => isHidden(c.id)).map(c => c.name);
  const seen = <T>(list: [string, T][]) => list.filter(([id]) => !isHidden(id));
  return {
    ...all,
    classes: all.classes.filter(c => !isHidden(c.id)).map(c => ({...c, pairs: seen(c.pairs)})),
    starters: all.starters.filter(s => !isHidden(s.class)).map(s => ({...s, combo: seen(s.combo)})),
    mechanics: all.mechanics.map(m => ({...m, makers: seen(m.makers), users: seen(m.users)})),
    class_parts: Object.fromEntries(seen(Object.entries(all.class_parts))),
    weapons: all.weapons.map(w => ({...w, classes: w.classes.filter(name => !names.includes(name))})),
  };
}

export const evaluate = (build: Build): Promise<Evaluation> => post('evaluate', build);
export const exportBuild = (build: Build): Promise<{code: string; parts: string[]}> => post('export', build);
/** Reads a build code, also from the middle of a message. `skipped` names what this version does not know. */
export const importBuild = (text: string): Promise<{build: Build; skipped: string[]}> => post('import', {text});

export const newBuild = (): Promise<Build> => get('new');
export const starter = (classId: string): Promise<Build> => get(`start/${encodeURIComponent(classId)}`);
/** A ready build by its number in the engine's list. */
export const readyBuild = (n: number): Promise<Build> => get(`combos/${n}`);

/** Name, classes and damage of each build. One that the engine cannot work out does not hide the others. */
export const summaries = (all: Build[]): Promise<Summary[]> =>
  eachSummary(all, async (builds: Build[]) => (await post('summary', {builds})).builds);
/** Fills in what older versions did not save yet, and leaves out what is not a build. */
export const tidy = (builds: unknown[]): Promise<{builds: Build[]; skipped: number}> => post('tidy', {builds});

class Replaced extends Error {}
/** Whether a ranking was dropped because the same slot was ranked again. Such an error is no fault and needs no message. */
export const isReplaced = (error: unknown): boolean => error instanceof Replaced;

const newest = new Map<string, object>();
let queue: Promise<unknown> = Promise.resolve();
/** Runs one ranking after the other. A newer one with the same name replaces an older one. */
function inTurn(name: string, run: () => Promise<Record<string, number>>): Promise<Record<string, number>> {
  const me = {}, check = () => { if (newest.get(name) !== me) throw new Replaced('Ranked again since.'); };
  newest.set(name, me);
  // One at a time, so that a replaced one that has not begun costs nothing.
  const answer = queue.then(async () => {
    check();
    const gains = await run();
    check();
    return gains;
  });
  queue = answer.catch(() => {});
  return answer;
}
/** How much each choice for a place would change the damage per second, by id. A newer request for the same place replaces an older one
 *  from the same `list` of the page. */
export const rank = (build: Build, place: Place, list = '') => inTurn(JSON.stringify([list, place.kind, place.on, place.n, place.path, place.whole, place.rarity, place.material]),
  async () => (await ranker.ask('POST', '/api/builder/rank', {build, place})).gains);
/** The same for changed builds of the page's own making. `name` says what they are. */
export const rankThese = (build: Build, name: string, changed: Record<string, Build>, list = '') => inTurn(JSON.stringify([list, name]), async () => {
  const {builds: [now, ...rows]} = await ranker.ask('POST', '/api/builder/summary', {builds: [build, ...Object.values(changed)]}) as {builds: {dps: number}[]};
  return Object.fromEntries(Object.keys(changed).map((id, n) => [id, rows[n]!.dps - now!.dps]));
});
