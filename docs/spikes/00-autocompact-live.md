# 스파이크 00: 세션 도중 자동 compact 기준값 변경

- 날짜: 2026-12-10, Claude Code 2.1.335, 모델 haiku
- 질문: 세션이 도는 중에 `.claude/settings.local.json`의 `env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`를 바꾸면 그 세션에 바로 적용되는가?
- 한 일: `claude -p --input-format stream-json`으로 한 세션에 메시지 3개를 보냈다. PreCompact·PostCompact 훅이 로그를 남기게 했다.
  - 대조: 시작 전부터 값 `1`
  - 실험: 첫 메시지 뒤에 값 `1`을 쓰고 4초 기다림
- 관찰:
  - 대조: PreCompact 3번, PostCompact 1번, `compact_boundary` 1번
  - 실험: PreCompact 2번, PostCompact 1번, `compact_boundary` 1번. 값을 쓴 뒤 다음 요청부터 compact를 시도했다
  - 대화가 너무 짧으면 첫 시도는 PostCompact 없이 끝났다(compact할 내용이 부족)
- 결론: **적용된다.** 다음 요청에서 자동 compact가 돈다.
- 설계에 미치는 영향: `hooks/context-check.mjs`의 80% 방식(작업 끝에 기준값을 낮추고 PostCompact에서 되돌리기)을 그대로 쓴다.
- 재현: 스크래치 스크립트 `run.mjs <dir> control|live` (이 문서의 "한 일" 그대로)
