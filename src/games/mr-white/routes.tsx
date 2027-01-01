import { Navigate, useOutletContext } from 'react-router';
import { GameScreen } from './GameScreen';
import type { MrWhiteContext } from './MrWhiteLayout';
import { MR_WHITE } from './paths';
import { SetupScreen } from './SetupScreen';

export function MrWhiteSetupRoute() {
  const { profile, onStart, onSetupBack } = useOutletContext<MrWhiteContext>();
  return <SetupScreen profile={profile} onStart={onStart} onBack={onSetupBack} />;
}

export function MrWhitePlayRoute() {
  const { game, ...actions } = useOutletContext<MrWhiteContext>();
  if (!game) return <Navigate to={MR_WHITE.setup} replace />;
  if (game.phase === 'finished') return <Navigate to={MR_WHITE.results} replace />;
  return <GameScreen game={game} {...actions} />;
}

export function MrWhiteResultsRoute() {
  const { game, ...actions } = useOutletContext<MrWhiteContext>();
  if (!game) return <Navigate to={MR_WHITE.setup} replace />;
  // A direct results URL must never expose unfinished roles or words.
  if (game.phase !== 'finished') return <Navigate to={MR_WHITE.play} replace />;
  return <GameScreen game={game} {...actions} />;
}
