# 스파이크 05: 5시간·주간 사용 한도 출처

확인한 프로그램: Claude Code 2.1.341 (Claude Pro 로그인, 모델 Haiku 5.5), macOS, 2026-12-11

## 질문

사무실 화면 위쪽 바의 ⚡5시간·🗓주간 사용 한도와 🧠컨텍스트 남은 양을 어디서 읽을 수 있는가? 갱신은 언제 되는가?

## 한 일

- `spikes/05-usage/statusline.mjs`: statusLine 입력 JSON을 받아 키(점 경로)와 값의 형태만 `statusline.jsonl`에 한 줄로 남기고 `ok`를 출력한다. 값은 남기지 않는다.
- 이 저장소 폴더(이미 신뢰됨)에서 설정 파일은 건드리지 않고 `--settings` 인자로만 statusLine을 걸어 대화형 세션을 가짜 터미널로 띄우고, 짧은 질문 하나("세 단어로 인사해")를 시켰다.

```bash
claude "세 단어로 인사해" --model haiku --tools "" \
  --settings '{"statusLine":{"type":"command","command":"SPIKE_OUT=<스크래치>/statusline.jsonl node <저장소>/spikes/05-usage/statusline.mjs"}}'
```

## 관찰

- 질문 하나 동안 statusLine 명령이 **2번** 불렸다(시작 때, 답이 끝난 뒤). 대화형 세션에서만 불린다(`-p`에는 상태줄이 없다).
- 입력 JSON에 사용 한도 필드가 있다(값은 적지 않음, 형태만):
  - `rate_limits.five_hour.used_percentage` (number), `rate_limits.five_hour.resets_at` (number)
  - `rate_limits.seven_day.used_percentage` (number), `rate_limits.seven_day.resets_at` (number)
  - `context_window.used_percentage` / `remaining_percentage` (number), `context_window.context_window_size` (number)
- 그 밖에 `session_id`, `transcript_path`, `cwd`, `model.id`, `model.display_name`, `cost.*`, `prompt_cache.*`, `workspace.*`, `version` 등이 온다.

## 결론

- **읽을 수 있는 경로가 있다:** 메인 세션의 statusLine 명령 입력(`rate_limits.five_hour`, `rate_limits.seven_day`, `context_window`).
- **갱신 주기:** 대화형 세션의 상태줄이 다시 그려질 때(세션 시작, 차례가 끝날 때 등). 세션이 쉬는 동안은 새 값이 오지 않으므로 화면은 마지막 값과 그 시각을 보여 주면 된다.
- 조건: Claude 구독 로그인 세션에서 확인했다. API 키 로그인이나 `-p`(비대화형)에서는 확인하지 않았다. 필드가 없으면 화면은 `null`(알 수 없음)을 보여 준다(프로토타입 2차의 `usageUnknown` 그대로).

## 설계에 미치는 영향

- 플러그인이 statusLine 명령을 하나 제공하고, 그 명령이 받은 `rate_limits`·`context_window` 값을 앱에 넘긴다(기존 statusLine이 있으면 감싸서 원래 출력은 그대로 낸다). 백엔드 플랜에서 다룬다.
- `resets_at`이 있으므로 계기판에 "몇 시에 다시 차요"를 보여 줄 수 있다.
- ADR 0009 결과에 더할 줄은 없다(설계의 "읽을 수 있으면 보여 주고 없으면 알 수 없음"과 같다).
