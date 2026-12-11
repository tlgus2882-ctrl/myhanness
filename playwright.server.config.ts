import { defineConfig } from '@playwright/test';

// 서버는 spec의 beforeAll이 직접 띄운다(dev 서버를 쓰지 않아 5173·5174와 부딪히지 않는다).
export default defineConfig({ testDir: 'tests/e2e-server', testMatch: '**/*.spec.ts', timeout: 60000 });
