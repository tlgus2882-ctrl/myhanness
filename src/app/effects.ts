import type { OfficeState, Usage } from './OfficeApi';
import type { TeamFileV1 } from '../domain/teamFile';
import type { Runtime } from '../domain/runtimes';
import type { Employee } from '../domain/team';
import type { ToolEntry } from '../domain/tools';
import type { GeminiScan } from '../domain/geminiConfig';

/** OfficeCore가 바깥(프로그램 실행·파일)에 일을 시키는 유일한 길 */
export interface Effects {
  run(argv: string[]): Promise<void>; // 실패하면 Error(이유)로 reject
  detectBins(tool: ToolEntry): Promise<string[]>; // 못 알아내면 []
  setDeny(add: string[], remove: string[]): Promise<void>; // settings.local.json
  writeAgent(e: Employee, limitTools: boolean): Promise<void>;
  removeAgent(e: Employee): Promise<void>;
  saveUsage?(u: Usage, at: string | null): Promise<void>; // usage.json에 마지막 값을 적는다. 없으면 적지 않는다
  save(state: OfficeState, setupAnswers: TeamFileV1['setupAnswers']): Promise<void>;
  setStatusLine?(on: boolean): Promise<void>; // settings.local.json의 statusLine. 없으면 이 환경에서는 못 건다
  startWork?(job: { employee: Employee; runtime: Runtime; task: string }, on: { line(raw: string): void; exit(r: { code: number; error?: string }): void }): { stop(): void }; // 다른 AI를 띄운다. 없으면 이 환경에서는 못 한다
  trustRuntime?(rt: { name: string; argv: string[] }): Promise<void>; // 이 컴퓨터(홈 파일)에 승인을 적는다. 없으면 적지 않는다
  inspectGemini?(): GeminiScan; // 저장소의 .gemini/·.env를 동기로 살펴본다. 없으면 none으로 본다
  trustGemini?(fingerprint: string): Promise<void>; // Gemini 설정 지문을 이 컴퓨터(홈 파일)에 승인으로 적는다
  deliver(text: string, id: string): Promise<void>; // 받은 편지함에 한 줄 더하기
  mcpStatus?(id: string): Promise<'connected' | 'needsAuth' | 'unknown'>; // MCP 도구의 인증 상태. 없으면 확인하지 않는다
  installVersion?(tool: ToolEntry): string | undefined; // 설치 명령에 고정된 버전. 없으면 읽지 못한 것으로 본다
  localIgnored(): Promise<boolean>; // settings.local.json이 gitignore 되어 있는가 (Mock은 true)
}
