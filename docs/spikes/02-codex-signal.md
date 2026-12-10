# 스파이크 2: Codex 진행 신호

- 날짜: 2026-12-10
- 대상: Codex CLI 0.175.0(ChatGPT 로그인), `codex exec`(비대화형)

## 질문
- Codex CLI 0.175.0은 진행 상황을 어떤 신호로 내보내는가? 이슈 단위(시작·끝)로 쓸 수 있는가, 실시간 행동까지 읽을 수 있는가?

## 한 일
- Codex CLI 0.175.0은 사용자 승인을 받아 설치했고 ChatGPT로 로그인했다.
- `~/.codex/config.toml`은 건드리지 않았다(이 파일은 원래 없다). `notify`는 실행마다 `-c`로 줬다.
- `spikes/02-codex-signal/notify-log.mjs`: Codex가 마지막 인자(argv)로 넘긴 JSON을 받아 `$SPIKE_LOG`에 한 줄 `{t, type, keys, shapes}`를 더한다. 값은 적지 않고 필드 이름과 형태(문자열 길이, 배열 길이)만 적는다.
- 스크래치 폴더에서 아주 작은 일(`hello.txt`에 `hi` 쓰기, 셸 명령 세 개)을 두 번 돌렸다. 샌드박스는 `workspace-write`.
- 세션 기록(`~/.codex/sessions/`)은 구조만 읽었다. 내용은 옮기지 않았다. 실행 중에 2초 간격으로 줄 수를 쟀다.
- 재현(저장소 루트에서):
  ```bash
  S=/private/tmp/claude-501/s/108737789218/scratchpad/codex-spike
  mkdir -p $S && cd $S
  SPIKE_LOG=$S/notify.jsonl codex exec --json --skip-git-repo-check -s workspace-write -C $S \
    -c 'notify=["node","<저장소 절대경로>/spikes/02-codex-signal/notify-log.mjs"]' \
    "Create hello.txt containing the word hi, then reply done." > out.jsonl
  cat notify.jsonl out.jsonl
  ls -R ~/.codex/sessions | tail -3     # 세션 기록
  ```
  실행 전에 이전 `notify.jsonl`을 지운다. 로그는 커밋하지 않았다.

## 관찰
모두 `codex exec`(비대화형)에서 관찰했다. 대화형 TUI에서는 **미확인(대화형 세션)**.

**1. `notify`(`-c`로 적용됨)**
- 한 번 실행에 **한 번**, 턴이 끝난 뒤에만 온다. 이벤트 `type`은 `agent-turn-complete` 하나뿐이다(이번에 다른 type은 오지 않았다).
- JSON은 프로그램의 마지막 인자로 온다(stdin 아님). 필드: `type`, `thread-id`(36자), `turn-id`(36자), `cwd`, `client`, `input-messages`(배열), `last-assistant-message`(문자열).
- 세션 기록의 마지막 `task_complete` 기록 뒤 약 0.16초에 도착했다.

**2. `codex exec --json`(stdout JSONL)**
- 실행 중에 줄이 하나씩 나온다. 최상위 `type` 값: `thread.started`(`thread_id`), `turn.started`, `item.started`, `item.completed`, `turn.completed`(`usage`).
- `item`의 필드: `id`, `type`, 그리고 `command_execution`이면 `command`, `aggregated_output`, `exit_code`, `status`. `agent_message`이면 `text`. 명령 하나는 `item.started` → `item.completed` 쌍으로 온다(시작과 끝을 둘 다 받는다).
- 샌드박스 승인이 필요한 요청은 `exec`가 묻지 않고 거절한다(경고 문구가 stderr에 나온다).

**3. 세션 기록**
- 위치: `~/.codex/sessions/YYYY/MM/DD/rollout-<시각>-<uuid>.jsonl`. 실행마다 파일 하나.
- 한 줄이 JSON 하나. 최상위 키: `timestamp`, `ordinal`, `type`, `payload`(일부는 `metadata`). 최상위 `type` 값: `session_meta`(`cwd`, `cli_version`, `model_provider` 등), `event_msg`, `response_item`, `turn_context`, `world_state`, `token_usage_record`.
- `event_msg`의 `payload.type`: `task_started`, `thread_settings_applied`, `item_completed`, `token_count`, `task_complete`(`duration_ms`, `last_agent_message` 포함).
- `event_msg`/`item_completed`의 `item.type`: `UserMessage`, `AgentMessage`, `CommandExecution`(`command`, `cwd`, `exit_code`, `duration`, `aggregated_output`).
- `response_item`의 `payload.type`: `message`, `custom_tool_call`(`name`, `input`), `custom_tool_call_output`, `additional_tools`.
- **실행 중에 자란다.** 셸 명령 세 개를 시킨 실행에서 줄 수가 20 → 25 → 30 → 35로 명령마다 늘었다. 줄에 `timestamp`가 있어 시각을 알 수 있다.
- 명령이 끝나기 전에는 `response_item/custom_tool_call`(도구 호출 시작)만 있고, `CommandExecution` 항목은 끝난 뒤에 쓰인다. 시작·끝 쌍으로 보려면 `--json` stdout이 낫다.

## 결론
**이슈 단위(시작·끝)로 쓸 수 있는 신호**
- 앱이 `codex exec`를 직접 띄운다면 프로세스 시작과 종료(종료 코드), `--json`의 `thread.started`/`turn.completed`, `notify`의 `agent-turn-complete`로 충분하다.

**실시간 행동으로 쓸 수 있는 신호**
- `codex exec --json` stdout: 명령 단위 `item.started`/`item.completed`가 실시간으로 온다. 앱이 자식 프로세스로 띄우면 가장 단순하다.
- 세션 기록 파일: 실행 중에 자라므로 꼬리 읽기(tail)가 된다. 앱이 띄우지 않은 세션도 볼 수 있다. 명령 시작은 `custom_tool_call`, 끝은 `CommandExecution`.

**없는 것(이번에 확인한 범위)**
- `notify`로는 턴 도중 알림이 없다(턴 끝 한 번뿐).
- 이슈 번호, 역할 이름, 서브에이전트 구분 필드는 어느 신호에도 없다. `cwd`와 `thread-id`로 잇는다.
- 대화형 TUI, 파일 수정·승인 요청·여러 턴·실패 시의 이벤트는 **미확인**(이번에는 명령 실행만 시험).

## 설계에 미치는 영향
- 이슈 단위와 실시간 행동 둘 다 가능하다. ADR 0002의 "이슈 단위만" 대체 경로는 필요 없다(ADR에는 확인 결과만 적었다).
- 앱이 Codex 작업자를 직접 띄우는 구조라면 `codex exec --json`을 읽는 것을 기본으로 삼는다. `notify`는 쓰지 않아도 된다.
- 직원(역할) 연결은 앱이 어느 역할 몫으로 띄웠는지를 기억해 두고 `thread_id`에 붙인다.
- 세션 기록 형식과 `--json` 이벤트 이름은 버전(0.175.0)에 묶여 있고 `-c` 옵션도 deprecated 표시가 있어, 버전이 바뀌면 다시 확인해야 한다.
