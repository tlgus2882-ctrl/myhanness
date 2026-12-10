# 스파이크 3: Claude Code 훅 이벤트

- 날짜: 2026-12-10
- 대상: Claude Code 2.1.335, 모델 haiku

## 질문
- 2.1.335는 어떤 훅 이벤트를 내며, 파일 수정과 서브에이전트 실행에서 어떤 순서로 오는가?
- 서브에이전트를 구분하는 필드(이름·ID·모델)가 있어 역할(조율자·작업자·검토자)에 연결할 수 있는가?

## 한 일
- 이벤트 이름 35개는 문서가 아니라 **바이너리 문자열**(`~/.local/share/claude/versions/2.1.335`의 훅 이벤트 배열)에서 찾았다. 전부 등록했다.
- `spikes/03-hooks/log-hook.mjs`: stdin JSON을 받아 `$SPIKE_LOG`에 한 줄 `{event, keys, shapes}`를 더한다. 값은 적지 않는다. `shapes`는 식별용 필드 몇 개(`agent_id`, `agent_type`, `session_id`, `model`, `transcript_path`, `tool_name` 등)의 존재와 형태(문자열 길이, uuid 모양)만 적는다.
- `spikes/03-hooks/run.mjs`: 스크래치 프로젝트 `.claude/settings.json`에 35개 이벤트를 모두 `log-hook.mjs`로 걸고, `claude -p`(stream-json, `--allowedTools Edit Read Agent Task`)에 두 턴을 보낸다. 1턴: `notes.txt`의 단어 고치기. 2턴: `general-purpose` 서브에이전트 하나가 `notes.txt`를 읽고 보고하기.
- 훅은 스크래치 프로젝트에만 등록했다. 이 저장소 설정과 사용자 설정은 건드리지 않았다.
- 재현(저장소 루트에서):
  ```bash
  S=$(mktemp -d)
  mkdir -p $S && node spikes/03-hooks/run.mjs $S
  cat $S/hooks.jsonl      # 이벤트 순서와 필드 이름
  ```
  `run.mjs`가 실행마다 `settings.json`을 새로 쓰고 이전 `hooks.jsonl`을 지운다. 로그는 커밋하지 않았다.

## 관찰
모두 헤드리스(`claude -p`, stream-json)에서 관찰했다. 등록한 35개 중 11개만 왔다.

**등록한 이벤트(바이너리)**: PreToolUse, PostToolUse, PostToolUseFailure, PostToolBatch, Notification, UserPromptSubmit, UserPromptExpansion, SessionStart, SessionEnd, Stop, StopFailure, Interrupt, SubagentStart, SubagentStop, PreCompact, PostCompact, PreModelSwitch, PostModelSwitch, PermissionRequest, PermissionDenied, Setup, TeammateIdle, TaskCreated, TaskCompleted, Elicitation, ElicitationResult, ConfigChange, WorktreeCreate, WorktreeRemove, InstructionsLoaded, CwdChanged, FileChanged, DirectoryAdded, MessageDisplay, PreSkillShellCommand.

**이 실행에서 온 것**: InstructionsLoaded, SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolBatch, MessageDisplay, Stop, SubagentStart, SubagentStop, SessionEnd. 나머지 24개는 이 시나리오에서 오지 않았다(허용 도구만 써서 권한 요청이 없었고, 압축·알림·작업 생성도 없었다). 오지 않았다는 것이 존재하지 않는다는 뜻은 아니다.

**순서**(한 세션, 2턴):

| 순번 | 이벤트 | 비고 |
|---|---|---|
| 0-1 | InstructionsLoaded ×2 | 지침 파일 로드 |
| 2 | SessionStart | |
| 3 | UserPromptSubmit | 1턴 시작 |
| 4-5 | PreToolUse, PostToolUse | Read |
| 6 | PostToolBatch | |
| 7-8 | PreToolUse, PostToolUse | Edit |
| 9 | PostToolBatch | |
| 10 | MessageDisplay | 모델 답 |
| 11 | Stop | 1턴 끝 |
| 12 | UserPromptSubmit | 2턴 시작 |
| 13 | PreToolUse | tool_name 5자(Agent 도구 호출) |
| 14 | SubagentStart | |
| 15-16 | PreToolUse, PostToolUse | 서브에이전트의 Read. `agent_id`·`agent_type` 있음 |
| 17 | PostToolBatch | 서브에이전트 안. `agent_id`·`agent_type` 있음 |
| 18 | SubagentStop | |
| 19 | PostToolUse | Agent 도구 호출 끝. `agent_id` 없음(부모 쪽) |
| 20-22 | PostToolBatch, MessageDisplay, Stop | |
| 23 | SessionEnd | |

**공통 필드 이름**: `session_id`(36자 uuid 모양), `transcript_path`, `cwd`, `scratchpad_dir`, `hook_event_name`, `prompt_id`(대부분).

**이벤트별 필드 이름**
- SessionStart: `source`. SessionEnd: `reason`.
- UserPromptSubmit: `prompt_id`, `permission_mode`, `prompt`.
- PreToolUse: `permission_mode`, `effort`, `tool_name`, `tool_input`, `tool_use_id`(30자).
- PostToolUse: 위에 `tool_response`, `duration_ms`.
- PostToolBatch: `tool_calls`.
- MessageDisplay: `turn_id`, `message_id`, `index`, `final`, `delta`.
- Stop: `stop_hook_active`, `last_assistant_message`, `background_tasks`, `session_crons`.
- SubagentStart: `agent_id`(17자), `agent_type`(문자열). 모델·프롬프트·부모 ID 필드 없음.
- SubagentStop: Stop의 필드에 `agent_id`, `agent_type`, `agent_transcript_path`(서브에이전트 기록 파일 경로) 추가.

**서브에이전트 구분**: SubagentStart·SubagentStop, 그리고 서브에이전트 안에서 일어나는 도구 훅(PreToolUse, PostToolUse, PostToolBatch)에 `agent_id`와 `agent_type`이 붙는다. 부모 세션의 훅에는 없다. 이 실행에서 `agent_type`의 길이(15자)가 요청한 `subagent_type`(`general-purpose`)과 같다. 값은 적지 않았다. 이 시나리오(헤드리스, general-purpose)에서는 어떤 훅에도 `model` 필드가 없었다.

## 결론
- 서브에이전트는 `agent_id`(개별 실행)와 `agent_type`(종류)으로 구분된다. 이름 대신 종류 문자열이다. **이 시나리오(헤드리스, general-purpose)에서는 훅에 `model` 필드가 없었다.**
- 서브에이전트 안에서 일어난 도구 호출은 `agent_id`로 그 서브에이전트에 묶는다. 이 값이 없으면 부모(조율자) 호출이다.
- 역할 연결은 `agent_type` → 역할 표(우리가 정의)로 한다. 사용자 정의 서브에이전트가 `agent_type`에 자기 이름을 넣는지는 **미확인**(이번에는 `general-purpose`만 시험).
- 한 세션에 서브에이전트가 여럿 동시에 도는 경우(병렬)와 Agent 도구의 `tool_input` 안 필드(모델 지정 등)는 이번에 확인하지 못했다.
- 대화형 세션에서 같은 이벤트가 같은 순서로 오는지는 **미확인(대화형 세션)**. 권한 요청·알림·압축 계열 이벤트의 내용도 이번 시나리오에서 오지 않아 미확인.
- 플러그인 훅으로 등록했을 때 같은지 미확인.
- 훅이 Claude를 막거나 늦추지 않는지(지연) 미확인.

## 설계에 미치는 영향
- 표시 1단계(이슈·단계)에 쓸 이벤트: SessionStart/SessionEnd(세션 시작·끝), UserPromptSubmit(새 요청 = 단계 시작), Stop(턴 끝), SubagentStart/SubagentStop(작업자 투입·복귀), PostToolBatch(한 묶음의 일이 끝남). 이슈 번호는 훅에 없으므로 `gh`와 `cwd`/브랜치로 잇는다.
- 표시 2·3단계(행동)에 쓸 이벤트: PreToolUse/PostToolUse(`tool_name`, `tool_input`, `duration_ms`로 "무엇을 하는 중"과 걸린 시간), PostToolUseFailure(실패, 이번에는 안 옴), MessageDisplay(말하는 중). `tool_input`·`tool_response`는 크고 민감할 수 있으니 서버가 필요한 필드만 뽑아 둔다.
- 서브에이전트 ↔ 역할: `agent_type` → 역할 표로 매핑하고, 같은 `agent_id`의 도구 훅을 그 직원의 행동으로 쌓는다. `agent_id`가 없으면 조율자. 서브에이전트가 쓴 모델은 훅에 없었으므로 모델은 앱이 정한 역할 표(ADR 0002)에서 가져온다.
- ADR 0008 "결과"는 바꾸지 않았다. 서브에이전트는 구분 가능하다(모델은 훅에 없었음).
