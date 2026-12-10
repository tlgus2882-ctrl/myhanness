# 사무실 화면 스파이크 4개 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사무실 화면 설계가 기대는 미확인 가정 네 가지(다른 AI의 진행 출력, 사용 한도 출처, 세션에 말 넣기, 서브에이전트 MCP 제한)를 실제로 확인하고 결과를 문서로 남긴다.

**Architecture:** 스파이크는 버리는 코드다. `spikes/<번호>-<이름>/`에 최소 코드만 두고 테스트는 쓰지 않는다. 결과는 `docs/spikes/<번호>-<이름>.md`에 "질문 / 한 일 / 관찰 / 결론 / 설계에 미치는 영향" 다섯 칸으로 적는다. 결론이 설계와 다르면 [ADR 0009](../../adr/0009-office-tycoon-ui.md) "결과"에 한 줄을 더한다. 프로토타입 2차(플랜 05)는 이 결과를 기다리지 않는다: 포트는 결과와 상관없이 같은 모양이고(설계 "리뷰 후 Claude가 정한 것"), 결과는 백엔드 플랜이 쓴다.

**Tech Stack:** Node.js 24, Claude Code 2.1.335 이상, 다른 AI CLI 하나(Gemini CLI 권장)

**Spec:** `docs/superpowers/specs/2026-12-10-office-tycoon-ui-design.md` ("먼저 확인할 것"), 앞선 스파이크 결과 `docs/spikes/01-mcp-wait.md`, `docs/spikes/03-hooks.md`

## Global Constraints

- 스파이크 코드는 `spikes/` 밖으로 나가지 않고, 제품 코드가 import하지 않는다
- 훅·MCP·에이전트 등록은 스크래치 프로젝트에서 하고, 이 저장소의 `.claude/settings.json`과 사용자 전역 설정(`~/.claude.json`, `~/.claude/settings.json`)은 건드리지 않는다
- 새 CLI 설치는 설치 명령과 버전을 사용자에게 보여 주고 승인을 받은 뒤 한다
- 토큰, API 키, 세션 기록 원문, 사용량 숫자 원문은 결과 문서에 붙이지 않는다. 필드 이름과 형태만 적는다
- 결론이 "된다"이면 재현 명령을, "안 된다"이면 설계의 대체 경로가 실제로 되는지까지 적는다

## Review Focus

- 문서에만 있고 실제로 안 되는 경로를 "된다"고 적는 것 → 각 Task Step "관찰"은 직접 실행한 결과만 적는다
- 버전에 따라 달라지는 동작 → 결과 문서 첫 줄에 확인한 프로그램과 버전을 적는다

---

### Task 1: 다른 AI CLI의 비대화형 실행과 진행 출력 (설계 스파이크 0)

**Files:**
- Create: `docs/spikes/04-other-ai-cli.md`

- [ ] **Step 1:** Gemini CLI가 없으면 설치 명령과 버전을 보여 주고 승인 뒤 설치한다. 로그인은 사용자가 그 프로그램에서 직접 한다.
- [ ] **Step 2:** 스크래치 디렉터리에서 프롬프트 하나를 비대화형으로 실행한다(`gemini -p "…"` 형태). 끝나면 종료되는지, 종료 코드가 무엇인지 적는다.
- [ ] **Step 3:** JSON 출력 옵션(`--output-format json` 또는 줄 단위 스트림 옵션)이 있으면 켜고, 실행 중에 줄이 나오는지(실시간) 끝에 한 번만 나오는지, 도구 사용·파일 수정을 구분하는 필드가 있는지 적는다.
- [ ] **Step 4:** 결과 문서 결론에 "진행 신호: json(실시간) / json(끝에 한 번) / text" 중 하나와, 설계 21번의 `signal` 값에 넣을 것, 셸 없이 인자 배열로 실행할 수 있는지를 적는다.
- [ ] **Step 5: 커밋**

```bash
git add docs/spikes/04-other-ai-cli.md
git commit -m "spike: 다른 AI CLI 진행 출력 확인"
```

### Task 2: 5시간·주간 사용 한도 출처 (설계 스파이크 1)

**Files:**
- Create: `spikes/05-usage/statusline.mjs`, `docs/spikes/05-usage.md`

- [ ] **Step 1:** `statusline.mjs`는 stdin JSON을 받아 스크래치 디렉터리의 `statusline.jsonl`에 `Object.keys`(중첩은 점 경로)만 한 줄로 더하고, 표준 출력에 `ok` 한 줄을 낸다.
- [ ] **Step 2:** 스크래치 프로젝트의 `.claude/settings.json`에 `statusLine: {type: "command", command: "node <절대경로>/statusline.mjs"}`를 걸고 짧은 작업 두 번을 시킨다. 사용 한도(5시간·주간)에 해당하는 필드가 있는지 적는다.
- [ ] **Step 3:** Step 2에 없으면 `claude` CLI의 사용량 관련 명령·옵션(`claude --help`, `/usage` 출력 형태)과 OAuth 사용량 정보가 로컬 파일에 남는지 확인한다. 값은 적지 않고 위치와 형태만 적는다.
- [ ] **Step 4:** 결론에 "읽을 수 있는 경로와 갱신 주기" 또는 "공식 경로 없음 → 화면은 `null`(알 수 없음)"을 적는다. 없음이면 ADR 0009 결과에 "스파이크 05: 사용 한도는 알 수 없음으로 시작" 한 줄을 더한다.
- [ ] **Step 5: 커밋**

```bash
git add spikes/05-usage docs/spikes/05-usage.md docs/adr/0009-office-tycoon-ui.md
git commit -m "spike: 사용 한도 출처 확인"
```

### Task 3: 앱에서 보낸 말을 실행 중인 메인 세션에 넣기 (설계 스파이크 2)

**Files:**
- Create: `spikes/06-deliver/stop-hook.mjs`, `docs/spikes/06-deliver.md`

- [ ] **Step 1:** 공식 경로부터 본다: Claude Code 문서와 `claude --help`에서 실행 중인 세션에 메시지를 넣는 방법(원격 입력, SDK 세션 이어 쓰기 등)이 있는지. 있으면 스크래치 세션에 한 번 넣어 보고 재현 명령을 적는다.
- [ ] **Step 2:** `stop-hook.mjs`: 스크래치 디렉터리의 `inbox.txt`가 비어 있지 않으면 내용을 읽어 비우고 `{"decision":"block","reason":"사용자가 앱에서 보낸 말: <내용>"}`를 출력, 비어 있으면 아무것도 안 낸다. 스크래치 프로젝트 `Stop` 훅에 건다.
- [ ] **Step 3:** 세션이 작업 중일 때 `inbox.txt`에 한 줄을 쓰고, 차례가 끝날 때 Claude가 그 말을 읽고 이어서 답하는지 본다. 세션이 쉬고 있을 때(차례가 이미 끝남)는 어떻게 되는지도 적는다.
- [ ] **Step 4:** `docs/spikes/01-mcp-wait.md`의 결재 MCP가 다음 호출 결과에 쌓인 말을 함께 돌려주는 방식(후보 3)이 가능한지 그 결과를 근거로 적는다(새로 실행하지 않아도 된다).
- [ ] **Step 5:** 결론에 세 후보 각각 "된다/안 된다/조건부"와 추천 하나, 쉬고 있는 세션에 보낼 때 화면이 보일 문구를 적는다.
- [ ] **Step 6: 커밋**

```bash
git add spikes/06-deliver docs/spikes/06-deliver.md
git commit -m "spike: 메인 세션에 말 넣기 확인"
```

### Task 4: 서브에이전트 `tools` 제한이 MCP에도 걸리는지 (설계 스파이크 3)

**Files:**
- Create: `docs/spikes/07-agent-tools.md`

- [ ] **Step 1:** 스크래치 프로젝트에 MCP 서버 하나(스파이크 01의 `spikes/01-mcp-wait/server.mjs` 재사용)를 `--scope local`로 등록한다.
- [ ] **Step 2:** `.claude/agents/limited.md`에 `tools: Read, Grep`만 두고, `.claude/agents/open.md`에는 `tools: Read, mcp__spike-wait__ask_decision`을 둔다.
- [ ] **Step 3:** 각 에이전트에게 그 MCP 도구를 부르라고 시킨다. limited는 못 부르고 open은 부르는지, `mcp__<서버>` 처럼 서버 단위 표기가 되는지 적는다.
- [ ] **Step 4:** 스크래치 `.claude/settings.json`의 `permissions.deny`에 `mcp__spike-wait`를 넣고 open이 여전히 부를 수 있는지 본다(설계 32번 "연결 끊기"의 근거).
- [ ] **Step 5:** 결론에 "직원별 MCP 토글 가능/불가", "deny `mcp__<서버>`로 서버 전체 막기 가능/불가"를 적는다. 토글이 불가면 ADR 0009 결과에 "스파이크 07: 직원별 토글 없이 목록만" 한 줄을 더한다.
- [ ] **Step 6: 커밋**

```bash
git add docs/spikes/07-agent-tools.md docs/adr/0009-office-tycoon-ui.md
git commit -m "spike: 서브에이전트 MCP 제한 확인"
```
