import {Navigate, type RouteObject} from 'react-router';
import {Home} from './pages/Home';
import {NotFound} from './pages/NotFound';
import {Placeholder} from './pages/Placeholder';
import {Search} from './pages/Search';
import {Start} from './pages/Start';
import {Import} from './pages/Start/Import';
import {Pick} from './pages/Start/Pick';
import {Shell} from './ui/Shell';

const soon = (path: string, title: string): RouteObject => ({path, element: <Placeholder title={title} />});

export const routes: RouteObject[] = [{
  element: <Shell />,
  children: [
    {index: true, element: <Home />},
    {path: 'search', element: <Search />},

    {path: 'builder', element: <Navigate to="/build/start" replace />},
    {path: 'build/start', element: <Start />},
    ...(['class', 'playstyle', 'weapon', 'blank'] as const).map(by => ({path: `build/start/${by}`, element: <Pick key={by} by={by} />})),
    {path: 'build/start/import', element: <Import />},

    soon('build/class', 'Class'),
    soon('build/skills', 'Skills'),
    soon('build/gear', 'Gear'),
    soon('build/gear/browse', 'Browse items'),
    soon('build/spells', 'Spells'),
    soon('build/passives', 'Passives'),
    soon('build/review', 'Review'),

    soon('builds', 'Builds'),
    soon('builds/:slug', 'Build'),
    soon('shared', 'Shared build'),
    soon('classes', 'Classes'),
    soon('classes/:id', 'Class'),
    soon('database', 'Database'),
    soon('database/:type', 'Items'),
    soon('commands', 'Commands'),
    soon('guides/:name', 'Guide'),
    soon('glossary', 'Glossary'),

    // Shows every component. Only while developing; the finished site does not have it.
    ...(import.meta.env.DEV ? [{path: 'dev/ui', lazy: async () => ({Component: (await import('./pages/Dev')).Dev})}] : []),
    {path: '*', element: <NotFound />},
  ],
}];
