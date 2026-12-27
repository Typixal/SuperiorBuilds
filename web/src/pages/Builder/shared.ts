import {useOutletContext} from 'react-router';
import type {ClassCard} from '../../data/load';
import type {Build, Catalog, Evaluation} from '../../engine/types';

/** What the frame of the Builder gives to its steps. */
export type FrameState = {
  /** The build as the player sees it, with a trial. */
  build: Build;
  classes: ClassCard[];
  /** Missing until it is loaded. */
  catalog?: Catalog;
  /** Which class of the build is looked at. It gives the page its colour. */
  at: number;
  look: (n: number) => void;
};
export const useFrame = () => useOutletContext<FrameState>();

/** For a class that this site leaves out. An older build may still have it. */
export const UNKNOWN = 'Not on this site';

/** Health, armor and dodge as `[value, name]`. The engine writes "32.5 health, 13 armor, 33% dodge" for how tough the build is. */
export const lifeOf = (result?: Evaluation | null) => result?.analysis.ratings.find(r => r.name === 'Toughness')?.why.split(', ').map(text => text.split(' ')) ?? [];
