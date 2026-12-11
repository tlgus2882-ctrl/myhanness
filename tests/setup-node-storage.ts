// node 환경 시험에는 localStorage가 없어서 setup-guide.ts가 죽는다. 빈 자리를 채운다.
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { value: { setItem() {}, getItem: () => null, removeItem() {}, clear() {} }, configurable: true });
}
