import { createRoot } from 'react-dom/client';
import { Office } from './ui/Office';
import { MockOfficeApi } from './adapters/mock/MockOfficeApi';

createRoot(document.getElementById('root')!).render(<Office api={new MockOfficeApi()} />);
