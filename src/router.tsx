import { createBrowserRouter, Navigate } from 'react-router';
import { MrWhiteLayout } from './games/mr-white/MrWhiteLayout';
import { MrWhitePlayRoute, MrWhiteResultsRoute, MrWhiteSetupRoute } from './games/mr-white/routes';
import { HomePage } from './pages/HomePage';

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  {
    path: '/mr-white',
    element: <MrWhiteLayout />,
    children: [
      { index: true, element: <MrWhiteSetupRoute /> },
      { path: 'play', element: <MrWhitePlayRoute /> },
      { path: 'results', element: <MrWhiteResultsRoute /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
