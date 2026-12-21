// Open a saved session as a live store: from this tab if it is already open, else from the backend.
import { useEffect, useState } from 'react';
import type { Backend } from './backend';
import { SessionStore, openStore, packForRecord, rememberStore } from './store';

export function useStoreFor(id: string | null, backend: Backend): { store: SessionStore | null; missing: boolean } {
  const [store, setStore] = useState<SessionStore | null>(() => (id ? openStore(id) : null));
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setMissing(false);
    if (!id) { setStore(null); return; }
    const open = openStore(id);
    if (open) { setStore(open); return; }
    setStore(null);
    let live = true;
    backend.load(id).then((rec) => {
      if (!live) return;
      const pack = rec && packForRecord(rec);
      if (!rec || !pack) { setMissing(true); return; }
      setStore(rememberStore(new SessionStore(pack, rec)));
    }).catch(() => live && setMissing(true));
    return () => { live = false; };
  }, [id, backend]);
  return { store: store && id && store.rec.id === id ? store : null, missing };
}
