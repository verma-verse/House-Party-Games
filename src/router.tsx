import { createBrowserRouter, Navigate } from 'react-router';
import { MrWhiteLayout } from './games/mr-white/MrWhiteLayout';
import { MrWhitePlayRoute, MrWhiteResultsRoute, MrWhiteSetupRoute } from './games/mr-white/routes';
import { FishbowlHome, FishbowlRoomPage } from './games/fishbowl/Fishbowl';
import { WhoAmIHome, WhoAmIRoomPage } from './games/who-am-i/WhoAmI';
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
  { path: '/who-am-i', element: <WhoAmIHome /> },
  { path: '/who-am-i/room/:code', element: <WhoAmIRoomPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);
