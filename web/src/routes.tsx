import {Navigate, type RouteObject} from 'react-router';
import {Browse} from './pages/Browse';
import {Build} from './pages/Build';
import {ClassStep, Frame, GearStep, PassivesStep, ReviewStep, SkillsStep, SpellsStep} from './pages/Builder';
import {Builds} from './pages/Builds';
import {Class} from './pages/Class';
import {Classes} from './pages/Classes';
import {Database} from './pages/Database';
import {Entries} from './pages/Database/List';
import {Home} from './pages/Home';
import {NotFound} from './pages/NotFound';
import {Placeholder} from './pages/Placeholder';
import {Search} from './pages/Search';
import {Shared} from './pages/Shared';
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

    {path: 'build', element: <Frame />, children: [
      {path: 'class', element: <ClassStep />},
      {path: 'skills', element: <SkillsStep />},
      {path: 'gear', element: <GearStep />},
      {path: 'gear/browse', element: <Browse key="gear" of="gear" />},
      {path: 'spells', element: <SpellsStep />},
      {path: 'spells/browse', element: <Browse key="spells" of="spells" />},
      {path: 'passives', element: <PassivesStep />},
      {path: 'passives/browse', element: <Browse key="passives" of="passives" />},
      {path: 'review', element: <ReviewStep />},
    ]},

    {path: 'builds', element: <Builds />},
    {path: 'builds/:slug', element: <Build />},
    {path: 'shared', element: <Shared />},
    {path: 'classes', element: <Classes />},
    {path: 'classes/:id', element: <Class />},
    {path: 'database', element: <Database />},
    {path: 'database/:type', element: <Entries />},
    soon('commands', 'Commands'),
    soon('guides/:name', 'Guide'),
    soon('glossary', 'Glossary'),

    // Shows every component. Only while developing; the finished site does not have it.
    ...(import.meta.env.DEV ? [{path: 'dev/ui', lazy: async () => ({Component: (await import('./pages/Dev')).Dev})}] : []),
    {path: '*', element: <NotFound />},
  ],
}];
