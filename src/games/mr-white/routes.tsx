import { Navigate, useOutletContext, useSearchParams } from 'react-router';
import { MrWhiteRoomEntry } from './OnlineRoom';
import { GameScreen } from './GameScreen';
import type { MrWhiteContext } from './MrWhiteLayout';
import { MR_WHITE } from './paths';
import { SetupScreen } from './SetupScreen';

export function MrWhiteSetupRoute() {
  const { profile, onStart } = useOutletContext<MrWhiteContext>();
  const [params, setParams] = useSearchParams();
  const online = params.get('mode') === 'online';
  return <>
    <section className="mx-auto mb-6 max-w-2xl">
      <fieldset>
        <legend className="mb-3 text-sm font-bold text-secondary">Choose how to play</legend>
        <div className="grid grid-cols-2 gap-3">
          {[{value:false,title:'Pass the phone',description:'One phone · no room needed'},{value:true,title:'Online room',description:'Everyone uses their own phone'}].map(mode=><label key={String(mode.value)} className={`relative cursor-pointer rounded-2xl border p-4 focus-within:ring-2 focus-within:ring-brand ${online===mode.value?'border-selection-line bg-selection':'border-line bg-surface'}`}>
            <input className="absolute inset-0 cursor-pointer opacity-0" type="radio" name="play-mode" checked={online===mode.value} onChange={()=>setParams(mode.value?{mode:'online'}:{},{replace:true})}/>
            <span className="block font-extrabold">{mode.title}</span><span className="mt-1 block text-xs text-muted">{mode.description}</span>
          </label>)}
        </div>
      </fieldset>
    </section>
    {online?<><h1 className="mx-auto mb-4 max-w-xl text-4xl font-extrabold tracking-tight">Mr. White</h1><MrWhiteRoomEntry/></>:<SetupScreen profile={profile} onStart={onStart}/>}
  </>;
}

export function MrWhitePlayRoute() {
  const { game, exitToHome, ...actions } = useOutletContext<MrWhiteContext>();
  if (!game) return <Navigate to={MR_WHITE.setup} replace />;
  if (game.phase === 'finished') return <Navigate to={exitToHome ? '/' : MR_WHITE.results} replace />;
  return <GameScreen game={game} {...actions} />;
}

export function MrWhiteResultsRoute() {
  const { game, ...actions } = useOutletContext<MrWhiteContext>();
  if (!game) return <Navigate to={MR_WHITE.setup} replace />;
  // A direct results URL must never expose unfinished roles or words.
  if (game.phase !== 'finished') return <Navigate to={MR_WHITE.play} replace />;
  return <GameScreen game={game} {...actions} />;
}
