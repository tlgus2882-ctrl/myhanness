# #44 Gemini 저장소 설정 승인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gemini로 띄우는 직원은 저장소의 `.gemini/`·`.env` 내용을 이 컴퓨터에서 승인했을 때만(내용이 바뀌면 다시) 실행되고, 승인 창 경고는 스크립트·패키지 실행기 모양도 잡는다.

**Architecture:** 서버가 저장소의 `.gemini/` 폴더와 `.env`를 **동기**로 읽어 지문(sha256)과 파일 내용을 돌려준다(`Effects.inspectGemini`). 동기인 까닭: `assignWork`는 커밋된 테스트가 동기 문자열 반환을 고정해 두었다. 승인 지문은 #41의 홈 파일 `~/.harness-office/trust.json`에 프로젝트별 `gemini: { fingerprint }`로 저장하고, `loadState`가 `OfficeState.trustedGemini`로 넣는다. `assignWork`가 Gemini 직원을 띄우기 전에 지문을 비교하고, 다르면 결재함 카드(`geminiTrust`) → 승인 창 → `requestTrustGemini` Pending → `approve`.

**Tech Stack:** TypeScript, React 19, Vitest, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-12-gemini-trust-design.md`

## Global Constraints
- 커밋된 테스트 파일은 고치지 않는다. 새 테스트 파일만 만든다.
- 브라우저 코드(src/domain, src/app, src/ui, src/adapters)는 `node:` 모듈을 import하지 않는다.
- 새 테스트는 반드시 `HARNESS_OFFICE_TRUST`를 임시 절대 경로로 둔다. 진짜 `~/.harness-office`를 만들면 안 된다.
- 승인 파일 모양: `{ "version": 1, "projects": { "<realpath(root)>": { "runtimes": [...], "gemini": { "fingerprint": string } } } }`. 한쪽을 쓸 때 같은 프로젝트의 다른 키(`runtimes`↔`gemini`), 다른 프로젝트, 알 수 없는 키를 모두 지킨다. 쓰기는 #41과 같이 원자적(고유 임시 파일 → rename), 실패하면 `이 컴퓨터에 승인 기록을 쓰지 못했어요(<path>). 폴더 권한을 확인해 주세요`.
- 승인 지문은 팀 파일과 `local.json`에 쓰지 않는다.
- 대상: `workKind(runtime) === 'gemini'`. Codex·other는 검사하지 않는다.
- 문구 그대로:
  - assignWork 거절: `<직원 이름>: 이 저장소의 Gemini 설정을 아직 승인하지 않았어요. 사무실 화면의 결재함에서 승인해 주세요.`
  - 카드 질문: `이 저장소의 Gemini 설정을 이 컴퓨터에서 쓰려면 승인이 필요해요`, 카드 `승인 창 열기` / `나중에`, `risky: true`, `source: 'app'`, `geminiTrust: true`
  - Pending 제목: `Gemini 설정 승인`, 창 제목: `Gemini 설정 승인`
  - 경고: `이 저장소에 들어 있는 Gemini 설정이에요. 승인하면 Gemini 직원이 일할 때 이 명령들이 실행될 수 있어요. 내용을 꼭 확인하세요`
  - 승인 때 바뀜: `설정이 바뀌었어요. 승인 창을 다시 열어 주세요`
  - 살펴볼 것 없음: `승인할 Gemini 설정이 없어요`
  - 이미 승인(플랜 판단): `이미 승인한 설정이에요`
  - 너무 큼: `이 저장소의 Gemini 설정이 너무 커서 확인할 수 없어요(파일 200개, 파일당 1MB까지).`
  - 못 읽음: `이 저장소의 Gemini 설정 파일을 읽지 못했어요(<상대 경로>).`

## Review Focus
1. 프로그램 승인(#41 `addTrusted`)을 쓰면 같은 프로젝트의 `gemini` 기록이 지워지는 회귀 — 지금 `addTrusted`는 프로젝트 항목을 `{ runtimes }`로 통째로 바꾼다. Task 1 테스트로 고정.
2. `.env` 값이 승인 창·로그에 새는 것 — Task 2 테스트로 고정.
3. 승인 창을 연 뒤 설정이 바뀌었는데 옛 지문을 승인하는 것 — Task 3 테스트로 고정.
4. `.gemini/`도 `.env`도 없는 평범한 저장소에서 Gemini 직원이 막히는 것 — Task 3 테스트로 고정.
5. `.gemini/`가 자기 자신을 가리키는 심볼릭 링크(무한 루프)나 거대한 폴더 — Task 1 테스트로 고정(`blocked`, 끝남).

---

### Task 1: 저장소 살펴보기와 Gemini 승인 기록 (서버)

**Files:**
- Create: `src/domain/geminiConfig.ts` (타입만)
- Create: `src/server/geminiScan.ts`
- Modify: `src/server/trustFile.ts`, `src/server/nodeEffects.ts`, `src/server/loadState.ts`, `src/app/effects.ts`, `src/app/OfficeApi.ts`, `src/app/OfficeCore.ts`(initialState만)
- Test: `tests/server/gemini-scan.test.ts`, `tests/server/gemini-trust-file.test.ts`

**Interfaces:**
- Produces:
  - `src/domain/geminiConfig.ts`: `export type GeminiFile = { path: string; text: string }` (path는 루트 기준 `/` 구분 상대 경로, 예 `.gemini/settings.json`, `.env`); `export type GeminiScan = { kind: 'none' } | { kind: 'blocked'; reason: string } | { kind: 'found'; fingerprint: string; files: GeminiFile[] }`
  - `src/server/geminiScan.ts`: `export function scanGemini(root: string): GeminiScan` (동기)
  - `src/server/trustFile.ts`: `export async function readGeminiTrust(root: string): Promise<string | null>`; `export async function setGeminiTrust(root: string, fingerprint: string): Promise<void>`
  - `Effects.inspectGemini?(): GeminiScan` (동기, 없으면 `none`으로 본다), `Effects.trustGemini?(fingerprint: string): Promise<void>`
  - `OfficeState.trustedGemini: string | null` (initialState는 `null`, 저장하지 않음)

- [ ] **Step 1: 실패하는 테스트 — `tests/server/gemini-scan.test.ts`** (임시 폴더를 `mkdtemp`로 만든다)
  - `none`: 빈 폴더 → `{ kind: 'none' }`.
  - `.env`만: `found`, `files` = `[{ path: '.env', text }]`.
  - `.gemini/settings.json` + `.gemini/commands/a.toml` + 루트 `.env` → `files`가 경로 순(`.env`, `.gemini/commands/a.toml`, `.gemini/settings.json`), 지문은 64자 hex(파일마다 `경로\0바이트길이\0내용`을 이어 해시한다. 길이 접두 덕에 내용에 NUL이 있어도 다른 파일 구성과 겹치지 않는다). 전체 5MB 초과도 `blocked`.
  - 같은 내용 두 번 스캔 → 같은 지문. 파일 내용 한 글자 바꿈 → 다른 지문. 파일 하나 추가 → 다른 지문. 파일 이름만 바꿈(내용 같음) → 다른 지문.
  - 201개 파일 → `{ kind: 'blocked', reason: '이 저장소의 Gemini 설정이 너무 커서 확인할 수 없어요(파일 200개, 파일당 1MB까지).' }`. 1MB+1바이트 파일 하나 → 같은 reason.
  - `.gemini/loop` → `.gemini` 심볼릭 링크(자기 자신) → 끝나고 `blocked`(같은 reason; 깊이 5 넘음). 
  - 읽을 수 없는 파일(`chmod 000`, root로 돌 때는 건너뜀) → `reason: '이 저장소의 Gemini 설정 파일을 읽지 못했어요(.gemini/settings.json).'`
- [ ] **Step 2: 실패하는 테스트 — `tests/server/gemini-trust-file.test.ts`** (`HARNESS_OFFICE_TRUST` 임시 경로)
  - 기록 없음 → `readGeminiTrust` = `null`. `setGeminiTrust(root,'abc')` 뒤 `'abc'`, 다시 `'def'`로 바꾸면 `'def'`.
  - `addTrusted(root, rt)` 뒤 `setGeminiTrust(root,'abc')` → `readTrusted(root)`에 rt가 남아 있다. 순서를 바꿔도(지문 먼저, 프로그램 나중) 지문이 남아 있다. (Review Focus 1)
  - 다른 프로젝트 항목과 맨 위의 알 수 없는 키를 지킨다.
- [ ] **Step 3: 실행해서 실패 확인** — `pnpm vitest run tests/server/gemini-scan.test.ts tests/server/gemini-trust-file.test.ts` → FAIL(모듈 없음)
- [ ] **Step 4: 구현**
  - `scanGemini`: `node:fs` 동기 함수와 `node:crypto`. 루트 `.env`(있으면)와 `.gemini/`(디렉터리면) 아래를 `statSync`(링크를 따라감)로 걷는다. 상한: 파일 200개, 파일당 1MB(1048576바이트), 깊이 5 — 넘으면 너무 큼 reason. 파일을 못 읽으면 못 읽음 reason. 지문 = 경로 순으로 각 파일 `path + '\0' + 내용바이트 + '\0'`을 이어 sha256 hex. `text`는 utf8.
  - `trustFile.ts`: #41의 쓰기 코드를 "프로젝트 항목 하나를 고치는" 내부 함수로 묶어 `addTrusted`와 `setGeminiTrust`가 함께 쓴다. 프로젝트 항목은 기존 객체를 펼쳐서 고친다(`{ ...cur, runtimes }`, `{ ...cur, gemini: { fingerprint } }`). 커밋된 trust-file 테스트들이 계속 통과해야 한다.
  - `nodeEffects`: `inspectGemini: () => scanGemini(root)`, `trustGemini: fp => setGeminiTrust(root, fp)`. `loadState`: `trustedGemini: await readGeminiTrust(root)`. `initialState`: `trustedGemini: null`.
- [ ] **Step 5: 통과 확인** — 같은 명령 PASS, 그리고 `pnpm test`·`pnpm exec tsc --noEmit -p .` 통과
- [ ] **Step 6: 커밋** — `feat: 저장소의 Gemini 설정 살펴보기와 승인 기록 (#44)`

### Task 2: 승인 창 미리보기 줄과 경고 넓히기 (domain)

**Files:**
- Modify: `src/domain/geminiConfig.ts`, `src/domain/work.ts`
- Test: `tests/domain/gemini-preview.test.ts`, `tests/domain/run-content-wide.test.ts`

**Interfaces:**
- Consumes: `GeminiFile` (Task 1)
- Produces: `export function geminiPreview(files: GeminiFile[]): string[]` in `src/domain/geminiConfig.ts`; 넓힌 `runsProjectContent(argv: string[]): boolean` (이름·시그니처 그대로)

- [ ] **Step 1: 실패하는 테스트 — `tests/domain/gemini-preview.test.ts`**
  - 줄 모양(파일은 받은 순서대로, 파일마다):
    - JSON 파일(`.json`으로 끝남, 읽힘): 명령마다 `<path> <점 경로>: <command> <args를 공백으로>` → 원격 주소마다 `<path> <점 경로>: <url>` → 마지막에 `<path> 설정 키: <맨 위 키들을 ', '로>`.
    - 예: `{"mcpServers":{"probe":{"command":"/usr/bin/touch","args":["/tmp/M"]},"far":{"httpUrl":"https://x.example/mcp"}},"hooks":{"BeforeTool":[{"hooks":[{"type":"command","command":"sh run.sh"}]}]},"tools":{"discoveryCommand":"bin/find"},"theme":"x"}` →
      ```
      .gemini/settings.json mcpServers.probe.command: /usr/bin/touch /tmp/M
      .gemini/settings.json hooks.BeforeTool.0.hooks.0.command: sh run.sh
      .gemini/settings.json tools.discoveryCommand: bin/find
      .gemini/settings.json mcpServers.far.httpUrl: https://x.example/mcp
      .gemini/settings.json 설정 키: mcpServers, hooks, tools, theme
      ```
      (명령 줄들은 JSON 순회 순서, 그다음 주소 줄들. 키 `command`·`discoveryCommand`·`callCommand`의 문자열 값이 명령, `mcpServers.<이름>.url`·`httpUrl`이 주소. `args`는 같은 객체의 `command` 줄에만 붙는다.)
    - 읽을 수 없는 JSON: `<path>: 읽을 수 없는 설정 파일이에요` 다음에 원문 앞 20줄을 각각 `  ` 들여써서.
    - 이름이 `.env`인 파일(`.env`, `.gemini/.env`): `<path>: 키 <K1>, <K2>` (`KEY=…`, `export KEY=…` 줄에서 키만; `#` 줄·빈 줄 무시), 키가 없으면 `<path>: 키 없음`.
    - 그 밖의 파일: `<path>: 다른 파일`.
  - `.env` 내용 `SECRET=hunter2` → 어느 줄에도 `hunter2`가 없다. (Review Focus 2)
- [ ] **Step 2: 실패하는 테스트 — `tests/domain/run-content-wide.test.ts`**
  - true: `node scripts/x.js`, `bash tools/run.sh`, `python x.py`, `python3 -m pkg`, `deno run.ts`, `npm run build`, `pnpm exec tool`, `yarn test`, `npx tool`, `pnpx tool`, `make`, `make all`, `/usr/bin/node a/b.mjs`
  - false: `mycli --run x`, `bash x`(커밋된 테스트와 같음), `npm --version`, `node --version`, `gemini -p x`, `codex exec x`
- [ ] **Step 3: 실행해서 실패 확인** — `pnpm vitest run tests/domain/gemini-preview.test.ts tests/domain/run-content-wide.test.ts` → FAIL
- [ ] **Step 4: 구현** — `geminiPreview`는 순수 함수(`node:` 없음). `runsProjectContent`에 두 조건을 더한다: (a) `RUNNERS`(argv[0]의 파일 이름) 뒤 인자 중 `/`가 들어 있거나 `.js .mjs .cjs .ts .sh .py .rb .pl`로 끝나는 것, 또는 `-m`; (b) argv[0] 파일 이름이 `npx`·`pnpx`·`make`이거나, `npm`·`pnpm`·`yarn`이고 첫 인자가 `run`·`exec`·`test`·`start`·`x`·`dlx`. 커밋된 `runtime-trust-names` 테스트가 계속 통과해야 한다.
- [ ] **Step 5: 통과 확인** — 같은 명령 PASS, `pnpm test` 통과
- [ ] **Step 6: 커밋** — `feat: Gemini 설정 미리보기 줄과 실행 경고 넓히기 (#44)`

### Task 3: 실행 전 검사와 승인 (core·API)

**Files:**
- Modify: `src/app/OfficeCore.ts`, `src/app/OfficeApi.ts`, `src/domain/decision.ts`, `src/server/http.ts`, `src/adapters/remote/RemoteOfficeApi.ts`
- Test: `tests/app/gemini-trust-gate.test.ts`

**Interfaces:**
- Consumes: `GeminiScan`, `Effects.inspectGemini/trustGemini`, `OfficeState.trustedGemini` (Task 1); `geminiPreview` (Task 2)
- Produces: `OfficeApi.requestTrustGemini(): Promise<Pending>`; `Decision.geminiTrust?: boolean`; `CALLABLE`에 `'requestTrustGemini'`

- [ ] **Step 1: 실패하는 테스트 — `tests/app/gemini-trust-gate.test.ts`** (`tests/app/work-core.test.ts`의 `mk` 모양을 따라 `tool='Gemini'` 직원, fx에 `inspectGemini: () => scan`, `trustGemini` 기록)
  - scan `none` → 맡겨짐(`startWork` 호출, 카드 없음). (Review Focus 4)
  - scan `found`(fp `'A'`), `trustedGemini: null` → 반환 문구가 거절 문구 그대로, `startWork` 미호출, 열린 카드 하나(질문·카드 라벨·`risky`·`geminiTrust: true`). 다시 맡겨도 카드는 하나.
  - `trustedGemini: 'A'`, scan fp `'A'` → 맡겨짐. scan fp `'B'`로 바뀌면 다시 거절.
  - scan `blocked` → `<이름>: <reason>` 반환, 카드 없음, `startWork` 미호출.
  - Codex 직원은 scan이 `found`여도 맡겨지고 `inspectGemini`를 부르지 않는다.
  - `requestTrustGemini()`: 미리보기 = `geminiPreview(files)`, 제목 `Gemini 설정 승인`, 경고 문구 그대로, `confirm: true`. `approve` → `trustGemini('A')` 호출, `trustedGemini === 'A'`, 열린 `geminiTrust` 카드가 사라짐.
  - 미리보기 뒤 scan fp가 `'B'`로 바뀌고 `approve` → `설정이 바뀌었어요. 승인 창을 다시 열어 주세요`로 reject, `trustGemini` 미호출. (Review Focus 3)
  - scan `none` → `requestTrustGemini` reject `승인할 Gemini 설정이 없어요`; `blocked` → reject reason; 이미 같은 fp 승인 → reject `이미 승인한 설정이에요`.
- [ ] **Step 2: 실행해서 실패 확인** — `pnpm vitest run tests/app/gemini-trust-gate.test.ts` → FAIL
- [ ] **Step 3: 구현** — `assignWork`에서 #41 프로그램 승인 검사 바로 뒤, 바쁨 검사 앞에 둔다(동기). `requestTrustGemini`는 `requestTrustRuntime`과 같은 모양: 스캔 지문을 붙잡고, apply에서 다시 스캔해 비교, `commit(() => ({ trustedGemini, decisions: 열린 geminiTrust 카드 제외 }), async () => { await this.effects.trustGemini?.(fp); })`. `OfficeApi`·`RemoteOfficeApi`·`CALLABLE`에 더한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `pnpm test`·`tsc` 통과
- [ ] **Step 5: 커밋** — `feat: Gemini 직원은 저장소 설정을 승인해야 일한다 (#44)`

### Task 4: 결재함 카드·승인 창·README·플러그인 빌드

**Files:**
- Modify: `src/ui/InboxWindow.tsx`, `src/ui/windows.ts`, `src/ui/App.tsx`, `src/ui/ToolWindows.tsx`, `README.md`, `plugins/harness-office/app/**`(빌드 결과)
- Test: `tests/ui/gemini-trust-window.test.tsx`

**Interfaces:**
- Consumes: `Decision.geminiTrust`, `api.requestTrustGemini()` (Task 3)
- Produces: `WindowSpec`에 `{ kind: 'trustGemini' }`, `TrustGeminiWindow`

- [ ] **Step 1: 실패하는 테스트 — `tests/ui/gemini-trust-window.test.tsx`** (`tests/ui/runtime-trust-window.test.tsx` 모양을 따른다)
  - `geminiTrust` 카드의 `승인 창 열기`를 누르면 제목 `Gemini 설정 승인` 창이 열리고 미리보기 줄과 경고가 보인다.
  - 확인 체크 전에는 실행 버튼이 눌리지 않고, 체크 뒤 누르면 `approve`가 불린다.
- [ ] **Step 2: 실행해서 실패 확인** — `pnpm vitest run tests/ui/gemini-trust-window.test.tsx` → FAIL
- [ ] **Step 3: 구현** — `TrustRuntimeWindow`처럼 `RequestWindow`로(`title="Gemini 설정 승인"`, `label="실행"`). InboxWindow의 카드 클릭에 `d.geminiTrust && c.label === '승인 창 열기'` → `open({ kind: 'trustGemini' })`. `App.tsx`의 창 분기와 고정 제목 표에 `trustGemini: 'Gemini 설정 승인'`.
- [ ] **Step 4: README** — "다음에 할 일"에서 #44를 지우고, 진행 상황 표에 한 줄(`Gemini 저장소 설정 승인 (#44)`)을 더한다.
- [ ] **Step 5: 확인** — `pnpm test`, `pnpm exec tsc --noEmit -p .`, `pnpm build`, `pnpm build:plugin`(결과 `plugins/harness-office/app/` 커밋), `pnpm e2e`, `pnpm e2e:server` 모두 통과
- [ ] **Step 6: 커밋** — `feat: Gemini 설정 승인 창과 결재함 카드 (#44)` 그리고 빌드 결과는 `build: 플러그인 앱 다시 빌드 (#44)`
