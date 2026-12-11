# 신호 스모크 (손으로 돌리기)

진짜 `claude`를 쓰므로 `pnpm test`에 넣지 않아요. 플러그인은 `plugins/harness-office/`예요.

## 준비

1. 플러그인을 설치해요: `/plugin marketplace add tlgus2882-ctrl/myhanness`, `/plugin install harness-office@myhanness`
2. 보고 싶은 프로젝트 폴더에서 `claude`를 열고 `/harness-office:open`으로 앱을 띄운 뒤, 나온 주소를 브라우저로 열어요.

저장소에서 개발 중이면 예전처럼 `pnpm build && pnpm office -- --project <폴더>`와 `claude --plugin-dir <이 저장소 경로>/plugins/harness-office`를 써도 돼요.

## 순서

1. 파일 하나를 읽게 해요. 코디네이터 콘솔에 줄이 생겨야 해요.
2. 서브에이전트 `worker-1`을 쓰게 해요. 워커 1의 상태가 바뀌어야 해요.
3. "ask_decision 도구로 A/B 중 하나를 물어봐"라고 해요. 앱 결재함에 카드가 뜨고, 고르면 Claude가 그 답을 받아야 해요.
4. 앱에서 상태줄을 승인해 건 뒤 `claude`를 다시 열고 한 번 말해요. 계기판이 채워져야 해요.
5. 작업 중에 대화창으로 말을 보내요. 차례가 끝날 때 전해지고 "전달됨"으로 바뀌어야 해요. 이때 터미널에 "Stop hook reported a problem"이 보이는 것은 정상이에요.

## 같이 확인할 것

- MCP 도구가 `mcp__plugin_harness-office_decision__ask_decision` 이름으로 보이는지
- 서버별 `timeout` 600000이 먹는지 (3분 넘게 기다려도 오류가 아닌지)

## 결과

결과는 숫자·토큰·세션 기록 없이 적어요. 2026-12-11에 빈 시험용 프로젝트로 돌렸어요(1·2·4·5는 대화형 `claude`, 3·timeout은 `claude -p`, Esc는 가상 터미널로 대화형 `claude`).

| 단계 | 결과 | 메모 |
| --- | --- | --- |
| 1 파일 읽기 | 됨 | 대화형 세션. 코디네이터 콘솔에 `Bash cat` 줄이 생겼다(Claude가 Read 대신 cat을 썼다). |
| 2 서브에이전트 | 됨 | 작은 구성에는 워커가 없어 `reviewer-security`로 했다. 그 직원 콘솔에 `Read README.md`가 쌓였다. 서브에이전트를 쓰지 않아도 agent_type 없는 SubagentStop이 와서 "알 수 없는 서브에이전트: 끝" 줄이 생겼다 → 남기지 않게 고쳤다. |
| 3 결재 | 됨 | `claude -p`로 물음. 앱 결재함에 카드 A·B가 떴고, B를 누르자 Claude가 "사용자가 고른 카드: B"를 받았다. |
| 4 상태줄 | 됨 | 앱에서 승인해 건 뒤 대화형 세션에서 계기판 세 개가 채워졌다. 원래 상태줄이 없어 "하네스 오피스"가 보였다. |
| 5 말 보내기 | 됨 | 작업 중에 대화창으로 보낸 말을 차례 끝에 Claude가 받아 따랐다. 앱의 말 표시가 "대기 중"에서 "전달됨"으로 바뀌었다. |
| MCP 도구 이름 | 됨 | `--allowedTools mcp__plugin_harness-office_decision__ask_decision`로 허용한 이름 그대로 불렸다. |
| 결재 timeout | 됨 | 카드를 그대로 두자 약 3분 뒤 오류 없이 "앱에서 답이 오지 않았어요…"를 받아 채팅으로 물었다. |
| Esc로 끊기 | 됨 | 일하는 중에 Esc를 누르자 코디네이터가 "대기 중"으로 돌아왔다. |

## 알게 된 것

- 상태줄을 건 프로젝트를 처음 열면 Claude Code가 "이 폴더는 명령을 실행하는 설정이 있다"며 폴더를 믿을지 묻는다. `settings.local.json`의 statusLine 때문이다. 처음 쓰는 사람 안내에 적어야 한다.
