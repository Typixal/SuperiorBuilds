import '@fontsource-variable/archivo/wdth.css';
import './tokens.css';
import './base.css';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {createBrowserRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {routes} from './routes';

const router = createBrowserRouter(routes);

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
