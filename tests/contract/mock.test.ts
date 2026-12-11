import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { officeContract } from './contract';

officeContract('mock', async () => ({ api: new MockOfficeApi({ setupDone: true }), cleanup: async () => {} }));
