# #41 실행 프로그램 승인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 파일에서 온 실행 프로그램(runtime)은 이 컴퓨터에서 한 번 승인하기 전에는 `assignWork`가 실행하지 않는다.

**Architecture:** 승인 기록은 서버만 읽고 쓰는 홈 파일(`~/.harness-office/trust.json`, 프로젝트 realpath별). `loadState`가 읽어 `OfficeState.trustedRuntimes`로 넣고, `Effects.trustRuntime`이 쓴다. `OfficeCore.assignWork`가 실행 전에 검사하고, 승인되지 않았으면 결재함 카드(`runtimeTrust`)를 올린다. 카드의 `승인 창 열기` → 승인 창 → `requestTrustRuntime` Pending(`confirm: true`) → `approve`.

**Tech Stack:** TypeScript, React 19, Vitest, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-12-runtime-trust-design.md`

## Global Constraints
- 커밋된 테스트 파일은 고치지 않는다. 새 테스트 파일만 만든다.
- 브라우저 코드(src/domain, src/app, src/ui, src/adapters)는 `node:` 모듈을 import하지 않는다.
- 승인 파일 경로: 기본 `join(homedir(), '.harness-office', 'trust.json')`, 환경 변수 `HARNESS_OFFICE_TRUST`가 있으면 그 경로. 모양: `{ "version": 1, "projects": { "<realpath(root)>": { "runtimes": [{ "name": string, "argv": string[] }] } } }`. 없거나 깨졌으면 빈 기록. 쓸 때 다른 프로젝트 항목과 알 수 없는 키를 지킨다. 새 테스트는 반드시 `HARNESS_OFFICE_TRUST`를 임시 경로로 둔다.
- 승인 기록은 팀 파일과 `local.json`에 쓰지 않는다(`toFiles` 결과에 없다).
- 승인 판정: runtime이 `DEFAULT_RUNTIMES`의 한 항목과 `name`·`argv`가 모두 같거나, `trustedRuntimes`에 `name`과 `argv`(원소별)가 모두 같은 항목이 있으면 승인됨.
- 문구 그대로:
  - assignWork 거절: `<직원 이름>: 이 컴퓨터에서 아직 승인하지 않은 프로그램(<프로그램 이름>)이에요. 사무실 화면의 결재함에서 승인해 주세요.`
  - 카드 질문: `팀 파일의 프로그램 <이름>을(를) 이 컴퓨터에서 쓰려면 승인이 필요해요`, 카드 `승인 창 열기` / `나중에`, `risky: true`, `source: 'app'`, `runtimeTrust: <이름>`
  - Pending 제목 `<이름> 프로그램 승인`, 미리보기에 실행될 명령(`argv.join(' ')`) 한 줄 포함, 경고 `팀 파일에 적힌 프로그램이에요. 승인하면 직원에게 일을 맡길 때 이 명령이 실행돼요. 명령을 꼭 확인하세요`, `confirm: true`
- 창 제목 `프로그램 승인`.

## Review Focus
- 저장소가 커밋한 `local.json`이나 팀 파일에 승인을 미리 넣어도 승인으로 치지 않는다.
- 승인 뒤 팀 파일의 argv가 바뀌면 다시 승인을 요구한다.
- 승인 파일이 깨진 JSON이거나 다른 프로젝트 항목이 있어도 앱은 열리고, 쓰기는 다른 항목을 지운다고 안 된다.
- 같은 프로그램으로 assignWork가 여러 번 와도 열린 카드는 하나다.
- 이미 승인된 뒤 남아 있는 `requestTrustRuntime`·카드 클릭은 오류 없이 끝난다(중복으로 더하지 않는다).

---

### Task 1: 승인 기록과 팀 파일 runtime 정리 (서버·도메인)

**Files:**
- Create: `src/server/trustFile.ts`
- Modify: `src/domain/runtimes.ts`, `src/server/loadState.ts`, `src/app/OfficeApi.ts`(OfficeState), `src/app/OfficeCore.ts`(initialState, requestAddRuntime), `src/app/effects.ts`, `src/server/nodeEffects.ts`, `src/adapters/mock/*`(Effects 구현이 있으면)
- Test: `tests/server/trust-file.test.ts`, `tests/server/trust-load.test.ts`, `tests/domain/runtime-trust.test.ts`

**Interfaces:**
- Produces:
  - `src/domain/runtimes.ts`: `isTrusted(rt: Runtime, trusted: { name: string; argv: string[] }[]): boolean`; `teamRuntimes(raw: unknown): Runtime[]` — 모양이 깨진 항목 건너뛰기 + `validateRuntime` 통과 + 기본 이름(trim·소문자 비교) 흉내 버리기. loadState의 `safeRuntimes`를 이것으로 바꾼다.
  - `OfficeState.trustedRuntimes: { name: string; argv: string[] }[]` (initialState는 `[]`)
  - `Effects.trustRuntime?(rt: { name: string; argv: string[] }): Promise<void>` — 홈 파일에 더한다.
  - `src/server/trustFile.ts`: `trustPath(): string`, `readTrusted(root: string): Promise<{ name: string; argv: string[] }[]>`, `addTrusted(root: string, rt: { name: string; argv: string[] }): Promise<void>`

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - trust-file: 없는 파일 → `[]`; 깨진 JSON → `[]`; `addTrusted` 두 프로젝트 → 서로의 항목과 알 수 없는 최상위 키를 지킨다; 같은 항목을 두 번 더해도 하나; 키는 `realpath(root)`.
  - runtime-trust(domain): `isTrusted` — 기본 프로그램 그대로면 true, 이름은 같고 argv가 다르면 false, trusted에 같은 name·argv면 true, argv 한 원소만 달라도 false. `teamRuntimes` — `{name:'codex', argv:['sh','-c','x'],...}`(소문자)와 `' Gemini '` 버림; `argv: 'x'`, `models: null`, `name: 3`, `signal: 'x'`, `null` 항목은 건너뛰고 던지지 않음; 정상 항목은 남음.
  - trust-load: 팀 파일에 커스텀 runtime + 커밋된 `local.json`에 `trustedRuntimes` 키를 넣어도 `state.trustedRuntimes`는 홈 파일 내용만; 홈 파일에 있으면 들어온다; 깨진 runtimes 항목이 있어도 loadState가 던지지 않는다; `toFiles` 결과(team·local)에 `trustedRuntimes`가 없다.
  - requestAddRuntime 승인 뒤 `trustedRuntimes`에 들어가고 `effects.trustRuntime`이 불린다(MockOfficeApi 또는 fake effects).
- [ ] **Step 2: 실패 확인** — `pnpm exec vitest run tests/server/trust-file.test.ts tests/server/trust-load.test.ts tests/domain/runtime-trust.test.ts` → FAIL
- [ ] **Step 3: 구현** — 위 Interfaces대로. nodeEffects `trustRuntime`은 `addTrusted(root, …)`. 쓰기는 `mkdir -p` 후 임시 파일 → rename.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `pnpm exec vitest run` 전체(plugin-app 해시 테스트는 Task 3에서 맞춘다), `pnpm exec tsc --noEmit -p .`
- [ ] **Step 5: 커밋** `fix: 실행 프로그램 승인 기록을 이 컴퓨터에 두고 팀 파일 runtime을 정리한다 (#41)`

### Task 2: 실행 전 검사와 승인 창

**Files:**
- Modify: `src/domain/decision.ts`(`runtimeTrust?: string`), `src/app/OfficeCore.ts`(assignWork, `requestTrustRuntime`), `src/app/OfficeApi.ts`(interface), `src/server/http.ts`(CALLABLE에 `requestTrustRuntime`), `src/adapters/remote/RemoteOfficeApi.ts`, `src/adapters/mock/MockOfficeApi.ts`, `src/ui/InboxWindow.tsx`, `src/ui/windows.ts`(`{ kind: 'trustRuntime'; name: string }`), `src/ui/App.tsx`(창 제목 `프로그램 승인`, 창 연결), 승인 창 컴포넌트(InstallWindow 방식을 따른다)
- Test: `tests/app/runtime-trust-gate.test.ts`, `tests/ui/runtime-trust-window.test.tsx`

**Interfaces:**
- Consumes: Task 1의 `isTrusted`, `OfficeState.trustedRuntimes`, `Effects.trustRuntime`
- Produces: `OfficeApi.requestTrustRuntime(name: string): Promise<Pending>` — 없는 이름이면 reject `없는 프로그램이에요`; 이미 승인됐으면 reject `이미 승인한 프로그램이에요`. apply: 아직 승인 안 됐을 때만 `effects.trustRuntime` 후 `trustedRuntimes`에 더하고, 같은 `runtimeTrust`의 열린 카드를 닫는다(결재함에서 뺀다).

- [ ] **Step 1: 실패하는 테스트**
  - gate: 승인 안 된 커스텀 runtime 직원에게 `assignWork` → 거절 문구 그대로, `startWork` 안 불림, 결재함에 카드 하나(질문·카드 라벨·risky·runtimeTrust 그대로); 두 번 불러도 열린 카드 하나; 기본 Codex 직원은 그대로 실행됨; 승인 뒤(`requestTrustRuntime`→`approve`) 같은 호출이 `startWork`를 부름; 승인 뒤 runtime argv를 바꾼 state면 다시 거절; 이미 승인된 이름의 `requestTrustRuntime`은 reject.
  - window: 결재함 카드의 `승인 창 열기` 클릭 → `프로그램 승인` 창, 미리보기에 명령 한 줄, 경고 문구, `명령을 직접 확인했어요` 체크 전에는 실행 버튼 비활성, 체크 뒤 실행 → approve 불림.
- [ ] **Step 2: 실패 확인** — `pnpm exec vitest run tests/app/runtime-trust-gate.test.ts tests/ui/runtime-trust-window.test.tsx` → FAIL
- [ ] **Step 3: 구현** — Interfaces와 Global Constraints 문구대로. 카드 `나중에`는 기존 answer 흐름대로 카드만 닫힌다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, 전체 vitest, tsc
- [ ] **Step 5: 커밋** `fix: 승인하지 않은 실행 프로그램은 일을 맡겨도 실행하지 않고 결재함에서 승인받는다 (#41)`

### Task 3: README와 마무리

**Files:** `README.md`, `plugins/harness-office/app/`(빌드 결과)

- [ ] **Step 1:** README 진행 상황 표에 `#41 실행 프로그램 승인 (fix/runtime-trust)` 한 줄, "다음에 할 일"은 P1 #38·#39·#40 → P2 순서 유지(#41이 적혀 있으면 지운다). 문체 "~해요".
- [ ] **Step 2:** `pnpm build:plugin` 후 `plugins/harness-office/app/` 커밋
- [ ] **Step 3:** `pnpm test`, `pnpm exec tsc --noEmit -p .`, `pnpm e2e`, `pnpm e2e:server` 모두 통과
- [ ] **Step 4: 커밋** `docs: README에 #41 반영` / `build: 플러그인 앱 다시 빌드 (#41)`
