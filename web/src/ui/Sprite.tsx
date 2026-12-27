import {useLayoutEffect, useRef, type CSSProperties} from 'react';
import {picture} from '../engine/pictures.js';
import css from './Sprite.module.css';

type Props = {
  /** Its number in the picture packs. Without one the first letter of the name is shown. */
  icon: number | null;
  name: string;
  /** Pixels, or the whole width of its place. */
  size: number | 'fill';
  /** Space between the tile and the picture. */
  pad?: number;
  /** Leaves out the tile behind the picture. */
  bare?: boolean;
  /** No text next to it says what it is, so screen readers get the name. */
  alone?: boolean;
};

export function Sprite({icon, name, size, pad = 0, bare = false, alone = false}: Props) {
  const style: CSSProperties = size === 'fill' ? {width: '100%', padding: pad} : {width: size, height: size, padding: pad};
  const look = bare ? css.sprite : `${css.sprite} ${css.tile}`;
  if (icon === null) return (
    <span className={`${css.sprite} ${css.tile} ${css.letter}`} style={size === 'fill' ? style : {...style, fontSize: Math.max(13, size * 0.42)}} {...(alone ? {role: 'img', 'aria-label': name} : {'aria-hidden': true})}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
  // A new picture gets a new element, so an older one that arrives late cannot replace it.
  return <Picture key={icon} icon={icon} className={look} style={style} alt={alone ? name : ''} />;
}

function Picture({icon, ...rest}: {icon: number; className: string; style: CSSProperties; alt: string}) {
  const img = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => { picture(img.current!, icon); }, [icon]);
  return <img ref={img} {...rest} />;
}
