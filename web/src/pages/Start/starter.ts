import type {ClassCard} from '../../data/load';
import {starter} from '../../engine/client';
import type {Build} from '../../engine/types';

/** The build that "Start as" opens. The engine puts the class behind its name. */
export const starterBuild = async (card: ClassCard): Promise<Build> => ({...await starter(card.id), name: card.starter.name});
