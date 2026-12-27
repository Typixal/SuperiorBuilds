import {useRef} from 'react';
import {useNavigate} from 'react-router';
import {Icon} from '../ui/Icon';
import css from './SearchBox.module.css';

/** The visible search box. Enter opens the results page. */
export function SearchBox() {
  const input = useRef<HTMLInputElement>(null), navigate = useNavigate();
  return (
    <form role="search" className={css.box} onSubmit={event => {
      event.preventDefault();
      const text = input.current!.value.trim();
      if (text) navigate(`/search?${new URLSearchParams({q: text})}`);
    }}>
      <Icon name="search" size={18} />
      <input ref={input} type="search" aria-label="Search the site" placeholder="Search items, skills, builds" autoComplete="off" />
      <button type="button" className={css.key} aria-label="Open quick search" onClick={() => input.current!.focus()}>Ctrl K</button>
    </form>
  );
}
