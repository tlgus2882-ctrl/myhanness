# 다른 AI 스모크 (손으로 돌리기)

진짜 `claude`·`codex`·`gemini`를 쓰므로 `pnpm test`에 넣지 않아요. 결과는 토큰·세션 기록·숫자 없이 적어요.

## 순서

1. **설치.** `--plugin-dir`이 아니라 마켓플레이스로 설치해요: `/plugin marketplace add tlgus2882-ctrl/myhanness`, `/plugin install harness-office@myhanness`. 머지 전에는 저장소 이름 대신 이 브랜치의 폴더 경로로 마켓플레이스를 추가해요.
   - 폴더를 믿을지 묻는 창(상태줄 때문)이 뜨면 승인해요.
   - `/harness-office:open`이 처음에는 node 실행을 허락하라고 물어요. 허락해요.
2. **띄우기.** 시험용 프로젝트에서 `/harness-office:open`을 실행하고 주소를 브라우저로 열어요. Claude 세션을 닫아도 서버가 남는지 봐요.
3. **Codex.** 직원 하나의 AI 프로그램을 Codex로 바꾸고, 코디네이터에게 "그 직원에게 README.md 첫 줄을 요약해 달라고 맡겨"라고 해요. 도구 이름은 `mcp__plugin_harness-office_work__assign_work`예요. 직원 콘솔에 줄이 생기고, 결과가 받은 편지함으로 오는지(다음에 말할 때 코디네이터에게 전해지는지) 봐요.
4. **Gemini.** 같은 일을 Gemini 직원으로 해요. Gemini assistant `message`의 글자 필드가 `content`인지 확인해요(스파이크에는 이름이 없었어요).
5. **멈추기.** 오래 걸리는 일(`sleep 60` 실행)을 맡기고 직원 창의 "일 멈추기"를 눌러요. 프로세스가 사라지는지(`ps`) 봐요.
6. **파일 고치기.** Codex 직원에게 파일 하나를 고치게 해요. 승인을 묻지 않고 끝나는지 봐요(ADR 0012 결과).

## 결과

| 단계 | 결과 | 메모 |
| --- | --- | --- |
| 1 설치 | 통과 | 머지 전이라 브랜치 폴더를 마켓플레이스로 추가. 설치 후 `assign_work`·`ask_decision` 도구가 보임 |
| 2 띄우기 | 통과 | 주소가 나오고 브라우저로 열림. 서버의 부모 프로세스가 1이라 Claude와 떨어져 돎 |
| 3 Codex | 통과 | 결과가 받은 편지함에 오고, 다음 말에 코디네이터에게 전해짐 |
| 4 Gemini (`content` 필드) | 통과 | 결과 글이 뽑힘. 무료 한도(429)에 걸려 Gemini가 안에서 재시도하느라 4분쯤 걸림 |
| 5 멈추기 | 통과 | `codex exec`와 그 아래 `sleep 120`이 모두 사라지고 "일을 멈췄어요"가 옴 |
| 6 파일 고치기 | 통과 | 승인 없이 `notes.txt`에 한 줄 추가 |
