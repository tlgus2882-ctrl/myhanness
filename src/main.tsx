import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { MockOfficeApi } from './adapters/mock/MockOfficeApi';
import { RemoteOfficeApi } from './adapters/remote/RemoteOfficeApi';

let api;
if (import.meta.env.VITE_ADAPTER === 'remote') api = new RemoteOfficeApi();
else { const mock = new MockOfficeApi(); mock.start(); api = mock; }
createRoot(document.getElementById('root')!).render(<App api={api} />);
