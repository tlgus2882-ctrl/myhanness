# 스파이크 06: 앱에서 보낸 말을 실행 중인 메인 세션에 넣기

확인한 프로그램: Claude Code 2.1.341 (Claude Pro 로그인, 모델 Haiku 5.5), Node 24.24.0, macOS, 2026-12-11

## 질문

사무실 앱의 채팅 바에서 보낸 말을 이미 돌고 있는 메인 세션에 넣을 수 있는가? 세션이 작업 중일 때와 쉬고 있을 때(차례가 끝남)는 각각 어떻게 되는가? 후보는 셋이다.

1. 공식 경로: 앱이 세션을 직접 띄우고 `--input-format stream-json`으로 말을 계속 넣는다(원격 입력, 백그라운드 세션 등 다른 공식 경로도 함께 본다).
2. `Stop` 훅: 차례가 끝날 때 훅이 앱의 받은 편지함을 읽어 차례를 이어 가게 한다.
3. 결재 MCP: 다음 결재 도구 호출 결과에 쌓인 말을 함께 돌려준다.

## 한 일

- `claude --help`, `claude agents --help`, `claude attach --help`에서 세션에 입력을 넣는 옵션을 찾았다.
- 백그라운드 세션: `claude --bg`로 `sleep 40`을 시킨 세션을 띄웠다. 실행 중일 때 `claude --bg --resume <짧은 id> '<말>'`로 말을 넣어 봤다. 차례가 끝나 쉬는 중일 때는 `claude --bg --resume <전체 세션 id> '<말>'`로 넣어 봤다. 띄운 세션은 끝나고 `claude stop`, `claude rm`으로 지웠다.
- 후보 1: `spikes/06-deliver/stream.mjs`가 `claude -p --input-format stream-json --output-format stream-json`을 띄우고 세 번 말을 넣는다.
  - 첫 말: "Bash로 `sleep 8` 실행 후 '첫째 끝'"
  - 둘째 말 "BANANA": 3초 뒤(첫 응답 전)와 7초 뒤(도구 실행 중)로 두 번 돌렸다.
  - 셋째 말 "CHERRY": 첫 결과가 나오고 5초 뒤(쉬는 중)에 넣었다.
- 후보 2: 이 저장소 폴더(이미 신뢰됨)에서 대화형 세션을 가짜 터미널로 띄웠다. 설정 파일은 건드리지 않고 `--settings` 인자로만 훅을 걸었다(`--setting-sources ''`).
  - 작업 중: `spikes/06-deliver/stop-hook.mjs`를 `Stop` 훅으로 걸었다. "Bash로 `sleep 15` 후 '첫째 끝'"을 시키고, 12초 뒤 받은 편지함에 "BANANA라고만 답해."를 썼다. 45초 뒤(쉬는 중)에는 "CHERRY라고만 답해."를 쓰고 25초를 더 기다렸다.
  - 쉬는 중 (가) `Stop` 훅: "안녕이라고만 답해."가 끝난 뒤(18초) 받은 편지함에 "CHERRY라고만 답해."를 썼다. 28초에 터미널로 "MANGO라고만 답해."를 보냈다.
  - 쉬는 중 (나) `UserPromptSubmit` 훅(`spikes/06-deliver/prompt-hook.mjs`): 받은 편지함의 말을 다음 프롬프트에 `additionalContext`로 붙이고 비운다. 같은 순서로, 받은 편지함에 "답에 CHERRY라는 단어도 꼭 넣어 줘."를 쓰고 터미널로 "MANGO라고 답해."를 보냈다. 처음에 두 말을 모두 "~라고만 답해"로 줬을 때는 CHERRY가 답에 나오지 않았다. 지시가 서로 부딪히지 않게 바꿔 다시 돌렸다.
- 후보 3: 새로 돌리지 않고 `docs/spikes/01-mcp-wait.md`의 결과를 근거로 판단했다.

재현:

```bash
# 백그라운드 세션
claude --bg 'Bash로 `sleep 40`을 실행하고 끝나면 "첫째 끝"이라고만 답해.' --model haiku --allowedTools 'Bash(sleep *)'
claude --bg --resume <id> 'BANANA라고만 답해.'          # 실행 중
claude --bg --resume <전체 세션 id> 'CHERRY라고만 답해.'  # 쉬는 중
# 후보 1
cd spikes/06-deliver && node stream.mjs                 # 둘째 말 3초 뒤
cd spikes/06-deliver && SECOND_AT=7000 node stream.mjs  # 둘째 말 도구 실행 중
# 후보 2 (S는 스크래치 폴더, 대화형 세션을 가짜 터미널로 띄움. 쉬는 중 시험은 훅 이름과 파일만 바꿈)
SET='{"env":{"SPIKE_INBOX":"'$S'/inbox.txt"},"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node '$PWD'/spikes/06-deliver/stop-hook.mjs"}]}]}}'
claude 'Bash로 `sleep 15`를 실행하고 끝나면 "첫째 끝"이라고만 답해.' --model haiku --setting-sources '' --strict-mcp-config --allowedTools 'Bash(sleep *)' --settings "$SET"
# 다른 터미널에서 12초 뒤: echo 'BANANA라고만 답해.' > $S/inbox.txt
```

## 관찰

| 경우 | 결과 |
|---|---|
| 공식 옵션 | 프로그램이 입력을 넣는 옵션은 `-p --input-format stream-json`과 `--bg --resume`이다. `attach`는 터미널로 다시 여는 기능이다. `--remote-control`은 claude.ai 쪽에서 들어오는 입력이라 앱이 쓸 수 없다(이것은 도움말 문구 기준이고 돌려 보지 않았다) |
| 백그라운드 세션, 실행 중에 `--resume <짧은 id>` | 원래 세션에 들어가지 않음. `started a copy of that conversation as <새 id>`라고 나오고 복사본 세션이 새로 생김 |
| 백그라운드 세션, 쉬는 중에 `--resume <전체 id>` | 같음. `session ... is already running in the background, so this started a copy`. 세션 프로세스가 살아 있으면 쉬는 중에도 복사본이 됨 |
| 후보 1, 둘째 말을 첫 응답 전(3초)에 넣음 | 한 차례로 합쳐짐. 도구 실행 후 "첫째 끝 / BANANA"를 한 번에 답하고 결과 1개 |
| 후보 1, 둘째 말을 도구 실행 중(7초)에 넣음 | 같음. 도구가 끝난 뒤 같은 차례에서 "첫째 끝 / BANANA"를 답함. 차례를 끊지 않음 |
| 후보 1, 셋째 말을 쉬는 중에 넣음 | 바로 새 차례가 시작돼 1.2~1.5초 만에 "CHERRY" 답, 결과 2번째 |
| 후보 2, 작업 중 + `Stop` 훅 | 차례가 끝날 때 훅이 막고, 화면에 `Stop hook reported a problem` 아래 `사용자가 앱에서 보낸 말: BANANA라고만 답해.`가 보임. Claude가 이어서 "BANANA"라고 답하고 차례를 마침 |
| 후보 2, 쉬는 중 + `Stop` 훅, 그대로 둠 | 아무 일도 없음. 25초 넘게 말이 받은 편지함에 그대로 남음 |
| 후보 2, 쉬는 중 + `Stop` 훅, 다음 말을 보냄 | 먼저 "MANGO"로 답하고, 그 차례가 끝날 때 훅이 막아 이어서 "CHERRY"로 답함. 앱의 말이 다음 일 **뒤에** 전달됨 |
| 후보 2, 쉬는 중 + `UserPromptSubmit` 훅, 다음 말을 보냄 | 훅이 받은 편지함을 비우고, Claude가 한 차례에서 "MANGO CHERRY"로 답함. 앱의 말이 다음 말과 **함께** 전달됨. 화면에는 `UserPromptSubmit hook` 진행 표시만 보이고 경고 문구는 없음 |
| 후보 3 (스파이크 01 근거) | 결재 도구는 600초까지 기다렸다가 앱이 준 아무 글이나 결과로 돌려줄 수 있었다. 그러니 쌓인 말을 결과에 붙이는 것은 된다. 다만 Claude가 결재 도구를 부를 때만 전달된다 |

## 결론

- 백그라운드 세션(`--bg --resume`): **안 된다.** 살아 있는 세션에 말을 넣지 못하고 복사본을 만든다. 쉬는 중이어도 같다.
- 후보 1 (stream-json): **조건부.** 앱이 세션을 직접 띄우는 경우에만 쓸 수 있다. 그 경우 작업 중에도 쉬는 중에도 된다. 작업 중의 말은 지금 차례에 합쳐지고, 쉬는 중의 말은 바로 새 차례를 연다. 사용자가 터미널에서 띄운 대화형 세션에는 넣을 수 없다.
- 후보 2 (훅): **조건부.** 사용자의 대화형 세션에 된다. 작업 중에는 `Stop` 훅이 차례 끝에 전달한다. 쉬는 중에는 바로 전달되지 않는다. 그다음 사용자가 터미널에서 말을 걸면 `UserPromptSubmit` 훅이 그 말과 함께 전달한다. `Stop` 훅만 두면 다음 일이 끝난 뒤에야 전달된다.
- 후보 3 (결재 MCP): **조건부.** Claude가 결재를 요청하는 순간에만 전달된다. 언제 갈지 앱이 정할 수 없다.
- **추천:** 후보 2를 기본으로 하되, 같은 받은 편지함에 두 훅을 함께 건다. 작업 중의 말은 `Stop` 훅이 차례 끝에, 쉬는 중의 말은 `UserPromptSubmit` 훅이 다음 말과 함께 전한다. 결재 대기 중에 쌓인 말은 후보 3으로 결재 결과에 실어 보낸다. 앱이 세션을 직접 띄우는 방식으로 바꾸면 후보 1이 가장 낫다.
- **쉬고 있는 세션에 보낼 때 화면 문구:** "대표 세션이 지금 쉬고 있어요. 다음에 터미널에서 말을 걸면 이 말을 함께 전할게요." 전달되기 전까지 말 옆에 "대기 중"을 표시한다.

## 설계에 미치는 영향

- 앱 → 세션 전달은 "받은 편지함 파일 + `Stop` 훅 + `UserPromptSubmit` 훅"으로 한다. 두 훅은 이 프로젝트의 훅 묶음에 넣고, 어느 쪽이든 받은 편지함을 읽으면 비운다.
- 받은 편지함의 말은 "대기 중 / 전달됨" 두 상태로 보여 준다. 쉬는 세션에 보낸 말은 사용자가 터미널에서 다음 말을 걸 때까지 대기 중으로 남는다고 미리 알린다.
- 앱의 말과 사용자의 다음 말이 부딪히면 Claude는 사용자의 말을 따랐다(처음 시험에서 CHERRY가 빠짐). 앱에서 보낸 말은 "덧붙이는 요청"으로 다루고, 꼭 해야 하는 지시는 결재로 보낸다.
- 결재 MCP 결과에 쌓인 말을 붙이는 것은 백엔드 플랜에서 선택 기능으로 둔다.
- `Stop` 훅이 막을 때 화면에 "Stop hook reported a problem"이 보인다는 점을 사용자 안내에 적는다. 이 문구를 바꾸는 방법은 확인하지 않았다.
