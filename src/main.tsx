import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { MockOfficeApi } from './adapters/mock/MockOfficeApi';

const api = new MockOfficeApi();
api.start();
createRoot(document.getElementById('root')!).render(<App api={api} />);
