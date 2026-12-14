# 껐다 켠 뒤 다시 열기 · 사용량 설명 · 옛 팀 파일 안내 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 서버가 꺼져 있으면 첫 말에서 자동으로 띄우고, 사용량 계기판에 설명과 마지막 값을 남기고, 옛 팀 파일로 열리면 결재함에서 알린다.

**Architecture:** 자동 실행은 플러그인 `hooks/signal.mjs`(순수 Node 스크립트)에서. 사용량은 `OfficeCore`가 `at`을 채우고 새 효과 `saveUsage`로 `usage.json`을 쓰며 `loadState`가 읽는다. 옛 팀 파일 카드는 `loadState`가 결재를 넣고 `OfficeCore.reply` 쪽에서 `legacySetup` 결재의 답을 처리한다.

**Tech Stack:** Node 24 ESM, React 19, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-office-restart-design.md`

## Global Constraints

- 커밋된 테스트 파일은 절대 고치지 않는다(훅이 막는다). 새 테스트 파일만 더한다. 특히 `tests/plugin/hooks-json.test.ts`(이벤트 7개·signal.mjs만)와 `tests/plugin/hook*.test.ts`(종료 0, 1.5초 안, 깨진 입력이면 출력 없음)가 그대로 통과해야 한다.
- 브라우저 코드(src/domain, src/app, src/ui, src/adapters)는 `node:`를 import하지 않는다.
- 사용자에게 보이는 문구는 한국어 "~해요"체, 문구는 스펙의 것을 그대로.
- 테스트는 진짜 `~/.harness-office`를 만들지 않는다. 자동 실행 테스트는 진짜 서버를 띄우지 않는다(띄울 스크립트 경로를 테스트에서 바꿀 수 있게 한다: 환경 변수 `HARNESS_OFFICE_OPEN`이 있으면 그 파일을 `open.mjs` 대신 실행).
- 명령 앞에 `eval "$(fnm env)" && fnm use 24 >/dev/null && `.
- 각 작업 끝에 `pnpm test`, `pnpm exec tsc --noEmit -p .` 통과.

## Review Focus

- 서버가 응답은 안 하지만 연결은 되는 경우(시간 초과): 띄우지 않는다 — Task 1 테스트.
- `server.json`이 없거나 깨졌을 때: 띄우지 않고, 훅 출력·종료 코드가 지금과 같다 — Task 1 테스트.
- 30초 안에 두 번 말해도 한 번만 띄운다 — Task 1 테스트.
- `usage.json`이 깨졌거나 숫자가 0~100 밖: 무시하고 알 수 없음 — Task 2 테스트.
- 옛 팀 파일에서 `redo` 뒤 서버를 다시 켜면 시작 설정이 이어진다(카드가 다시 나오지 않는다) — Task 3 테스트.

---

### Task 1: 서버가 꺼져 있으면 첫 말에서 띄우기

**Files:**
- Modify: `plugins/harness-office/hooks/signal.mjs`
- Test: `tests/plugin/hook-autostart.test.ts` (새 파일)

**Interfaces:**
- 환경 변수 `HARNESS_OFFICE_OPEN`(테스트용): 있으면 그 경로의 스크립트를 실행. 없으면 `join(dirname(이 파일), '..', 'open.mjs')`.
- 띄우는 명령: `spawn(process.execPath, [openPath, projectRoot], { detached: true, stdio: 'ignore' }).unref()`.
- 잠금 파일: `<project>/.claude/harness-office/autostart.lock` (내용 무관, mtime으로 30초 판단).

- [ ] **Step 1: 실패하는 테스트** — `tests/plugin/helpers.ts`의 `runScript`·`tmpProject`를 쓴다. 가짜 open 스크립트는 받은 인자를 `<project>/opened.txt`에 덧붙여 쓰는 한 줄짜리 파일(임시 폴더)로 만든다. 테스트:
  - `서버가 꺼져 있으면 UserPromptSubmit에서 open을 한 번 띄운다`: `server.json`에 닫힌 포트(예: 리슨했다 닫은 포트) → 실행 뒤 잠시 기다리면 `opened.txt`에 프로젝트 경로 한 줄. 종료 코드 0, 1.5초 안.
  - `30초 안에 다시 말하면 띄우지 않는다`: 두 번 실행 → 한 줄.
  - `잠금이 30초보다 오래됐으면 다시 띄운다`: `autostart.lock` mtime을 60초 전으로(`utimes`) → 띄움.
  - `server.json이 없으면 띄우지 않는다`, `Stop 이벤트에서는 띄우지 않는다`.
  - `서버가 연결은 받지만 답하지 않으면(시간 초과) 띄우지 않는다`.
- [ ] **Step 2: 실패 확인** — `pnpm exec vitest run tests/plugin/hook-autostart.test.ts`.
- [ ] **Step 3: 구현** — `post()`가 던진 오류의 `cause?.code === 'ECONNREFUSED'`(fetch 오류)를 판단. 조건이 모두 맞으면 잠금 파일을 쓰고 분리 실행. 모든 오류는 지금처럼 삼켜 종료 0. 기존 편지함 전달 순서·출력은 바꾸지 않는다.
- [ ] **Step 4: 통과 확인** — 새 테스트와 `tests/plugin/` 전체, `pnpm test`, tsc.
- [ ] **Step 5: 커밋** — `fix: 서버가 꺼져 있으면 첫 말에서 사무실을 다시 띄운다`

### Task 2: 사용량 설명과 마지막 값

**Files:**
- Modify: `src/app/OfficeApi.ts`(`Usage`에 `at: string | null`), `src/app/OfficeCore.ts`(usage 신호에서 `at` 채우고 `effects.saveUsage`), `src/app/effects.ts`(`saveUsage(u: Usage): Promise<void>`), `src/server/nodeEffects.ts`(쓰기), `src/server/loadState.ts`(읽기), `src/ui/TopBar.tsx`(title), Mock 쪽 `Usage` 초기값(`src/app/OfficeCore.ts` `initialState`, `src/adapters/mock/*`)에 `at`.
- Create: `src/domain/usage.ts` — `export const USAGE_FILE = '.claude/harness-office/usage.json'`, `export function parseUsageFile(text: string): Usage | null`(깨졌거나 모양이 틀리면 null, 각 값은 0~100 숫자 또는 null, `at`은 문자열 또는 null), `export function meterTitle(kind: 'fiveHour' | 'weekly' | 'context', used: number | null, at: string | null, now: Date): string`.
- Test: `tests/domain/usage.test.ts`, `tests/app/usage-save.test.ts`, `tests/ui/meter-title.test.tsx` (새 파일)

**Interfaces:**
- Produces: 위 세 export, `Effects.saveUsage`.
- `meterTitle` 문구는 스펙 2번 그대로. 시각 표기는 `HH:MM`(24시간, 로컬). 남은 양은 `meter(used)!.left`.

- [ ] **Step 1: 실패하는 테스트**
  - domain: `parseUsageFile` 정상/깨진 JSON/version 다름/값 150/값 문자열 → null. `meterTitle`: 값 있음(세 종류 문구), 30분 넘음(`(오래된 값이에요)`), 값 없음(`아직 받은 값이 없어요…`), 🧠에만 `세션마다 달라요`.
  - app: 사용량 신호를 받으면 `state.usage.at`이 채워지고 `saveUsage`가 한 번 불린다. 같은 값이 다시 오면 다시 부르지 않는다(at만 갱신).
  - server: `loadState`가 `usage.json`을 읽어 `usage`를 채운다(임시 프로젝트). 깨졌으면 모두 null.
  - ui: 계기판에 마우스를 올리면 보이는 `title`이 `meterTitle` 결과와 같다(세 개).
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.** `saveUsage` 실패는 삼키지 말고 기존 저장 실패와 같은 방식으로 다룬다(로그) — 계기판 갱신은 막지 않는다.
- [ ] **Step 4: 통과 확인** — `pnpm test`, tsc.
- [ ] **Step 5: 커밋** — `fix: 사용량 계기판에 설명을 달고 마지막 값을 남긴다`

### Task 3: 옛 팀 파일 안내 카드

**Files:**
- Modify: `src/domain/decision.ts`(`legacySetup?: boolean`), `src/server/loadState.ts`(옛 파일이면 카드), `src/app/OfficeCore.ts`(답 처리)
- Test: `tests/server/legacy-card.test.ts`, `tests/app/legacy-card.test.ts` (새 파일)

**Interfaces:**
- `export function legacySetupDecision(size: TeamSize): Decision` in `src/domain/setup.ts` — 스펙 3번의 질문·카드 그대로, `id: 'legacy-setup'`.

- [ ] **Step 1: 실패하는 테스트**
  - server: 옛 파일(`{ "teamSize": "large" }`)로 `loadState` → 결재 하나, 질문 `이전 하네스 설정(큰 구성)으로 시작 설정을 건너뛰었어요`, 카드 id `keep`·`redo`. 새 모양 파일이면 이 카드 없음.
  - app: `keep` → 결재 없음, 저장 1회, 저장된 팀이 새 모양(`version: 1`). 다시 `loadState` 하면 카드 없음.
  - app: `redo` → `setupStep === 0`, 시작 설정 0단계 결재가 있음, 기존 직원마다 `removeAgent` 호출, `installed` 그대로, 저장됨. 다시 `loadState` 하면 시작 설정 0단계가 이어지고 옛 카드는 없음.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.** `redo`의 새 상태는 `initialState({})`의 `teamSize`·`staff`·`setupStep`·`decisions`·`progress`를 가져온다(직원 수가 새 프로젝트와 같게).
- [ ] **Step 4: 통과 확인** — `pnpm test`, tsc.
- [ ] **Step 5: 커밋** — `fix: 옛 팀 파일로 열리면 결재함에서 알리고 시작 설정을 다시 할 수 있게 한다`

### Task 4: README와 플러그인 다시 빌드

**Files:**
- Modify: `README.md`("설치해서 쓰기"에 스펙 1번의 한 줄, 진행 상황 표에 이번 묶음 한 줄)
- Regenerate: `plugins/harness-office/app/` (`pnpm build:plugin`)

- [ ] **Step 1:** README 수정.
- [ ] **Step 2:** `pnpm build:plugin` → `pnpm test`, `pnpm e2e`, `pnpm e2e:server` 통과.
- [ ] **Step 3: 커밋 둘** — `docs: README에 껐다 켠 뒤 다시 여는 법` / `build: 플러그인 앱 다시 빌드`
