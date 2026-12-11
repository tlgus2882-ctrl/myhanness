# 스파이크 07: 서브에이전트 `tools` 제한이 MCP 도구에도 걸리는지

확인한 프로그램: Claude Code 2.1.341 (Claude Pro 로그인, 모델 Haiku 5.5), Node 24.24.0, macOS, 2026-12-11

## 질문

직원(서브에이전트)마다 MCP 서버를 켜고 끌 수 있는가? 에이전트 정의의 `tools` 목록이 MCP 도구에도 걸리는가? `mcp__<서버>`처럼 서버 단위로 적어도 되는가? `permissions.deny`에 `mcp__<서버>`를 넣으면 서버 전체가 막히는가? (설계 문서의 "직원별 도구 켜고 끄기"와 "연결 끊기"의 근거)

## 한 일

- 사용자 설정과 이 저장소의 설정 파일은 건드리지 않았다. 다음 세 가지는 모두 실행 인자로만 걸었다(`--setting-sources ''`, `--strict-mcp-config`).
  - MCP 서버: 스파이크 01의 `spikes/01-mcp-wait/server.mjs`(서버 이름 `spike-wait`, 도구 `ask_decision`)를 `--mcp-config`로 걸었다.
  - 에이전트 셋: `--agents`로 정의했다.
  - deny: `--settings`로 걸었다.
  - 플랜은 `--scope local` 등록과 `.claude/agents/*.md` 파일을 적었지만, 같은 정의를 실행 인자로 대신했다.
- 에이전트 셋:
  - `limited`: `tools: Read, Grep`
  - `open`: `tools: Read, mcp__spike-wait__ask_decision`
  - `server`: `tools: Read, mcp__spike-wait` (서버 단위 표기)
- `spikes/07-agent-tools/run.sh`가 `claude -p`로 메인에게 "해당 서브에이전트를 띄워, 가진 도구를 나열하고 `ask_decision`을 부르게 하라"고 시킨다. 실제 호출 여부는 MCP 서버 로그의 호출 수로 판단했다. 세 에이전트를 돌린 뒤, `open`을 deny(`mcp__spike-wait`)와 함께 한 번 더 돌렸다.

재현:

```bash
bash spikes/07-agent-tools/run.sh limited
bash spikes/07-agent-tools/run.sh open
bash spikes/07-agent-tools/run.sh server
bash spikes/07-agent-tools/run.sh open deny
```

## 관찰

| 경우 | 서브에이전트가 본 도구 | 서버 호출 수 | 결과 |
|---|---|---|---|
| `limited` | Read, Grep | 0 | 도구 목록에 없어 못 부름 |
| `open` | Read, mcp__spike-wait__ask_decision | 1 | 불러서 `answered-by-app` 받음 |
| `server` (`mcp__spike-wait`) | Read, mcp__spike-wait__ask_decision | 1 | 서버 단위 표기로 그 서버의 도구가 다 들어옴. 불러서 성공 |
| `open` + deny `mcp__spike-wait` | Read | 0 | 도구가 목록에서 아예 사라짐. 서브에이전트는 "서버가 연결되지 않은 것 같다"고 답함 |

## 결론

- **직원별 MCP 토글: 가능.** 에이전트 정의의 `tools`에 넣은 MCP 도구만 그 서브에이전트가 쓴다. `mcp__<서버>`로 적으면 서버 하나를 통째로 켤 수 있다. 토글을 "그 서버를 `tools`에 넣고 빼기"로 구현하면 된다.
- **deny `mcp__<서버>`로 서버 전체 막기: 가능.** 에이전트의 `tools`에 있어도 deny가 이긴다. 도구가 목록에서 사라질 뿐 오류 문구는 없다.
- 토글이 되므로 ADR 0009에 "직원별 토글 없이 목록만" 줄은 더하지 않는다.

## 설계에 미치는 영향

- 직원 설정 화면의 MCP 토글은 설계대로 둔다. 켬 = 에이전트 `tools`에 `mcp__<서버>` 추가, 끔 = 제거. 도구 하나 단위가 아니라 서버 단위로 다룬다.
- 주의: `tools`를 적는 순간 목록에 없는 기본 도구(Bash, Edit 등)도 빠진다. 토글을 켜고 끌 때 원래 도구 목록을 함께 보존해야 한다.
- "연결 끊기"(모든 직원에게서 서버 막기)는 `permissions.deny`의 `mcp__<서버>` 한 줄로 된다. 끊긴 서버는 직원에게 오류 없이 그냥 안 보이므로, 앱 화면에서 "끊김" 상태를 따로 보여 준다.
- 메인 세션의 deny 여부는 이번에 따로 보지 않았다(서브에이전트에만 확인).
