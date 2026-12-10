---
name: "my-harness"
description: "새 프로젝트를 시작하거나 기존 프로젝트에 내 하네스를 적용할 때 사용. 설정한 출처(노션 또는 HARNESS.md)의 하네스를 불러와 그 기준으로 진행한다고 먼저 알리고, 시작 설정부터 /brainstorm까지 안내한다."
---

# 내 하네스로 프로젝트 시작하기

프로젝트를 시작하기 전에 내 하네스 구조를 불러와 그 기준으로 진행한다. 모든 답변은 한국어로 한다. 아래에서 HARNESS.md는 "불러온 하네스 내용"을 뜻한다.

## 1. 하네스 불러오기

하네스의 출처는 설정 파일로 정한다. 프로젝트 `.claude/harness-source.json`을 먼저 보고, 없으면 사용자 `~/.claude/harness-source.json`을 본다(프로젝트 설정이 우선).

```json
{ "type": "notion", "page": "<노션 페이지 URL 또는 ID>" }
{ "type": "file", "path": "HARNESS.md" }
```

어떤 환경이든 아래 순서로 시도해 처음 성공한 곳에서 끝까지 읽는다.

1. 설정이 `notion`이면 설정의 `page`를 읽는다.
   - **Notion MCP 도구**가 있으면(예: `notion-fetch`) 그 페이지를 읽는다. 도구가 지연 로딩 목록에만 있으면 먼저 불러온다.
   - 셸을 쓸 수 있고 환경 변수 `NOTION_TOKEN`이 있으면 **Notion API**로 읽는다. `GET https://api.notion.com/v1/blocks/<페이지 ID>/children?page_size=100`을 헤더 `Authorization: Bearer $NOTION_TOKEN`, `Notion-Version: 2022-06-28`로 부른다. `has_more`가 true면 `start_cursor`로 이어서 읽고, 표와 목록 등 자식이 있는 블록(`has_children`)은 그 블록 ID로 다시 읽는다. 토큰 값은 출력하거나 파일에 적지 않는다.
2. 설정이 `file`이면 `path`의 파일을 읽는다.
3. 설정이 없거나 위에서 읽지 못하면 로컬 파일을 읽는다: 프로젝트 루트 `HARNESS.md` → `docs/HARNESS.md` → `~/.claude/HARNESS.md`. 설정한 노션을 못 읽어 여기로 왔다면 "노션을 못 읽어 로컬 사본(<버전>)으로 진행한다"고 알리고, 노션 연결 방법(아래)을 한 줄로 안내한다.
4. 그래도 없으면 묻는다: "플러그인의 `templates/HARNESS.md`(`${CLAUDE_PLUGIN_ROOT}/templates/HARNESS.md`)로 시작할까요, 내 노션을 연결할까요, HARNESS.md 파일을 지정할까요?" 답이 없으면 멈춘다. 기억이나 추측으로 하네스 내용을 채우지 않는다.

사용자가 고른 출처는 `.claude/harness-source.json`에 적는다. 템플릿으로 시작하면 `templates/HARNESS.md`를 프로젝트 루트에 `HARNESS.md`로 복사하고 `{ "type": "file", "path": "HARNESS.md" }`로 적는다.

노션 연결 방법(안내용):
- Claude Code: `claude mcp add --transport http notion https://mcp.notion.com/mcp` 후 `/mcp`에서 로그인한다.
- 토큰 방식: 노션 내부 통합(integration)을 만들고 해당 페이지에 연결한 뒤, 토큰을 `NOTION_TOKEN` 환경 변수로 둔다.

노션에서 읽었는데 프로젝트나 `~/.claude/`에 HARNESS.md가 있으면 버전(제목의 v1, v1.1 등)을 비교한다. 로컬 파일이 더 오래됐으면 노션 내용으로 갱신하자고 먼저 제안한다(묻지 않고 덮어쓰지 않는다).

## 2. 먼저 알리기

하네스를 읽은 직후, 다른 작업보다 먼저 이렇게 알린다.

> 이 프로젝트는 **내 하네스 구조 <읽은 버전>**(<읽은 곳: 노션 페이지 / 로컬 파일 경로 / 플러그인 템플릿>)을 기준으로 진행할게요. 시작 설정 → 도구 연결 → /brainstorm(ADR) → /writing-plans(이슈) → 시험판 → UI 프로토타입 → 백엔드 → MVP → 페르소나 테스트 → 개선 루프 순서예요.

## 3. 시작 설정 (HARNESS.md "1. 시작 설정")

프로젝트마다 정해야 하는 것만 한 번에 하나씩 묻는다. 이미 README나 대화에 답이 있으면 묻지 않는다.

0. **프로젝트 유형**: HARNESS.md의 유형 블록 중 무엇을 쓸지 고른다 (지금은 웹·앱 블록만 있음). 맞는 블록이 없으면 "아직 없는 유형 블록" 아이디어를 바탕으로 웹·앱 블록과 같은 항목의 새 블록을 사용자와 먼저 만들고, HARNESS.md에 추가하자고 제안한다.
1. **수준**: PoC(최소 기능)인지, 엔터프라이즈(클린 아키텍처·DDD)인지. 정해지면 README에 적는다.
2. **팀 규모**: 수준과 따로 묻는다. 큰 구성(코디네이터 → 오퍼레이터 → 워커, 그리고 어드바이저와 리뷰어)인지, 작은 구성(코디네이터 → 워커, 그리고 어드바이저와 리뷰어)인지. Claude가 추천을 같이 보인다. 이슈 묶음이 동시에 2개 이상 돌 것 같으면 큰 구성, 아니면 작은 구성을 추천한다. 정해지면 README와 `.claude/harness-team.json`에 적는다. `teamSize`는 `"small"` 또는 `"large"`다.

   ```json
   { "teamSize": "small" }
   ```
3. **저장소와 머지 방식**: 조직의 공개 저장소면 머지 큐, 개인의 비공개 저장소면 브랜치 보호(PR 체크 통과 필수 + 최신 상태 필수).

그다음 확인하고 설정한다.

- 역할별 기본 모델(실행 Sonnet, 어드바이저 Opus, 리뷰어 Sonnet), rtk, 포니테일이 설정돼 있는지 확인한다. 없으면 설치 방법을 보여 주거나, 사용자가 괜찮다고 하면 건너뛴다(다른 사람은 없을 수 있다).
- HARNESS.md의 공통 deny 목록과 고른 유형 블록의 추가 deny를 `.claude/settings.json`에 넣는다. 이미 파일이 있으면 기존 내용과 합치고, 무엇을 더했는지 보여 준다. 프로젝트에 맞게 더할 것(운영 DB 마이그레이션 명령 등)이 보이면 제안한다.
- 커밋된 테스트 보호 훅: `${CLAUDE_PLUGIN_ROOT}/hooks/protect-committed-tests.mjs`(플러그인 경로 `hooks/protect-committed-tests.mjs`)를 프로젝트 `.claude/hooks/`로 복사하고, `PreToolUse` 훅(matcher `Edit|Write|MultiEdit|NotebookEdit`, command `node "$CLAUDE_PROJECT_DIR/.claude/hooks/protect-committed-tests.mjs"`)을 `.claude/settings.json`에 합친다. 무엇을 더했는지 사용자에게 보여 준다.
- 컨텍스트 점검 훅: `${CLAUDE_PLUGIN_ROOT}/hooks/context-check.mjs`(플러그인 경로 `hooks/context-check.mjs`)도 프로젝트 `.claude/hooks/`로 복사하고, `Stop` 훅(`node "$CLAUDE_PROJECT_DIR/.claude/hooks/context-check.mjs"`)과 `PostCompact` 훅(`node "$CLAUDE_PROJECT_DIR/.claude/hooks/context-check.mjs" restore`)을 `.claude/settings.json`에 합친다. `.gitignore`에 `.claude/harness-office/`와 `.claude/settings.local.json`이 있는지 확인하고 없으면 더한다. 작업 끝에 70%면 compact를 묻고 80%면 자동 compact가 돈다고 알린다.
- `Edit(.github/workflows/**)` deny가 들어가므로 CI 워크플로는 사용자가 직접 고친다고 알린다. `.github/CODEOWNERS`에 `.github/workflows/**`의 리뷰어를 사용자로 두자고 제안한다.
- pnpm을 쓰면 설치 스크립트(postinstall 등)를 돌려도 되는 패키지만 `onlyBuiltDependencies`에 적는다.
- **최소 버전 확인**: HARNESS.md "2. 도구 연결 규칙"에 적힌 최소 버전(Claude Code, Node.js 등)과 지금 설치된 버전을 비교하고, 낮으면 올리자고 먼저 말한다. Context7을 쓰면 그 버전도 확인한다.

## 4. 도구 연결 (HARNESS.md "2. 도구 연결 규칙")

- 필요한 도구마다 CLI가 있으면 CLI로, 없으면 MCP로 설정한다. 둘 다 없으면 작업 전에 먼저 설정한다.
- 검색은 ripgrep을 쓰고, 언어·런타임 버전은 유형 블록의 "환경"대로 고정한다.
- 스킬을 주는 MCP 서버를 연결하면, `PreSkillShellCommand` 훅으로 사용자가 고른 출처(Superpowers 등)가 아닌 스킬이 불러올 때 실행하는 셸 명령을 막도록 설정한다.

## 5. 설계로 넘기기

시작 설정이 끝나면 `/brainstorm`(superpowers:brainstorming)으로 넘긴다. brainstorm 세션에서 질문하며 결정과 이유를 ADR로 남기고, 그 ADR로 `/writing-plans`가 플랜을 만들고, 플랜을 GitHub 이슈로 올린다.

## 진행 중 지킬 것

이후 모든 단계에서 HARNESS.md를 기준으로 판단한다. 특히:

- 리뷰는 HARNESS.md "4. 리뷰어 표"의 관점대로 나누고(프로토타입·최종 리뷰 관점은 유형 블록), 리뷰어 모델은 Sonnet 정도로 둔다.
- 구현은 시험판(유형 블록, 버림용, 스모크) → 프로토타입(유형 블록, TDD, 스모크 통과) → 프로토타입 리뷰 → 본체 → 1차 MVP → 최종 리뷰(유형 블록) 순서다.
- 이슈에는 출처 라벨(유형 블록에 정의)과 우선순위 라벨(`P0`·`P1`·`P2`)을 단다. 우선순위는 기준표대로 Claude가 붙이고, P0은 바로 PR로 올린다.
- ADR로 판단이 안 되는 것과, 같은 이슈가 3번 실패한 것은 멈추고 사용자에게 넘긴다.
- 이슈 묶음마다 워크트리를 두고 beta1에 먼저 합친다. beta1 → main은 전체 테스트와 스모크를 통과해야 한다.
- 워크트리는 머지가 끝나면 정리한다. 스모크 방법과 그 밖의 규칙(예: 웹·앱은 Playwright 창 닫기)은 유형 블록을 따른다.

HARNESS.md와 이 스킬의 내용이 다르면 HARNESS.md를 따른다.