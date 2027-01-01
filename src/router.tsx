import { createBrowserRouter, Navigate } from 'react-router';
import { MrWhiteLayout } from './games/mr-white/MrWhiteLayout';
import { MrWhitePlayRoute, MrWhiteResultsRoute, MrWhiteSetupRoute } from './games/mr-white/routes';
import { MrWhiteRoomPage } from './games/mr-white/OnlineRoom';
import { FishbowlHome, FishbowlRoomPage } from './games/fishbowl/Fishbowl';
import { WhoAmIHome, WhoAmIRoomPage } from './games/who-am-i/WhoAmI';
import { MafiaHome, MafiaRoomPage } from './games/mafia/Mafia';
import { HomePage } from './pages/HomePage';
import { HowToPlayPage } from './pages/HowToPlayPage';

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/how-to-play/:gameId', element: <HowToPlayPage /> },
  {
    path: '/mr-white',
    element: <MrWhiteLayout />,
    children: [
      { index: true, element: <MrWhiteSetupRoute /> },
      { path: 'play', element: <MrWhitePlayRoute /> },
      { path: 'results', element: <MrWhiteResultsRoute /> },
    ],
  },
  { path: '/mr-white/room/:code', element: <MrWhiteRoomPage /> },
  { path: '/fishbowl', element: <FishbowlHome /> },
  { path: '/fishbowl/room/:code', element: <FishbowlRoomPage /> },
  { path: '/who-am-i', element: <WhoAmIHome /> },
  { path: '/who-am-i/room/:code', element: <WhoAmIRoomPage /> },
  { path: '/mafia', element: <MafiaHome /> },
  { path: '/mafia/room/:code', element: <MafiaRoomPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);
