import { beforeEach } from 'vitest';

// 가이드가 다른 UI 시험을 가리지 않도록 기본은 "이미 봄"
beforeEach(() => localStorage.setItem('harness.guide.seen', '1'));
