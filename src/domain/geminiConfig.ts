export type GeminiFile = { path: string; text: string };
export type GeminiScan = { kind: 'none' } | { kind: 'blocked'; reason: string } | { kind: 'found'; fingerprint: string; files: GeminiFile[] };
