import {mainMaterial} from '../../data/parts';
import {lists, useList} from '../../data/useList';
import type {Build, Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import css from './AddWeapon.module.css';
import type {Choice} from './choices';
import type {Slot} from './slots';
import {classWeapons, type Make} from './weapon';

const BEST = 6;

/** What an empty weapon slot shows: the ways to get a weapon, with a modular one first. */
export function AddWeapon({slot, build, catalog, swaps, onMake}: {slot: Slot; build: Build; catalog: Catalog; /** Everything that fits, best first. Undefined until it is worked out. */ swaps?: Choice[]; onMake: (make: Make) => void}) {
  const {tryNext} = useBuild(), {list: ready} = useList(lists.builds), items = swaps?.filter(c => !c.parts);
  const made = ready?.filter(b => b.gear.some(g => g.slot === 'Weapon' && g.id === null)).length ?? 0, quick = classWeapons(catalog, build.classes.map(c => c.id));
  return (
    <>
      <button type="button" className={`${css.way} ${css.first}`} onClick={() => onMake('shape')}>
        <span><b className="wide">Make a modular weapon</b> <span>Choose what it is and what it is made of.{made > 0 && ` ${num(made)} of the ${num(ready!.length)} ready builds use one.`}</span></span>
        <span className={css.steps}>
          <span><b>1. Shape</b> <span>{catalog.weapons.length} kinds, from katana to crossbow</span></span>
          <span><b>2. Material</b> <span>Diamond, netherite and more</span></span>
          <span><b>3. Parts</b> <span>Guard, pommel, grip</span></span>
        </span>
        <span className={css.go}>Make a weapon</span>
      </button>
      <button type="button" className={css.way} onClick={() => onMake('ready')}>
        <span><b className="wide">Choose a ready-made weapon</b> <span>{items ? `${num(items.length)} finished` : 'Finished'} weapons from the game. You can't change their parts.</span></span>
        <span className={css.best} aria-hidden="true">{Array.from({length: BEST}, (_, n) => <span key={n}>{items?.[n] && <Sprite icon={items[n].icon} name={items[n].name} size={36} bare />}</span>)}</span>
      </button>
      {quick.length > 0 && (
        <div className={css.quick}>
          <h4>Or start with your class weapon</h4>
          <div>
            {quick.map(({weapon, classes}) => {
              const choice = swaps?.find(c => c.id === weapon.id), name = choice?.name ?? weapon.name, icon = choice?.icon ?? catalog.materials.find(m => m.id === mainMaterial(catalog, weapon.part))?.icon ?? null;
              return (
                <button key={weapon.id} type="button" disabled={!choice} onClick={() => { tryNext(choice!.put, name, {key: `${slot.key} made ${weapon.id}`}); onMake('shape'); }}>
                  <Sprite icon={icon} name={name} size={38} bare /><span><b>{name}</b> <span>Weapon of {classes.join(' and ')}</span></span> {choice && <><Gain value={choice.gain!} /><span className="sr"> DPS</span></>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
