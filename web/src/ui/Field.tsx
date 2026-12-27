import type {ComponentProps} from 'react';
import css from './Field.module.css';
import {Icon} from './Icon';

type Props = {label: string; value: string; onChange: (value: string) => void; /** Shows the label above it. */ named?: boolean; /** A lens in front, and the keyboard of a search. */ search?: boolean}
  & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'className'>;

export function Field({label, value, onChange, named = false, search = false, ...rest}: Props) {
  return (
    <label className={css.field}>
      <span className={named ? css.label : 'sr'}>{label}</span>
      <span className={css.box}>
        {search && <Icon name="search" size={18} />}
        <input type={search ? 'search' : 'text'} autoComplete="off" {...rest} value={value} onChange={event => onChange(event.target.value)} />
      </span>
    </label>
  );
}
