import {useRef} from 'react';
import {Link, Outlet, ScrollRestoration, useLocation} from 'react-router';
import {SearchBox} from '../search/SearchBox';
import {usePrefs} from '../state/prefs';
import {Icon, type IconName} from './Icon';
import css from './Shell.module.css';

type Place = {name: string; to: string; under: string; icon: IconName};

const PLACES: Place[] = [
  {name: 'Builder', to: '/build/start', under: '/build', icon: 'builder'},
  {name: 'Builds', to: '/builds', under: '/builds', icon: 'builds'},
  {name: 'Classes', to: '/classes', under: '/classes', icon: 'classes'},
  {name: 'Database', to: '/database', under: '/database', icon: 'database'},
];

const MORE = [
  {name: 'Commands', to: '/commands', under: '/commands'},
  {name: 'Guides', to: '/guides/how-builds-work', under: '/guides'},
  {name: 'Glossary', to: '/glossary', under: '/glossary'},
];

/** The frame of every page: the header, the page itself, and the tab bar on phones. */
export function Shell() {
  const {pathname} = useLocation(), {theme, flipTheme} = usePrefs(), more = useRef<HTMLDivElement>(null);
  const current = (under: string) => pathname === under || pathname.startsWith(`${under}/`) ? 'page' : undefined;
  const other = theme === 'dark' ? 'Switch to light' : 'Switch to dark';

  return (
    <div className={css.shell}>
      <a className={css.skip} href="#main">Skip to the page</a>
      <header className={css.header}>
        <Link to="/" className={`wide ${css.logo}`}>
          <img src="/icon.svg" alt="" width="30" height="30" />Superior Builds
        </Link>
        <nav aria-label="Main" className={css.nav}>
          {PLACES.map(place => <Link key={place.to} to={place.to} aria-current={current(place.under)}>{place.name}</Link>)}
        </nav>
        <div className={css.search}><SearchBox /></div>
        <Link to="/commands" className={css.commands} aria-current={current('/commands')}>Commands</Link>
        <Link to="/search" className={css.find} aria-label="Search" aria-current={current('/search')}><Icon name="search" /></Link>
        <button className={css.theme} onClick={flipTheme} aria-label={other} title={other}><Icon name="theme" /></button>
      </header>

      <main id="main" tabIndex={-1} className={css.main}><Outlet /></main>

      <footer className={css.footer}>
        {MORE.slice(1).map(place => <Link key={place.to} to={place.to} aria-current={current(place.under)}>{place.name}</Link>)}
      </footer>

      <nav aria-label="Main, on phones" className={css.tabs}>
        {PLACES.map(place => (
          <Link key={place.to} to={place.to} aria-current={current(place.under)}><Icon name={place.icon} />{place.name}</Link>
        ))}
        <button popoverTarget="more" data-current={MORE.some(place => current(place.under)) || undefined}><Icon name="more" />More</button>
      </nav>
      <div id="more" popover="auto" ref={more} className={css.more}>
        {MORE.map(place => (
          <Link key={place.to} to={place.to} aria-current={current(place.under)} onClick={() => more.current!.hidePopover()}>{place.name}</Link>
        ))}
      </div>
      <ScrollRestoration />
    </div>
  );
}
