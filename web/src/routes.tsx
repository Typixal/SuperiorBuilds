import {Navigate, type RouteObject} from 'react-router';
import {Browse} from './pages/Browse';
import {Build} from './pages/Build';
import {ClassStep, Frame, GearStep, PassivesStep, ReviewStep, SkillsStep, SpellsStep} from './pages/Builder';
import {Builds} from './pages/Builds';
import {Class} from './pages/Class';
import {Classes} from './pages/Classes';
import {Commands} from './pages/Commands';
import {Compare} from './pages/Compare';
import {Database} from './pages/Database';
import {Entries} from './pages/Database/List';
import {Glossary} from './pages/Glossary';
import {Guide} from './pages/Guide';
import {Home} from './pages/Home';
import {MyBuilds} from './pages/MyBuilds';
import {NotFound} from './pages/NotFound';
import {Old} from './pages/Old';
import {Search} from './pages/Search';
import {Shared} from './pages/Shared';
import {Start} from './pages/Start';
import {Import} from './pages/Start/Import';
import {Pick} from './pages/Start/Pick';
import {Shell} from './ui/Shell';

export const routes: RouteObject[] = [{
  element: <Shell />,
  children: [
    {index: true, element: <Old><Home /></Old>},
    {path: 'search', element: <Search />},

    // The files of the old site
    {path: 'builder', element: <Navigate to="/build/start" replace />},
    {path: 'pages/*', element: <Old><NotFound /></Old>},
    {path: 'codex/*', element: <Old><NotFound /></Old>},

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
    {path: 'my-builds', element: <MyBuilds />},
    {path: 'compare', element: <Compare />},
    {path: 'classes', element: <Classes />},
    {path: 'classes/:id', element: <Class />},
    {path: 'database', element: <Database />},
    {path: 'database/:type', element: <Entries />},
    {path: 'commands', element: <Commands />},
    {path: 'guides', element: <Navigate to="/guides/how-builds-work" replace />},
    {path: 'guides/:name', element: <Guide />},
    {path: 'glossary', element: <Glossary />},

    // Shows every component. Only while developing; the finished site does not have it.
    ...(import.meta.env.DEV ? [{path: 'dev/ui', lazy: async () => ({Component: (await import('./pages/Dev')).Dev})}] : []),
    {path: '*', element: <NotFound />},
  ],
}];
