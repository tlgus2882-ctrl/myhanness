# 신호 스모크 (손으로 돌리기)

진짜 `claude`를 쓰므로 `pnpm test`에 넣지 않아요. 플러그인은 `plugins/harness-office/`예요.

## 준비

1. 서버를 띄우고 브라우저로 열어요: `pnpm build && pnpm office -- --project <폴더>`
2. 보고 싶은 프로젝트 폴더에서 `claude --plugin-dir <이 저장소 경로>/plugins/harness-office`를 열어요.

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

결과는 숫자·토큰·세션 기록 없이 적어요.

| 단계 | 결과 | 메모 |
| --- | --- | --- |
| 1 파일 읽기 |  |  |
| 2 worker-1 |  |  |
| 3 결재 |  |  |
| 4 상태줄 |  |  |
| 5 말 보내기 |  |  |
| MCP 도구 이름 |  |  |
| 결재 timeout |  |  |
