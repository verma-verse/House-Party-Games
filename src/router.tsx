import { createBrowserRouter, Navigate } from 'react-router';
import { MrWhiteLayout } from './games/mr-white/MrWhiteLayout';
import { MrWhitePlayRoute, MrWhiteResultsRoute, MrWhiteSetupRoute } from './games/mr-white/routes';
import { FishbowlHome, FishbowlRoomPage } from './games/fishbowl/Fishbowl';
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
  { path: '/fishbowl', element: <FishbowlHome /> },
  { path: '/fishbowl/room/:code', element: <FishbowlRoomPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);
