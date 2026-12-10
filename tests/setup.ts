import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// globals are off, so RTL does not auto-clean
afterEach(cleanup);
