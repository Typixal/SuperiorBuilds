import {Navigate, type RouteObject} from 'react-router';
import {NotFound} from './pages/NotFound';
import {Placeholder} from './pages/Placeholder';
import {Search} from './pages/Search';
import {Shell} from './ui/Shell';

const soon = (path: string, title: string): RouteObject => ({path, element: <Placeholder title={title} />});

export const routes: RouteObject[] = [{
  element: <Shell />,
  children: [
    {index: true, element: <Placeholder title="Make your Superior RPG build" home />},
    {path: 'search', element: <Search />},

    {path: 'builder', element: <Navigate to="/build/start" replace />},
    soon('build/start', 'How do you want to start?'),
    soon('build/start/class', 'Pick a class'),
    soon('build/start/playstyle', 'Pick a playstyle'),
    soon('build/start/weapon', 'Pick a weapon'),
    soon('build/start/import', 'Import a build'),
    soon('build/start/blank', 'Start a blank build'),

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
