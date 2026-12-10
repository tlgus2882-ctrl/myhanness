# 스파이크 1: 결재 MCP 도구의 대기와 시간 초과

- 날짜: 2026-12-10
- 대상: Claude Code 2.1.335, 모델 haiku

## 질문
- 결재 MCP 도구(`ask_decision`)가 앱의 답을 기다리며 얼마나 오래 막혀 있을 수 있는가? 기본 시간 초과 값은?
- 도구가 기다리는 동안 채팅에도 같은 질문을 띄울 수 있는가(동시 표시)? 아니면 "앱 먼저, 시간 초과 시 채팅"으로 순서를 둬야 하는가?

## 한 일
- `spikes/01-mcp-wait/server.mjs`: 의존성 없는 stdio MCP 서버(줄 단위 JSON-RPC). `ask_decision({question, wait_seconds})`는 `wait_seconds`초 뒤 `answered-by-app`을 돌려준다. 받은 요청과 시각을 `SPIKE_LOG` 파일에 적는다.
- `spikes/01-mcp-wait/run.mjs`: `claude -p --input-format stream-json --output-format stream-json`을 띄워 모델에게 도구를 한 번 부르게 한다.
- 계획과 다른 점: `claude mcp add`는 사용자 설정(`~/.claude.json`)을 건드리므로 쓰지 않았다. 대신 실행마다 `--mcp-config <임시>/mcp.json --strict-mcp-config`로 등록했다.
- 30, 120, 600초를 동시에 돌렸다. `MCP_TOOL_TIMEOUT=60000`으로 120초 대기를 한 번 더 돌렸다. 바이너리 문자열에서 서버별 시간 초과 설정이 있다고 나와 그 키 이름도 시험했다.
- 재현(저장소 루트에서, 임시 디렉터리는 아무 곳이나):
  ```bash
  S=$(mktemp -d); cd spikes/01-mcp-wait
  node run.mjs $S/w30 30 & node run.mjs $S/w120 120 & node run.mjs $S/w600 600 & wait   # 세 대기를 동시에
  MCP_TOOL_TIMEOUT=60000 node run.mjs $S/t60 120
  SPIKE_TIMEOUT_MS=20000 node run.mjs $S/st20 60   # 서버별 "timeout"(mcp.json에 기록됨)
  node run.mjs $S/el 20 elicit    # elicitation/create 전송 시험
  ```
  결과는 각 디렉터리의 `server.log`(서버가 받은 요청과 시각)와 `stream.jsonl`(클라이언트 출력)에 남는다.

## 관찰
모두 헤드리스(`claude -p`, stream-json)에서 관찰했다.

| 조건 | 결과 |
|---|---|
| 대기 30초 | 30.0초 뒤 응답, 모델이 `answered-by-app`을 받음(전체 38.7초) |
| 대기 120초 | 120.1초 뒤 응답, 정상(전체 134.6초) |
| 대기 600초 | 600초 뒤 응답, 정상(전체 611.2초). 끊기지 않음 |
| `MCP_TOOL_TIMEOUT=60000`, 대기 120초 | 60초에 끊김. 오류 문구: `MCP server "spike-wait" tool "ask_decision" timed out after 60s`. 서버는 `notifications/cancelled`(`requestId`, `reason: "SdkError: Request timed out"`)를 받음 |
| mcp.json 서버 항목 `"timeout": 20000`, 대기 60초 | 20초에 끊김. 오류 문구 `... timed out after 20s`. 같은 `notifications/cancelled` |
| mcp.json 서버 항목 `"toolTimeout": 20000`, 대기 60초 | 무시됨. 60초 뒤 정상 응답 |
| `initialize`에서 클라이언트가 알린 capabilities 필드 | `roots`, `elicitation` |
| 서버가 대기 중 `elicitation/create` 전송(헤드리스) | 응답은 도구 호출이 끝나는 시점(대기 8초 뒤)에 `{"action":"cancel"}`로 도착. 사람에게 물어본 흔적 없음 |

- 바이너리 문자열(측정 아님): 서버별 시간 초과 설정은 `MCP_TOOL_TIMEOUT`보다 우선하고, "호출당 벽시계 한도이며 진행 알림(progress)으로 늘어나지 않는다"고 적혀 있다. 1000ms 미만 값은 무시된다.
- 기본값은 600초 이상이다. 600초까지 끊기지 않았고 그 위는 재지 않았다. 정확한 기본값 N은 이 실험으로는 모른다.

## 결론
- 기본 시간 초과 값: 헤드리스에서 600초 이상 확인(끊기는 지점은 600초까지 못 찾음). 대화형 기본값은 미확인. 정확한 N초도 미확인.
- 서버별 `timeout`(밀리초)과 `MCP_TOOL_TIMEOUT` 환경 변수로 줄일 수 있다. 끊기면 모델에게 `timed out after Ns` 오류가 돌아가고 서버는 취소 알림을 받는다.
- 동시 표시 가능/불가: **미확인(대화형 세션)**. 헤드리스에서는 턴이 도구 호출에서 막혀 채팅 질문을 시험할 수 없었다. 헤드리스에서 elicitation 요청은 자동 취소되었다. 클라이언트가 `elicitation` 능력을 알리므로 대화형에서는 채팅 쪽 입력창이 뜰 가능성이 있으나, 확인하지 못했다.
- 추천 방식: 앱 먼저, 시간 초과 시 채팅(ADR 0006의 폴백). 도구 대기 길이는 우리가 정한 값(예: 앱 응답 기한)으로 제한하고, 서버 쪽에서 그 기한 안에 답이 없으면 "채팅으로 넘김" 결과를 돌려주는 방식이 설정 `timeout`에 기대는 것보다 안전하다(끊기면 오류로 보이기 때문).
- ADR 0006은 바꾸지 않았다. 헤드리스 관찰만으로 "동시 표시 불가"를 결론낼 수 없기 때문이다.

## 설계에 미치는 영향
- 백엔드 플랜은 우선 "앱 먼저, 시간 초과 시 채팅"으로 구현해도 충분하다. 헤드리스에서는 10분 이상 대기가 확인됐다. 앱 응답 기한은 측정값보다 한참 짧게 잡거나, 먼저 대화형에서 확인한다.
- 시간 초과는 도구 안에서 정상 응답(예: `fallback-to-chat`)으로 끝내고, 클라이언트 시간 초과에 걸리지 않게 한다. 서버별 `timeout`을 쓰면 값이 더 긴 대기에 맞는지 같이 확인해야 한다.
- 동시 표시는 대화형 세션에서 (1) 도구가 대기하는 동안 사용자가 채팅에 입력할 수 있는지, (2) elicitation이 채팅에 보이는지, (3) 채팅 답 뒤 도구 호출이 어떻게 되는지를 따로 확인해야 한다(미확인).
