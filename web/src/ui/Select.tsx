import css from './Select.module.css';
import {Icon} from './Icon';

type Option = string | {value: string; name: string};
type Props = {label: string; options: Option[]; value: string; onChange: (value: string) => void; /** Shows the label above it. */ named?: boolean};

export function Select({label, options, value, onChange, named = false}: Props) {
  return (
    <label className={css.field}>
      <span className={named ? css.label : 'sr'}>{label}</span>
      <span className={css.box}>
        <select value={value} onChange={event => onChange(event.target.value)}>
          {options.map(o => typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.name}</option>)}
        </select>
        <Icon name="down" size={16} />
      </span>
    </label>
  );
}
