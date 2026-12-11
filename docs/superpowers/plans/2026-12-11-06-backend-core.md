# 백엔드 1: 로컬 서버와 실제 어댑터 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 지금의 사무실 화면이 Mock 대신 내 컴퓨터의 Node 서버에 붙어, 프로젝트 폴더의 실제 파일을 읽고 쓰고, 확인 창을 거친 명령을 실제로 실행한다.

**Architecture:**
- **OfficeCore (`src/app/OfficeCore.ts`):** Mock의 상태 규칙(검사·Pending·approve)을 뽑아 만든다. 바깥 일(명령 실행, 파일 쓰기)은 주입한 `Effects`로만 한다. Node를 import하지 않는다.
- **Mock:** `OfficeCore` + `MockEffects`(기록만 함)로 바뀐다. 공개 모양은 그대로다.
- **서버(`src/server/`):** `OfficeCore` + `NodeEffects`(spawn, 파일)를 HTTP로 연다.
- **브라우저:** `RemoteOfficeApi`(fetch + 스트림 SSE)로 붙는다.
- **계약 테스트:** 한 벌의 계약 테스트를 Mock, 서버 쪽 core, HTTP 너머 세 곳에서 돌려 서로 어긋나지 않게 한다.

**Tech Stack:** Node 24.22.3+, TypeScript, React 19, Vite 8(웹 빌드 + `--ssr` 서버 빌드), Vitest 5, Playwright. 새 런타임 의존성 없음. 개발 의존성은 `@types/node`만 더한다.

**Spec:**
- `docs/adr/0008-architecture-local-web.md`(서버 보안)
- `docs/adr/0010-backend-prerequisites.md`(#13 결정)
- `docs/adr/0005-furniture-changes-connections.md`(안전장치)
- `docs/superpowers/specs/2026-12-10-harness-office-design.md`의 "리뷰 후 Claude가 정한 것"
- `docs/superpowers/specs/2026-12-10-office-tycoon-ui-design.md`(15·17·22·32번)

**이 플랜에 없는 것 (후속 플랜):**
- 07 신호: Claude 훅 → 직원 상태·콘솔, statusLine → 사용 한도, 결재 MCP와 직접 답 경로(ADR 0010 3번), 받은 편지함 `Stop`·`UserPromptSubmit` 훅
- 08 다른 AI 실행(codex·gemini 스트림 읽기)과 플러그인 묶기(hooks.json, .mcp.json, 서버를 띄우는 명령)
- 이 플랜에서 `answer`/`answerText`는 앱이 만든 결재(시작 설정)만 처리한다. `sendToCoordinator`는 받은 편지함 파일에 쓰기만 한다.

## Global Constraints

- **브라우저 쪽 코드:** `src/domain`, `src/app`, `src/ui`, `src/adapters`는 `node:` 모듈을 import하지 않는다(Task 1의 테스트가 지킨다). Node 코드는 `src/server/`에만 둔다.
- **명령 실행:** 서버가 조립한 인자 배열로만, `spawn(argv[0], argv.slice(1), { shell: false })`. 외부 문자열을 셸에 넘기지 않는다.
- **테스트 격리:** 테스트는 진짜 brew·npm·pnpm·pipx·`claude`를 실행하지 않는다(가짜 `Runner` 주입). 파일은 `mkdtemp`로 만든 임시 프로젝트에만 쓴다.
- **서버 주소:** `127.0.0.1`에만 묶는다.
- **인증:**
  - 모든 `/api/*` 요청에 토큰이 필요하다. 쿠키 `office_token`(HttpOnly, SameSite=Strict, Path=/) 또는 `Authorization: Bearer <토큰>` 헤더로 받는다.
  - 브라우저는 일회용 `?code=`로 처음 열고, 서버가 쿠키로 바꾼 뒤 `/`로 보낸다. 토큰은 URL에 남지 않는다.
  - Host는 `127.0.0.1:<포트>` 또는 `localhost:<포트>`만 받는다. Origin이 있으면 `http://127.0.0.1:<포트>` 또는 `http://localhost:<포트>`만 받는다. 둘 다 어기면 403이다.
- **`server.json`:** `.claude/harness-office/server.json`에 `{ "port", "token", "pid" }`를 권한 0600으로 쓴다. 토큰은 서버를 다시 띄워도 이 파일의 값을 다시 쓴다(브라우저 쿠키가 계속 맞게). 종료할 때 `pid`만 지우고 파일은 남긴다.
- **`.claude/harness-office/`:** 서버가 시작할 때마다 이 폴더에 내용이 `*`인 `.gitignore`를 둔다. 토큰이 사용자 저장소에 커밋되지 않게 한다.
- **안전장치 (ADR 0005):**
  - `.claude/settings.json`은 앱이 쓰지 않는다. 연결 끊기 deny는 `.claude/settings.local.json`의 `permissions.deny`에만 넣고 뺀다(ADR 0010 1번).
  - 깨진 JSON은 덮어쓰지 않고 거부한다. 사용자가 둔 다른 키와 규칙은 그대로 둔다.
  - 모든 파일 쓰기는 `assertWritable`(guard.ts)를 먼저 통과한다.
- **파일 위치:**
  - 팀 설정(커밋됨): `.claude/harness-team.json`
  - 이 컴퓨터만의 상태: `.claude/harness-office/local.json`(설치됨·연결 끊김 목록, gitignore)
  - 받은 편지함: `.claude/harness-office/inbox.txt`
  - 에이전트 파일: `.claude/agents/<직원 id>.md`(파일 이름과 `name`은 ASCII id. 한글 이름은 `description`에 둔다)
- **커밋된 테스트는 고치지 않는다(훅이 막는다).** 새 테스트 파일만 만든다. 기존 Mock 테스트(`tests/adapters`, `tests/ui`)는 이 플랜 내내 그대로 통과해야 한다.
- **화면 글은 한국어**이고, 오류 문구는 아래 각 Task에 적힌 그대로 쓴다.

## Review Focus

1. **인증을 빠뜨린 요청:**
   - 막아야 하는 것: 토큰 없음, 틀린 토큰, 남의 Origin, 바꿔치기한 Host(DNS 리바인딩).
   - `/api/call`과 `/api/events` 양쪽 다 403이어야 한다(Task 6).
2. **`settings.local.json`의 여러 모양:**
   - 파일 없음 → 만든다. 깨진 JSON → 거부하고 파일을 바꾸지 않는다.
   - 사용자의 `allow`·`deny`·다른 키 → 그대로 둔다.
   - 다시 연결 → 앱이 넣은 규칙만 뺀다(Task 2, Task 5).
3. **설치 명령이 실패(0이 아닌 종료):**
   - 도구가 설치됨으로 바뀌지 않고, 승인은 버려진다.
   - 화면에 이유와 "다시 요청"이 보인다(Task 3, Task 4, Task 5).
4. **서버 재시작이나 이벤트 연결 끊김:**
   - 브라우저가 다시 붙고 상태를 다시 읽어 옛 화면에 멈추지 않는다.
   - "push 뒤에 온 getState는 버린다" 규칙은 지킨다(Task 7).
5. **실행 명령 이름을 못 알아낸 직접 추가 CLI:**
   - 연결 끊기를 거부하고 "실행 명령 이름" 칸을 보인다. 아무것도 막지 않는 deny가 다시 생기면 안 된다(Task 2, Task 3, Task 4).

---

### Task 1: 서버 코드 자리와 경계

**Files:**
- Modify: `package.json`(개발 의존성 `@types/node@^24`, 스크립트), `tsconfig.json`(`types`에 `"node"` 추가)
- Create: `tests/boundary.test.ts`

**Interfaces:**
- Produces: 스크립트 `"build": "VITE_ADAPTER=remote vite build --outDir dist/web && vite build --ssr src/server/main.ts --outDir dist/server"`, `"office": "node dist/server/main.js"`. `dist/`는 이미 gitignore다.

- [ ] **Step 1: 실패하는 테스트.** `tests/boundary.test.ts`:
  - `src/domain`, `src/app`, `src/ui`, `src/adapters` 아래 모든 `.ts`/`.tsx` 파일을 읽는다.
  - 테스트 이름 `'브라우저 쪽 코드는 node: 모듈을 쓰지 않는다'`: `from 'node:`나 `require('node:`가 나오면 그 파일 경로를 담아 실패한다.
  - 같은 파일 안 둘째 테스트 `'src/server 밖에서는 src/server를 import하지 않는다'`.
  - 이 Task 시점에는 통과한다(경계를 먼저 고정하는 테스트). Step 2에서 일부러 `src/app/OfficeApi.ts`에 `import 'node:fs'`를 넣어 실패를 확인하고 되돌린다.
- [ ] **Step 2:** `pnpm vitest run tests/boundary.test.ts`. 일부러 넣은 import로 FAIL, 되돌리면 PASS.
- [ ] **Step 3:** `pnpm add -D @types/node@^24`(설치 스크립트 없음, `onlyBuiltDependencies`는 그대로). `tsconfig.json` `types`에 `"node"`, `package.json`에 위 두 스크립트를 넣는다.
- [ ] **Step 4:** `pnpm test`와 `pnpm exec tsc --noEmit -p .`가 통과한다.
- [ ] **Step 5: 커밋** `chore: 서버 코드 자리와 브라우저 경계 테스트`

### Task 2: 도메인 — deny 규칙, settings.local.json, 팀 파일, 에이전트 파일, 미리보기

**Files:**
- Modify: `src/domain/tools.ts`(`ToolEntry.bins?: string[]`, `denyRules`)
- Create: `src/domain/settingsLocal.ts`, `src/domain/teamFile.ts`, `src/domain/agentFile.ts`, `src/domain/previews.ts`
- Test: `tests/domain/backend-domain.test.ts`

**Interfaces:**
- Produces:
  - `denyRules(tool: ToolEntry): string[]`
    - MCP → `['mcp__<id>']`
    - 직접 추가 CLI → `bins.map(b => 'Bash(<b> *)')`. bins가 없거나 비면 `Error('실행 명령 이름을 몰라 연결을 끊을 수 없어요. 도구 창에서 이름을 적어 주세요')`.
    - 목록 안 CLI → `[denyRule(tool)]`
    - 기존 `denyRule`은 그대로 둔다(커밋된 테스트가 쓴다).
  - `isBinName(s: string): boolean` — `/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/`
  - `editDeny(text: string | null, add: string[], remove: string[]): string`
    - `text`는 지금 `settings.local.json` 내용이고, null이면 파일이 없다는 뜻이다.
    - JSON이 아니거나 최상위가 객체가 아니면 `Error('settings.local.json을 읽을 수 없어 고치지 않았어요')`를 던진다.
    - `permissions.deny`에 `add`를 중복 없이 더하고 `remove`를 뺀다. 다른 키는 그대로 둔다.
    - 결과는 들여쓰기 2칸에 끝 줄바꿈을 붙인 텍스트다.
  - `TEAM_FILE = '.claude/harness-team.json'`, `LOCAL_FILE = '.claude/harness-office/local.json'`
  - `interface TeamFileV1 { version: 1; teamSize: TeamSize | null; setupStep: number | null; setupAnswers: Record<string, { cardId?: string; text?: string }>; rooms: Room[]; staff: Employee[]; placements: Placement[]; runtimes: Runtime[]; customTools: ToolEntry[]; displayLevel: 1 | 2 | 3 }`
  - `interface LocalFileV1 { version: 1; installed: string[]; disconnected: string[] }`
  - `toFiles(state: OfficeState, setupAnswers: TeamFileV1['setupAnswers']): { team: TeamFileV1; local: LocalFileV1 }` — staff의 `activity`·`status`·`at`·`leaving`은 저장하지 않는다(`at`은 `home`으로 되돌린다).
  - `parseTeamFile(text: string): TeamFileV1`, `parseLocalFile(text: string): LocalFileV1`
    - `version`이 1이 아니거나 필수 키의 모양이 틀리면 `Error('<파일 경로>의 모양이 맞지 않아요: <키>')`를 던진다.
  - `agentPath(e: Employee): string` → `.claude/agents/<e.id>.md`
  - `agentMarkdown(e: Employee, limitTools: boolean): string`
    - 앞머리에 `name: <id>`, `description: <이름> (<역할 이름>, 하네스 오피스가 만듦)`, `model: <model 소문자>`를 둔다.
    - `limitTools`면 `tools: <BASE_TOOLS[role] + e.tools.map(id => 'mcp__' + id)를 쉼표로>` 줄도 둔다.
    - 본문은 역할 한 줄이다.
    - `BASE_TOOLS`(Claude 결정, 스파이크 07: `tools`를 적으면 기본 도구가 빠지므로 함께 적는다):
      - worker·operator: `Read, Grep, Glob, Edit, Write, Bash`
      - reviewer·advisor: `Read, Grep, Glob, Bash`
  - `previewAddEmployee(input: { role: Role; name: string; model: string; room: RoomId; id: string }, rooms: Room[]): string[]`
  - `previewAddRuntime(rt: Runtime): string[]`
  - `previewRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>, rooms: Room[], staff: Employee[]): string[]`
  - 세 미리보기 함수의 줄 모양은 지금 Mock의 preview 줄과 같게 둔다. 직원 파일 경로만 `agentPath`를 쓴다.

- [ ] **Step 1: 실패하는 테스트.**
  - `denyRules`
    - `ripgrep`처럼 bins가 `['rg']`인 직접 추가 CLI → `['Bash(rg *)']`
    - bins가 `['claude']`인 `@anthropic-ai/claude-code` → `['Bash(claude *)']`(패키지 이름 `claude-code`가 아님)
    - bins가 `[]` → 위 오류 문구로 throw
    - 목록 안 github → `['Bash(gh *)']`, MCP notion → `['mcp__notion']`
  - `editDeny`
    - `null` → `{"permissions":{"deny":["Bash(gh *)"]}}`를 담은 텍스트
    - 다른 키가 있는 객체: `{"model":"x","permissions":{"allow":["Read"],"deny":["Bash(rm *)"]}}`에서 `Bash(gh *)`를 더했다가 뺀다 → `model`·`allow`·`Bash(rm *)`가 남는다
    - `'{nope'` → throw
    - `'[]'` → throw
  - `parseTeamFile(JSON.stringify(toFiles(state, {}).team))`로 되돌린 값이 rooms·staff(`home` 기준)·placements·runtimes를 그대로 담는다. `version: 2` → throw.
  - `agentMarkdown`
    - `limitTools`인 reviewer의 tools가 `['notion']`일 때 `tools: Read, Grep, Glob, Bash, mcp__notion` 줄이 있다.
    - `limitTools=false`면 `tools:` 줄이 없다.
  - `previewAddEmployee` 결과에 `.claude/agents/<id>.md`가 들어간다.
- [ ] **Step 2:** `pnpm vitest run tests/domain/backend-domain.test.ts`. FAIL(모듈 없음).
- [ ] **Step 3:** 위 시그니처대로 구현한다. 도메인이라 `node:`는 쓰지 않는다.
- [ ] **Step 4:** 새 테스트와 전체 `pnpm test`가 PASS한다.
- [ ] **Step 5: 커밋** `feat: 백엔드 도메인 (deny 규칙, settings.local, 팀 파일, 에이전트 파일)`

### Task 3: OfficeCore와 Effects, Mock 옮기기, 계약 테스트

**Files:**
- Create: `src/app/effects.ts`, `src/app/OfficeCore.ts`, `tests/contract/contract.ts`(테스트 함수 모음, 파일 이름이 `.test.ts`가 아님), `tests/contract/mock.test.ts`
- Modify: `src/adapters/mock/MockOfficeApi.ts`(OfficeCore를 상속하는 얇은 클래스로), `src/app/OfficeApi.ts`(설명 한 줄, `setToolBins`)

**Interfaces:**
- Produces (`src/app/effects.ts`):
  ```ts
  export interface Effects {
    run(argv: string[]): Promise<void>;              // 실패하면 Error(이유)로 reject
    detectBins(tool: ToolEntry): Promise<string[]>;  // 못 알아내면 []
    setDeny(add: string[], remove: string[]): Promise<void>; // settings.local.json
    writeAgent(e: Employee, limitTools: boolean): Promise<void>;
    removeAgent(e: Employee): Promise<void>;
    save(state: OfficeState, setupAnswers: TeamFileV1['setupAnswers']): Promise<void>;
    deliver(text: string): Promise<void>;            // 받은 편지함에 한 줄 더하기
    localIgnored(): Promise<boolean>;                // settings.local.json이 gitignore 되어 있는가 (Mock은 true)
  }
  ```
- Produces (`src/app/OfficeCore.ts`): `class OfficeCore implements OfficeApi`
  - `constructor(state: OfficeState, effects: Effects, setupAnswers?: TeamFileV1['setupAnswers'])`
  - `protected set(patch)`: 상태를 바꾸고 알리고 저장을 예약한다. 저장 실패는 기록(log)에 `'저장하지 못했어요: <이유>'`로 남긴다.
    - 저장은 한 번에 하나만 돈다. 도는 중에 또 바뀌면 끝난 뒤 가장 최근 상태로 한 번 더 저장한다.
    - `flush(): Promise<void>`는 예약된 저장이 끝날 때까지 기다린다(테스트와 서버 종료용).
  - `protected append(key: string, line: string)`: 콘솔·도구 기록 버퍼. 플랜 07이 쓴다.
  - Mock의 검사·Pending·approve·방·직원·배치 로직은 이 클래스로 옮긴다. 승인의 `apply`는 `() => Promise<void>`다.
  - 바깥 일은 아래 지점에서만 `effects`를 부른다:
    - 설치: `run(install.argv)`. 그다음 직접 추가 CLI면 `detectBins`의 결과를 `bins`에 넣는다.
    - 삭제: `run(uninstallArgv)`. 끊긴 도구였으면 이어서 `setDeny([], denyRules(tool))`로 그 규칙도 뺀다.
    - 끊기·다시 연결: `setDeny(denyRules(tool), [])` / `setDeny([], denyRules(tool))`
    - 직원 파일: Claude Code 직원(`limitTools`인 런타임)만 파일을 가진다. 코디네이터는 메인 세션이라 파일이 없다.
      - 시작 설정이 끝날 때 기본 직원 모두에게 `writeAgent`를 한다.
      - approve 하나가 직원의 `tools`·`model`·`tool`을 바꾸면, 바뀐 직원마다 `writeAgent`를 한다. 해당하는 경우: 직원 추가, 역할 변경, 도구 토글, MCP 설치, 연결 끊기, 다시 연결, 삭제.
      - Claude Code가 아닌 프로그램으로 바꾸면 `removeAgent`를 한다.
    - 내보내기: `removeAgent`
    - `sendToCoordinator`: `deliver`
  - effects가 실패하면 상태를 바꾸지 않고, 그 이유로 approve를 reject한다.
  - 시작 설정 결재의 답(`cardId` 또는 `text`)은 `setupAnswers[<설정 id>]`에 적고 `save`로 남긴다.
- Produces (`OfficeApi`):
  - `setToolBins(toolId: string, bins: string[]): Promise<void>`
    - 직접 추가 CLI가 아니면 `Error('직접 추가한 CLI만 이름을 적을 수 있어요')`
    - `isBinName`을 못 넘으면 `Error('쓸 수 없는 명령 이름이에요: <이름>')`
  - `watchConsole`·`watchToolLog` 위 설명 줄: `구독하자마자 지금까지 쌓인 줄을 한 번 보낸다(subscribe와 다르다).`
  - 연결 끊기 미리보기는 `['.claude/settings.local.json', ...denyRules(tool).map(r => 'permissions.deny += "' + r + '"')]`다. 다시 연결은 `-=`다.
- Produces (`MockOfficeApi`):
  - 생성자 옵션, `ran`, `tick`, `start`, 시뮬레이션, `sendToCoordinator`의 가짜 답, `failSend`는 그대로 둔다.
  - `MockEffects`는 `run`이면 `ran.push(argv)`를 하고, `detectBins`면 `[tool.name]`을 돌려주며, 나머지는 아무것도 하지 않는다.
- Produces (`tests/contract/contract.ts`):
  - `export function officeContract(name: string, make: () => Promise<{ api: OfficeApi; cleanup(): Promise<void> }>): void`

- [ ] **Step 1: 계약 테스트 작성** (`officeContract` 안, 각 테스트가 `make()`로 새로 만든다. 시작 상태는 "시작 설정 끝, github 설치됨"이 되게 `make`가 맞춘다):
  - `'subscribe는 지금 상태를 바로 보내지 않는다'`: 구독 직후 호출 0번.
  - `'watchConsole은 구독하자마자 지금 버퍼를 보낸다'`: 첫 호출의 값이 `[]`.
  - `'모르는 승인 id는 거절'`: `approve('nope')` reject, 메시지에 `모르는 승인`이 들어간다.
  - `'같은 승인은 두 번 못 쓴다'`.
  - `'적용이 실패한 승인은 버려진다'`:
    - github 끊기 Pending을 둘 만든다(p1, p2).
    - p1을 approve한다.
    - p2를 approve하면 `연결된 도구가 아니에요`로 reject된다.
    - p2를 한 번 더 approve하면 `모르는 승인`으로 reject된다.
  - `'연결 끊기 미리보기는 settings.local.json과 규칙을 보인다'`: preview에 `.claude/settings.local.json`과 `Bash(gh *)`가 있다.
  - `'setToolBins: 목록 안 도구는 거절'`: `setToolBins('github', ['gh'])` reject.
- [ ] **Step 2:** `tests/contract/mock.test.ts`에서 `officeContract('mock', async () => ({ api: new MockOfficeApi({ setupDone: true }), cleanup: async () => {} }))`. `pnpm vitest run tests/contract`. FAIL(settings.local 문구, setToolBins 없음).
- [ ] **Step 3:** `effects.ts`, `OfficeCore.ts`를 만들고 Mock을 그 위로 옮긴다. 기존 `MockOfficeApi`의 private 도우미는 OfficeCore의 protected로 옮긴다.
- [ ] **Step 4:** `pnpm test`가 PASS한다. 기존 `tests/adapters`·`tests/ui`는 하나도 고치지 않고 통과해야 한다.
- [ ] **Step 5: 커밋** `refactor: OfficeCore와 Effects로 나누고 계약 테스트 추가`

### Task 4: 화면 — 오류 표시, 다시 요청, 입력 창의 "바뀔 것", 명령 이름 칸

**Files:**
- Modify: `src/ui/InboxWindow.tsx`, `src/ui/ToolWindows.tsx`, `src/ui/StaffWindows.tsx`, `src/ui/RoomWindows.tsx`, `src/ui/FormWindow.tsx`(필요하면 `preview` 자리)
- Test: `tests/ui/backend-ui.test.tsx`

**Interfaces:**
- Consumes: Task 2의 `previewAddEmployee`·`previewAddRuntime`·`previewRemoveRooms`, Task 3의 `setToolBins`, `ToolEntry.bins`

- [ ] **Step 1: 실패하는 테스트** (Mock에 메서드를 갈아 끼워 실패를 만든다):
  - `'결재함 답이 거절되면 이유를 보인다'`
    - `api.answer`를 `Error('서버가 거절했어요')`로 reject하게 한다.
    - 카드를 누르면 `role=alert`에 `서버가 거절했어요`가 보이고, 버튼이 다시 눌린다.
  - `'승인 실패 뒤 다시 요청'`
    - 도구 창의 연결 끊기에서 `approve`를 한 번만 `Error('명령이 실패했어요: exit 1')`로 reject하게 한다.
    - "실행"을 누르면 그 문구와 `다시 요청` 버튼이 보인다.
    - `다시 요청`을 누르면 `requestDisconnect`가 한 번 더 불리고, 새 미리보기가 보인다.
  - `'직원 추가 창은 입력에 맞춰 바뀔 것을 보인다'`
    - 이름에 `새리뷰어`를 치면 창 안에 `.claude/agents/`로 시작하는 줄이 보인다.
    - 버튼 한 번으로 추가된다(기존 테스트와 같은 동작).
  - `'명령 이름을 모르는 직접 추가 CLI는 이름 칸을 보인다'`
    - bins가 `[]`인 직접 추가 도구의 창에 `실행 명령 이름` 입력칸이 보인다.
    - `rg`를 적고 저장하면 `setToolBins(id, ['rg'])`가 불린다.
- [ ] **Step 2:** `pnpm vitest run tests/ui/backend-ui.test.tsx`. FAIL.
- [ ] **Step 3: 구현.**
  - InboxWindow의 `run`에 catch를 넣어 오류를 `role=alert`로 보인다.
  - `Confirm`이 실패하면 오류와 함께 `다시 요청`(받은 `retry` 콜백)을 보인다.
  - 요청 창(ToolWindows의 요청 패턴, 내보내기)은 `retry`로 request를 다시 부른다.
  - 직원·다른 AI·방 제거 창은 위 미리보기 함수로 "바뀔 것" 목록을 입력에 맞춰 그린다. 직원 id 자리는 `'(새 id)'`로 보인다.
- [ ] **Step 4:** 새 테스트와 전체 `pnpm test`가 PASS한다.
- [ ] **Step 5: 커밋** `feat: 화면 오류 표시, 다시 요청, 바뀔 것 미리보기, 명령 이름 칸 (#13)`

### Task 5: NodeEffects — 명령 실행, 실행 파일 이름 알아내기, 파일 쓰기

**Files:**
- Create: `src/server/runner.ts`, `src/server/files.ts`, `src/server/nodeEffects.ts`, `src/server/loadState.ts`
- Test: `tests/server/node-effects.test.ts`, `tests/contract/core-node.test.ts`(둘 다 맨 위 `// @vitest-environment node`)

**Interfaces:**
- Produces:
  - `interface Runner { run(argv: string[], opts: { cwd: string; timeoutMs?: number }): Promise<{ code: number; stdout: string; stderr: string }> }`
  - `spawnRunner: Runner`
    - `spawn(argv[0], argv.slice(1), { cwd, shell: false })`로 실행하고, 기본 시간 제한은 300000ms다.
    - 시간이 넘으면 종료하고 `code: -1`을 돌려준다.
  - `class ProjectFiles`
    - `constructor(root: string)`
    - `read(rel: string): Promise<string | null>` — 파일이 없으면 null
    - `write(rel: string, text: string, mode?: number): Promise<void>`
      - `assertWritable(rel)`를 통과해야 한다.
      - 임시 파일(이름에 pid와 순번을 넣어 겹치지 않게)에 쓴 뒤 rename한다. 디렉터리가 없으면 만든다.
    - `remove(rel: string): Promise<void>` — 파일이 없어도 오류가 아니다
  - `nodeEffects(root: string, runner: Runner): Effects`
    - `run`: 종료 코드가 0이 아니면 `Error('명령이 실패했어요 (' + argv.join(' ') + ', 종료 코드 ' + code + '): ' + stderr의 마지막 200자)`
    - `detectBins` (ADR 0010 2번):
      - npm·pnpm: `['npm', 'view', pkg, 'bin', '--json']`
        - 결과가 객체면 키들을 쓴다.
        - 결과가 문자열이면 scope를 뺀 패키지 이름 하나를 쓴다.
      - brew: `['brew', 'list', '--formula', pkg]` — 줄 중 `/bin/`을 담은 경로의 basename
      - pipx: `['pipx', 'list', '--json']` — `venvs[pkg].metadata.main_package.apps`
      - 결과 중 `isBinName`을 못 넘는 것은 버린다.
      - 명령이 실패하거나 결과를 읽지 못하면 `[]`
    - `setDeny`: `settings.local.json`을 읽어 `editDeny` 결과로 쓴다. 깨진 파일이면 그 오류로 reject하고 쓰지 않는다.
    - `localIgnored(): Promise<boolean>`(Task 3의 `Effects`에 있음): `['git', 'check-ignore', '-q', '.claude/settings.local.json']`가 0이면 true다. git 저장소가 아니면 true로 본다.
      - OfficeCore는 연결 끊기 미리보기를 만들 때 이 값이 false면 `warn`에 `settings.local.json이 .gitignore에 없어요. 커밋하면 다른 사람에게도 적용돼요`를 넣는다.
    - `writeAgent`/`removeAgent`: `agentPath`, `agentMarkdown`
    - `save`: `toFiles`의 두 파일을 쓴다.
    - `deliver`: `inbox.txt`에 `text`의 줄바꿈을 공백으로 바꾼 한 줄을 붙인다.
  - `loadState(root: string, runner: Runner): Promise<{ state: OfficeState; setupAnswers: TeamFileV1['setupAnswers'] }>`
    - 팀 파일이 없으면 Mock의 "시작 설정 전" 상태와 같은 모양으로 시작한다. 다만 `usage`는 모두 null이고, `installed`는 이 컴퓨터에서 알아낸 값이다.
    - 팀 파일이 깨졌으면 `parseTeamFile`의 오류를 그대로 reject한다(서버가 시작하지 않는다).
    - `installed`는 `local.json`이 있으면 그 값이다. 없으면 목록 도구마다 다음처럼 알아낸다.
      - CLI: `['which', install.argv.at(-1)]`
      - MCP: `['claude', 'mcp', 'get', id]`
      - 종료 코드가 0이면 설치됨이다.

- [ ] **Step 1: 실패하는 테스트** (`FakeRunner`는 `argv.join(' ')` → `{code, stdout, stderr}` 표로 답하고 받은 argv를 기록한다. 루트는 `mkdtemp`):
  - `'설치 실패면 도구가 설치됨이 되지 않고 이유를 알린다'`
    - `brew install ripgrep`가 code 1, stderr `boom`이다.
    - approve가 `종료 코드 1`과 `boom`을 담아 reject된다.
    - `getState().installed`에 ripgrep이 없다.
  - `'npm 패키지의 bin 키로 명령 이름을 알아낸다'`
    - `npm view @anthropic-ai/claude-code bin --json` → `{"claude":"cli.js"}`
    - 직접 설치 후 그 도구의 `bins`가 `['claude']`이고, 끊기 미리보기에 `Bash(claude *)`가 있다.
  - `'brew와 pipx 결과에서도 이름을 읽는다'`: 각각 정해 둔 출력에서 `['rg']`, `['black']`
  - `'이름을 못 알아내면 끊기를 거절한다'`: bin 조회가 code 1이면 `bins`가 `[]`이고, `requestDisconnect`가 Task 2의 오류 문구로 reject된다.
  - `'끊기·다시 연결은 settings.local.json만 바꾸고 다른 키를 지킨다'`
    - 미리 `{"permissions":{"allow":["Read"],"deny":["Bash(rm *)"]},"x":1}`를 둔다.
    - 끊기 → `Bash(gh *)`가 더해진다.
    - 다시 연결 → 처음 내용과 같은 객체로 돌아간다.
    - `.claude/settings.json`은 만들어지지 않는다.
  - `'깨진 settings.local.json은 그대로 두고 거절'`: 내용 `{oops`인 채로 끊기 approve가 reject되고, 파일 내용은 그대로다.
  - `'직원 추가는 에이전트 파일을, 내보내기는 삭제를'`
  - `'상태 변경은 팀 파일과 local.json에 저장되고 다시 읽힌다'`: 방을 하나 추가한 뒤 `loadState`로 다시 읽으면 그 방이 있다.
  - `'깨진 팀 파일이면 loadState가 거절'`
  - `'MCP를 설치하면 리뷰어 에이전트 파일에 mcp__<id>가 생긴다'`
  - `'Codex로 바꾼 직원은 에이전트 파일이 지워진다'`
  - `'끊긴 도구를 삭제하면 settings.local.json의 그 규칙도 빠진다'`
  - `'연달아 바뀌어도 마지막 상태가 저장된다'`: approve 셋을 기다리지 않고 연달아 부른 뒤 `flush()` → 팀 파일이 마지막 상태와 같다.
  - `'gitignore에 없는 settings.local.json이면 끊기 미리보기에 경고'`: `git check-ignore`가 code 1.
- [ ] **Step 2:** `tests/contract/core-node.test.ts`에서 임시 프로젝트를 만든다.
  - 팀 파일은 시작 설정이 끝난 상태로 미리 쓰고, `local.json`의 installed는 `['github']`로 둔다.
  - 거기에 `officeContract('core+node', …)`를 돌린다. FakeRunner는 모든 명령에 code 0을 돌려준다.
  - `pnpm vitest run tests/server tests/contract`. FAIL.
- [ ] **Step 3:** 구현한다.
- [ ] **Step 4:** PASS, 전체 `pnpm test` PASS.
- [ ] **Step 5: 커밋** `feat: NodeEffects — 명령 실행, 명령 이름 알아내기, 파일 쓰기`

### Task 6: HTTP 서버와 보안

**Files:**
- Create: `src/server/http.ts`, `src/server/main.ts`
- Test: `tests/server/http.test.ts`(`// @vitest-environment node`)

**Interfaces:**
- Consumes: `OfficeCore`, `nodeEffects`, `loadState`, `ProjectFiles`
- Produces:
  - `startServer(opts: { api: OfficeApi; webRoot: string | null; token: string; port?: number }): Promise<{ port: number; issueCode(): string; close(): Promise<void> }>`
    - `127.0.0.1`에 묶는다. 포트 0이면 OS가 고른다.
  - 길:
    - `GET /?code=<일회용>`: 맞으면 쿠키를 심고 `302 /`. 코드는 한 번 쓰면 버리고 60초 뒤 만료된다. 틀린 코드는 403이다.
    - `GET /`·정적 파일: `webRoot`에서 내준다. 인증이 필요하고, 쿠키가 없으면 403에 안내 한 줄을 보인다.
    - `POST /api/call`
      - 본문은 `{ method, args }`이고, 응답은 `{ ok: true, value }` 또는 `{ ok: false, error }`다.
      - `method`는 `OfficeApi`의 Promise 메서드 목록(`CALLABLE`, 서버 코드에 상수로 둠)에 있어야 한다. 없으면 400이다.
      - 본문은 1MB를 넘으면 413이다.
    - `GET /api/events`: `text/event-stream`이다. `event: state`로 상태가 바뀔 때마다 전체 상태를 보내고, 15초마다 주석 줄로 살아 있음을 알린다.
    - `GET /api/watch?kind=console|tool&id=<id>`: `event: lines`로 watch 콜백 값을 보낸다.
    - `GET /api/health`: 인증이 필요하고 `{ ok: true }`를 돌려준다.
    - `POST /api/code`: Bearer 토큰만 받고(쿠키로는 안 됨), `{ code }`로 새 일회용 코드를 돌려준다.
  - `close()`는 열린 이벤트 스트림까지 끊는다(`server.closeAllConnections()`).
  - 보안 헤더: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, CSP `default-src 'self'`. CORS 헤더는 보내지 않는다.
  - `main.ts`: `node dist/server/main.js [--project <폴더>]`(기본은 현재 폴더)
    - `server.json`의 pid가 살아 있고 `GET /api/health`(Bearer 토큰)가 응답하면 새로 띄우지 않는다. 대신 `POST /api/code`(Bearer 토큰)로 새 일회용 코드를 받아 "이미 실행 중"과 함께 그 주소를 출력한다.
    - 아니면 `server.json`의 토큰(없으면 `crypto.randomBytes(32)`의 hex)으로 서버를 띄우고 `server.json`을 0600으로 쓴다.
    - `.claude/harness-office/.gitignore`(내용 `*`)를 둔다.
    - 마지막에 `http://127.0.0.1:<포트>/?code=<코드>`를 한 줄로 출력한다.
    - 종료 신호를 받으면 `server.json`에서 `pid`만 지운다(토큰은 남긴다).

- [ ] **Step 1: 실패하는 테스트** (`startServer`에 Mock을 넣고 포트 0으로 띄운다):
  - `'토큰 없이 /api/call과 /api/events는 403'`
  - `'틀린 Bearer 토큰은 403'`
  - `'남의 Origin은 403'`: `Origin: http://evil.example`
  - `'바꿔치기한 Host는 403'`: `Host: evil.example:<포트>`
  - `'일회용 코드는 쿠키로 바뀌고 두 번째는 403'`: `Set-Cookie`에 `HttpOnly`와 `SameSite=Strict`가 있다.
  - `'목록에 없는 method는 400'`: `{"method":"constructor"}`
  - `'call은 OfficeApi 결과와 오류를 그대로 돌려준다'`: `getState`는 ok, `approve('nope')`는 `ok:false`이고 error에 `모르는 승인`이 들어간다.
  - `'events는 상태가 바뀌면 state를 보낸다'`: 쿠키로 스트림을 연 뒤 `addRoom`을 부르면, 새 방이 든 `event: state`가 도착한다.
  - `'127.0.0.1에만 묶인다'`: `server.address().address === '127.0.0.1'`
  - `'api/code는 Bearer로만 새 코드를 준다'`: 쿠키로는 403, Bearer로는 받은 코드로 쿠키를 얻는다.
  - `'close는 열린 이벤트 스트림이 있어도 끝난다'`.
- [ ] **Step 2:** `pnpm vitest run tests/server/http.test.ts`. FAIL.
- [ ] **Step 3:** `node:http`로 구현한다. 토큰 비교는 `crypto.timingSafeEqual`로 한다.
- [ ] **Step 4:** PASS, 전체 `pnpm test` PASS.
- [ ] **Step 5: 커밋** `feat: 로컬 서버 (127.0.0.1, 일회용 코드→쿠키, Host·Origin 검사)`

### Task 7: RemoteOfficeApi와 브라우저 연결

**Files:**
- Create: `src/adapters/remote/RemoteOfficeApi.ts`
- Modify: `src/main.tsx`
- Test: `tests/contract/remote.test.ts`(`// @vitest-environment node`), `tests/adapters/remote-reconnect.test.ts`(`// @vitest-environment node`)

**Interfaces:**
- Consumes: Task 6의 길과 응답 모양
- Produces:
  - `class RemoteOfficeApi implements OfficeApi`
    - `constructor(opts?: { base?: string; fetch?: typeof fetch; headers?: Record<string, string>; retryMs?: number })`
    - 브라우저에서는 기본값(같은 출처, 쿠키)을 쓰고, 테스트는 `base`와 `headers: { authorization: 'Bearer …' }`를 넣는다.
  - Promise 메서드는 `POST /api/call`로 보낸다. `ok:false`면 `Error(error)`로 reject한다.
  - `subscribe`: 첫 구독 때 `fetch('/api/events')`의 본문 스트림을 줄 단위로 읽어 `event: state`를 콜백에 넘긴다(EventSource를 쓰지 않는다).
    - 스트림이 끝나거나 오류가 나면 `retryMs`(기본 1000) 뒤 다시 연다.
    - 다시 연 직후 `getState()`를 불러 그 결과를 구독자에게 한 번 보낸다(재시작 동안 놓친 변경을 채운다).
    - 다시 열 때 401·403이면 재시도를 멈추고, 구독자 상태의 `log`에 대화 줄 `서버 주소가 바뀌었어요. 터미널의 새 주소로 다시 열어 주세요`를 더해 한 번 보낸다.
    - 마지막 구독이 풀리면 스트림을 닫는다.
  - `watchConsole`·`watchToolLog`: `/api/watch`를 같은 방식으로 읽는다.
  - `main.tsx`: `import.meta.env.VITE_ADAPTER === 'remote'`면 `new RemoteOfficeApi()`, 아니면 지금처럼 `MockOfficeApi` + `start()`다(`pnpm dev`는 Mock 그대로).

- [ ] **Step 1: 실패하는 테스트.**
  - `remote.test.ts`: 임시 프로젝트 위의 `OfficeCore + nodeEffects(FakeRunner)`로 `startServer`를 띄운다. `officeContract('remote', …)`를 `RemoteOfficeApi({ base, headers: Bearer })`로 돌린다.
  - `remote-reconnect.test.ts`의 `'서버가 다시 뜨면 다시 붙고 상태를 다시 읽는다'`:
    - 서버 A를 띄우고 subscribe한 뒤 닫는다.
    - 같은 포트, 같은 토큰으로 서버 B를 띄운다. B의 상태에는 방이 하나 더 있다.
    - 3초 안에 구독자가 그 방이 든 상태를 받는다.
  - `'토큰이 바뀐 서버면 재시도를 멈추고 안내한다'`: B를 다른 토큰으로 띄우면, 구독자가 그 안내 줄이 든 상태를 받고 이후 요청이 더 가지 않는다.
- [ ] **Step 2:** `pnpm vitest run tests/contract tests/adapters/remote-reconnect.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다.
- [ ] **Step 4:** PASS, 전체 `pnpm test`와 `pnpm exec tsc --noEmit -p .`가 PASS한다.
- [ ] **Step 5: 커밋** `feat: RemoteOfficeApi (fetch + 스트림 이벤트, 다시 붙기)`

### Task 8: 빌드, 실제 서버 스모크, 문서

**Files:**
- Create: `tests/e2e-server/server.spec.ts`, `playwright.server.config.ts`(`webServer` 없음, `testDir: 'tests/e2e-server'`, timeout 60000)
- Modify: `README.md`(실행 방법, 진행 표, 다음에 할 일에 플랜 07·08)

**Interfaces:**
- Consumes: `pnpm build`, `pnpm office`

- [ ] **Step 1: 스모크 테스트.** `tests/e2e/server.spec.ts`:
  - `beforeAll`:
    - `mkdtemp` 프로젝트를 만들고, 시작 설정이 끝난 팀 파일과 `local.json`의 installed `[]`를 쓴다. installed가 이미 있으므로 감지 명령은 돌지 않는다.
    - `node dist/server/main.js --project <tmp>`를 띄우고, 출력의 URL을 읽는다.
  - 테스트 `'실제 서버로 열고 방을 추가하면 팀 파일에 남는다'`:
    - 그 URL로 연다. 사무실이 보인다(`region` 대표실).
    - 건설 메뉴 방 탭에서 방을 하나 추가한다.
    - `<tmp>/.claude/harness-team.json`에 그 방 이름이 있다.
  - `afterAll`: 서버를 멈추고 임시 폴더를 지운다. 브라우저 창을 닫는다(하네스 웹·앱 규칙).
  - 이 테스트는 패키지를 설치하지 않는다.
- [ ] **Step 2:** `package.json`에 `"e2e:server": "pnpm build && playwright test -c playwright.server.config.ts"`를 더하고 `pnpm e2e:server`. 처음에는 FAIL(빌드나 연결 문제가 있으면 여기서 드러난다), 고친 뒤 PASS.
  - dev 서버를 띄우지 않으므로 5173의 다른 dev 서버와 부딪히지 않는다.
  - 첫 빌드 뒤 `grep -r 'data:' dist/web`에 걸리는 것이 있으면 CSP에 `img-src 'self' data:`를 더한다(스프라이트가 깨지지 않게).
- [ ] **Step 3: README.**
  - "실제 서버로 열기"에 `pnpm build`와 `pnpm office -- --project <폴더>`를 적고, 출력된 주소를 브라우저로 연다고 쓴다.
  - 진행 표에 "백엔드 1(서버·실제 어댑터) 완료"를 넣는다.
  - "다음에 할 일"에 플랜 07(신호)·08(다른 AI·플러그인)을 넣는다.
- [ ] **Step 4:** `pnpm test`, `pnpm exec tsc --noEmit -p .`, `pnpm e2e`, `pnpm e2e:server`가 모두 PASS한다.
- [ ] **Step 5: 커밋** `test: 실제 서버 스모크와 실행 안내`
