// The real engine for tests, without a worker.
import {readFileSync} from 'node:fs';
import {call} from '../../src/engine/engine.js';
import type {Build, Catalog, Evaluation, Place} from '../../src/engine/types';

const engine = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../../public/engine.wasm', import.meta.url))), {}).exports;
const ask = (method: string, path: string, body?: object) => {
  const {status, text} = call(engine, method, `/api/builder/${path}`, body && JSON.stringify(body));
  if (status !== 200) throw Error(text);
  return JSON.parse(text);
};
export const catalog: Catalog = ask('GET', 'catalog');
export const readyBuild = (n: number): Build => ask('GET', `combos/${n}`);
export const rank = (build: Build, place: Place): Record<string, number> => ask('POST', 'rank', {build, place}).gains;
export const evaluate = (build: Build): Evaluation => ask('POST', 'evaluate', build);
/** The damage of each build. */
export const summaries = (builds: Build[]): number[] => ask('POST', 'summary', {builds}).builds.map((b: {dps: number}) => b.dps);
