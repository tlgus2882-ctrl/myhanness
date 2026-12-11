# 스파이크 08: 플러그인으로 훅과 statusLine을 걸 수 있는지

확인한 환경:
- 프로그램: Claude Code 2.1.341(Claude Pro 로그인, 모델 Haiku), Node 24, macOS
- 날짜: 2026-12-11

## 질문

플랜 07(신호)은 훅, statusLine, 결재 MCP를 플러그인으로 등록한다(ADR 0007, 사용자 선택 A). 그 전에 두 가지를 확인한다.

1. 플러그인 훅(`hooks/hooks.json`)이 설정 파일(`.claude/settings.json`) 훅과 같은 이벤트와 필드로 오는가? 서브에이전트를 구분하는 `agent_id`·`agent_type`도 같이 오는가? (스파이크 03이 남긴 미확인 항목)
2. 플러그인이 statusLine을 걸 수 있는가?
   - 공식 문서에는 플러그인으로 statusLine을 거는 방법이 없다.
   - 플러그인 루트에 `settings.json`을 두는 방법도 문서에 나오지 않는다.

## 한 일

- `spikes/08-plugin-signals/plugin/`: 시험용 플러그인 `office-spike`
  - `hooks/hooks.json`: 이벤트 7개(SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, SubagentStart, SubagentStop, Stop)를 `log.mjs`에 건다.
  - `settings.json`: `statusLine`을 같은 `log.mjs`에 건다.
  - `log.mjs`: 한 번 불릴 때마다 `$SPIKE_LOG`에 한 줄을 남긴다. 담는 것은 다음 넷이고, 값은 남기지 않는다.
    - 출처
    - 이벤트
    - 키 이름
    - 환경 변수 `CLAUDE_PLUGIN_ROOT`·`CLAUDE_PLUGIN_DATA`·`CLAUDE_PROJECT_DIR`가 있는지
- `run.mjs`(헤드리스):
  - 같은 훅을 플러그인(`--plugin-dir`)과 스크래치 프로젝트의 `.claude/settings.json` 두 곳에 건다.
  - 스파이크 03과 같은 두 차례를 시킨다: 파일 고치기, 서브에이전트 하나 띄우기.
- `drive_tty.py`(대화형): 가짜 터미널에서 대화형 세션을 띄워 짧은 질문 하나를 시킨다.
  - 사용자·프로젝트 설정은 빼고(`--setting-sources ''`), 플러그인만 건다.
  - 대조군: 같은 statusLine을 `--settings` 인자로 건 실행을 한 번 더 했다.
- 사용자 설정과 이 저장소의 설정 파일은 건드리지 않았다.

재현 (S는 스크래치 폴더):

```bash
node spikes/08-plugin-signals/run.mjs $S
SPIKE_LOG=$S/status.jsonl python3 -I spikes/08-plugin-signals/drive_tty.py "$PWD/spikes/08-plugin-signals/plugin"
SPIKE_LOG=$S/control.jsonl python3 -I spikes/08-plugin-signals/drive_tty.py "$PWD/spikes/08-plugin-signals/plugin" \
  --settings '{"statusLine":{"type":"command","command":"node <저장소>/spikes/08-plugin-signals/plugin/log.mjs statusline flag"}}'
```

## 관찰

| 실행 | 결과 |
|---|---|
| 헤드리스: 플러그인 훅과 설정 훅 | 9가지 경우 모두 두 쪽의 호출 수가 같았다. 메인의 이벤트 5종과 서브에이전트 안의 4종(SubagentStart/Stop, 서브에이전트의 Pre/PostToolUse)이다. 같은 이벤트끼리 받은 키 목록도 같았다 |
| 헤드리스: 서브에이전트 구분 | 플러그인 훅에도 `agent_id`(17자)·`agent_type`(15자)가 왔다 |
| 헤드리스: 환경 변수 | 플러그인 훅에는 `CLAUDE_PLUGIN_ROOT`·`CLAUDE_PLUGIN_DATA`·`CLAUDE_PROJECT_DIR`가 왔다. 설정 훅에는 `CLAUDE_PROJECT_DIR`만 왔다. `${CLAUDE_PLUGIN_ROOT}`는 훅 명령 안에서 풀렸다 |
| 대화형: 플러그인만 | SessionStart, UserPromptSubmit, Stop 훅은 불렸다. **플러그인 `settings.json`의 statusLine은 한 번도 불리지 않았다** |
| 대화형: 대조군(`--settings`) | 같은 statusLine 명령이 4번 불렸다. 세 번째부터 `rate_limits.five_hour`·`rate_limits.seven_day`가 왔다 |

## 결론

- **플러그인 훅: 된다.** 설정 파일 훅과 이벤트, 필드, 서브에이전트 구분이 같다. 플러그인 훅으로 직원 상태와 콘솔 신호를 받으면 된다.
- **플러그인 statusLine: 안 된다.** 플러그인 루트의 `settings.json`에 적은 `statusLine`은 무시된다. statusLine은 설정 파일이나 `--settings`로만 걸린다.
- **MCP:** 이번에 돌리지 않았다. 공식 문서 기준으로 플러그인에 `.mcp.json`을 둘 수 있고, 도구 이름은 `mcp__plugin_<플러그인>_<서버>__<도구>`다. 직원 `tools`·deny 규칙에 이 이름을 쓰는지는 플랜 07에서 테스트로 확인한다.

## 설계에 미치는 영향

- 훅과 결재 MCP는 플러그인에 넣는다(ADR 0007 그대로).
- statusLine은 플러그인 밖에서 걸어야 한다. 사용 한도(⚡5시간·🗓주간)와 🧠컨텍스트를 받는 길이 statusLine뿐이기 때문이다(스파이크 05). 어떻게 걸지는 ADR로 정한다.
  - 후보 1: 앱이 사용자 프로젝트의 `.claude/settings.local.json`에 `statusLine`을 쓴다. 기존 statusLine이 있으면 그 명령을 감싸서 원래 출력은 그대로 낸다.
  - 후보 2: 플러그인 스킬이 설정 방법을 안내하고, 사용자가 직접 넣는다.
