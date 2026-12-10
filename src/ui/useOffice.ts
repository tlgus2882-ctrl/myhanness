import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';

export function useOffice(api: OfficeApi): OfficeState | null {
  const [state, setState] = useState<OfficeState | null>(null);
  useEffect(() => {
    let pushed = false, live = true;
    const off = api.subscribe((s) => { pushed = true; if (live) setState(s); });
    api.getState().then((s) => { if (live && !pushed) setState(s); }); // push가 먼저 왔으면 늦은 getState는 버린다
    return () => { live = false; off(); };
  }, [api]);
  return state;
}
