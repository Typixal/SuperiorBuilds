import {useEffect, useRef, useState} from 'react';
import {Link, Outlet, ScrollRestoration, useLocation} from 'react-router';
import {SearchBox} from '../search/SearchBox';
import {SearchWindow} from '../search/SearchWindow';
import {Icon, type IconName} from './Icon';
import css from './Shell.module.css';
import {ThemeButton} from './ThemeButton';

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
  {name: 'Your builds and backups', to: '/my-builds', under: '/my-builds'},
];

/** The Builder has the result bar in place of the footer, and its steps have a header of their own on phones. */
const BUILDER = /^\/build\/(class|skills|gear|spells|passives|review)(\/browse)?\/?$/;

/** The frame of every page: the header, the page itself, and the tab bar on phones. */
export function Shell() {
  const {pathname, key} = useLocation(), more = useRef<HTMLDivElement>(null);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setSearching(true);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, []);
  useEffect(() => setSearching(false), [key]);
  const [, step, browse] = pathname.match(BUILDER) ?? [];
  const current = (under: string) => pathname === under || pathname.startsWith(`${under}/`) ? 'page' : undefined;

  return (
    <div className={[css.shell, step && css.builder, step && !browse && css.bare].filter(Boolean).join(' ')}>
      <a className={css.skip} href="#main">Skip to the page</a>
      <header className={css.header}>
        <Link to="/" className={`wide ${css.logo}`}>
          <img src="/icon.svg" alt="" width="30" height="30" />Superior Builds
        </Link>
        <nav aria-label="Main" className={css.nav}>
          {PLACES.map(place => <Link key={place.to} to={place.to} aria-current={current(place.under)}>{place.name}</Link>)}
        </nav>
        {/* The results page has a box of its own. */}
        <div className={css.search}>{pathname !== '/search' && <SearchBox onWindow={() => setSearching(true)} />}</div>
        <Link to="/commands" className={css.commands} aria-current={current('/commands')}>Commands</Link>
        <Link to="/search" className={css.find} aria-label="Search" aria-current={current('/search')}><Icon name="search" /></Link>
        <ThemeButton className={css.theme} />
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
      {searching && <SearchWindow onClose={() => setSearching(false)} />}
      <ScrollRestoration />
    </div>
  );
}
