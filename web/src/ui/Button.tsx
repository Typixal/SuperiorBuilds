import type {ComponentProps, ReactNode} from 'react';
import {Link} from 'react-router';
import css from './Button.module.css';

type Look = {
  /** `main` once per view, `second` beside it, `quiet` for small ones such as Copy. */
  kind?: 'main' | 'second' | 'quiet';
  /** As wide as its place. */
  wide?: boolean;
  children: ReactNode;
};
type Props = Look & (({to: string} & Omit<ComponentProps<typeof Link>, 'to' | 'className'>) | ({to?: undefined} & Omit<ComponentProps<'button'>, 'className'>));

/** A button, or a link that looks like one if it has `to`. */
export function Button({kind = 'second', wide = false, ...rest}: Props) {
  const className = [css.button, css[kind], wide && css.wide].filter(Boolean).join(' ');
  return rest.to === undefined ? <button type="button" {...rest} className={className} /> : <Link {...rest} className={className} />;
}
