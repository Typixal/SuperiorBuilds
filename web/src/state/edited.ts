import type {Build} from '../engine/types';

export type Edit = (build: Build) => void;
/** A copy of the build with a change. Builds are never changed in place. */
export function edited(build: Build, edit: Edit): Build {
  const copy = structuredClone(build);
  edit(copy);
  return copy;
}
