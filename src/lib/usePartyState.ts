import { useEffect, useState } from 'react';
import { getBrowserStorage, loadState, saveState } from './storage';

export function usePartyState() {
  const [storage] = useState(getBrowserStorage);
  const [state, setState] = useState(() => loadState(storage));
  const [persisted, setPersisted] = useState(Boolean(storage));

  useEffect(() => {
    setPersisted(saveState(storage, state));
  }, [state, storage]);

  return { state, setState, persisted };
}
