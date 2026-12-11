# 스파이크 04: 다른 AI CLI(Gemini)의 비대화형 실행과 진행 출력

확인한 프로그램: Gemini CLI 0.73.0 (Google 계정 로그인, 모델 gemini-3.5-flash-lite 지정), Node 24.24.0, macOS, 2026-12-11

## 질문

Claude Code·Codex가 아닌 AI CLI도 사무실 직원으로 돌릴 수 있는가? 비대화형으로 실행하고 끝나면 종료되는가? 종료 코드는 무엇인가? 진행 상황을 실행 중에 읽을 수 있는 출력(JSON 줄 스트림)이 있는가? 도구 사용·파일 수정을 구분할 수 있는가? 셸 없이 인자 배열로 실행되는가?

## 한 일

- `npm install -g @google/gemini-cli@0.73.0`으로 설치했다(사용자 승인). 로그인은 사용자가 직접 했다. 설치 때 `@github/keytar`, `node-pty`의 설치 스크립트는 건너뛰었다. 비대화형 실행에는 문제가 없었다.
- `spikes/04-other-ai-cli/run.mjs`: `gemini`를 셸 없이 `spawn`의 인자 배열로 띄운다. 넘기는 인자는 `-p <프롬프트> -o <형식> --approval-mode auto_edit --skip-trust [-m <모델>]`이다. 출력 줄마다 도착 시각과 JSON 키 모양만 적는다(값, 사용량 숫자는 적지 않는다).
- 프롬프트는 "hello.txt를 만들고 hi를 써라, 그다음 '완료'라고만 답해라"이다. 스크래치 폴더에서 `stream-json`, `json`, `text`를 한 번씩 돌렸다. `--skip-trust`는 이번 실행만 폴더를 신뢰한다. 실행 뒤 `~/.gemini/trustedFolders.json`에 스크래치 경로가 없음을 확인했다.
- 첫 실행은 모델을 지정하지 않고 `stream-json`으로 돌렸는데, API 혼잡(503) 뒤 할당량 오류로 실패했다. 실패할 때의 모양도 함께 적는다.

재현:

```bash
S=$(mktemp -d)
GMODEL=gemini-3.5-flash-lite node spikes/04-other-ai-cli/run.mjs $S stream-json
GMODEL=gemini-3.5-flash-lite node spikes/04-other-ai-cli/run.mjs $S json
GMODEL=gemini-3.5-flash-lite node spikes/04-other-ai-cli/run.mjs $S text
```

## 관찰

| 경우 | 결과 |
|---|---|
| `-o stream-json` 성공 | 한 줄에 JSON 하나씩, 실행 중에 나옴. 순서는 `init`(1.1초) → `message`(role user) → `tool_use`(3.0초, `tool_name: write_file`, `parameters.file_path`·`content`) → `tool_result`(`tool_id`, `status`) → `message`(role assistant, `delta`) → `result`(4.2초, `status`, `stats`). 종료 코드 0, 파일 만들어짐 |
| `-o json` 성공 | 끝(8.8초)에 한 번, 여러 줄로 들여 쓴 JSON 하나. 키: `session_id`, `response`, `stats.models`, `stats.tools`(`totalCalls`·`totalSuccess`·`totalFail`·`totalDecisions`·`byName`), `stats.files`(`totalLinesAdded`·`totalLinesRemoved`). 종료 코드 0 |
| `-o text` 성공 | 끝에 답 글자만("완료"). 종료 코드 0 |
| `-o stream-json`, 모델 지정 없음, 할당량 오류 | `init`, `message` 뒤 503 재시도 2번(stderr). 8초에 `result`가 `status`와 `error`(`type`, `message`)를 담아 나오고 종료 코드 173 |
| stderr | 성공해도 경고 줄이 나옴(256색 미지원, ripgrep 없음). 진행 판단은 stdout만 봐야 함 |
| 인자 배열 실행 | 셸 없이 `spawn('gemini', [...])`로 정상 실행. 프롬프트는 `-p`의 값으로 넘김 |

## 결론

- **진행 신호: json(실시간).** `-o stream-json`으로 줄마다 이벤트가 실시간으로 나온다. 도구 사용(`tool_use`/`tool_result`, `tool_name`)과 끝(`result`)을 구분할 수 있다. 파일 수정은 별도 이벤트가 아니라 `tool_name`(예: `write_file`)과 `parameters.file_path`로 알아본다.
- 설계 21번 `signal`에는 `'json'`을 넣는다. 인자 배열은 `['gemini', '-o', 'stream-json', '-p']`이고 프롬프트를 맨 끝에 붙인다. 파일을 고치게 하려면 `--approval-mode auto_edit`(또는 `yolo`)가 필요하다. 기본값은 승인을 묻는데, 비대화형에서는 답할 사람이 없다.
- 셸 없이 인자 배열로 실행할 수 있다. 끝나면 스스로 종료한다. 성공은 0, 할당량 오류는 173이었다.

## 설계에 미치는 영향

- 직원 런타임 목록의 Gemini 항목은 `signal: 'json'`, 인자 `['gemini', '-o', 'stream-json', '-p']`로 둔다. Claude Code와 이벤트 이름이 다르므로 백엔드는 런타임별로 이벤트를 읽는 작은 변환기가 필요하다. Gemini 이벤트는 `init`·`message`·`tool_use`·`tool_result`·`result`다.
- 실패는 종료 코드(0이 아님)와 `result.error`로 알 수 있다. 화면에는 `error.message`를 짧게 보여 준다. 한도 초과처럼 기다리면 풀리는 실패는 따로 구분할지 백엔드 플랜에서 정한다.
- 모델을 지정하지 않으면 혼잡하거나 할당량이 없는 모델로 갈 수 있다. 런타임 설정에서 모델을 고르게 하는 지금 설계(`models`)가 맞다.
- `validateRuntime`이 `cmd.split(/\s+/)`로 인자를 나누므로 `gemini -o stream-json -p`를 그대로 입력하면 된다.
