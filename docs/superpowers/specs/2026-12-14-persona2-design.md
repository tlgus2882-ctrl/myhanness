# #39 페르소나 2(하네스 숙련자) P1 — 짧은 설계

승인: 사용자, 2026-12-14 ("그대로 진행해줘")

## 왜
1차 MVP 페르소나 테스트(키보드 위주 숙련자)에서 나온 P1 세 개를 고친다. P2는 이번 범위 밖(#17과 함께).

## 목표
1. **Context7 설치가 항상 막힘**: `requestInstall`이 `checkInstall(tool)`에 버전을 넘기지 않아 늘 `Context7 버전을 확인할 수 없어 설치하지 않습니다 (없음)`이 나온다. 허용 목록의 설치 명령에는 버전이 `@upstash/context7-mcp@4.9.8`처럼 고정돼 있다.
   - 서버 Effects에 `installVersion?(tool: ToolEntry): string | undefined`를 더한다. 설치 명령 인자 중 `<패키지>@<버전>`(맨 앞 `@` scope는 패키지 이름의 일부) 모양에서 버전을 읽는다. `requestInstall`은 `checkInstall(tool, await this.effects.installVersion?.(tool))`로 부른다.
   - Effects가 없는 곳(Mock)은 지금처럼 버전을 모르므로 거절한다(커밋된 `tests/adapters/mock-v2.test.ts`가 이를 고정).
2. **창 포커스**: 공통 `Window`가 처음 열릴 때 포커스를 창 안 첫 입력칸(`input`·`select`·`textarea`, 비활성 제외)으로, 없으면 닫기 말고 첫 버튼으로 옮긴다. 둘 다 없으면 창 자체(`tabIndex={-1}`). 창이 닫히면(언마운트) 열기 전 포커스가 있던 요소가 아직 문서에 있으면 그리로 돌려준다. 닫기 ✕는 이미 `aria-label="닫기"`가 있어 그대로 둔다.
3. **화면 가림**
   - 하단 대화 막대의 최근 기록 3줄은 줄마다 한 줄로 자른다(`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`, 전체 글은 `title`로). 막대 높이가 기록 길이로 늘지 않는다.
   - 사무실에서 방(더블클릭)·가구(클릭)를 눌러 여는 창은, 누른 위치가 화면 오른쪽 절반이면 왼쪽(`left: 12px`)에 띄운다. 왼쪽 절반이면 지금처럼 오른쪽. 하단 메뉴 칩이나 키보드로 연 창은 지금처럼 오른쪽.

## 하지 않는 것
- P2 항목(옛 팀 파일 안내, 도구 탭 문구 중복, 직원 id 미리보기, 기록 필터 라벨, 에이전트 파일 문구 반복).
- 창 드래그·크기 조절, 사무실 자동 맞춤 확대.
- 포커스 가두기(Tab이 창 밖으로 나가는 것 막기).

## 방법 비교
- 버전: A. 서버가 고정 버전을 읽어 넘김(고름). B. 설치 창에 버전 입력칸 — 사용자가 할 일이 늘고, 실제 설치되는 버전과 어긋날 수 있다. C. `checkInstall`이 argv를 직접 읽음 — Mock도 통과해 커밋된 테스트와 충돌.
- 창 위치: A. 누른 쪽 반대편에 띄움(고름). B. 결재함 방만 피해 자리 계산 — 방 배치마다 계산이 복잡.

## 빌더에게 맡기는 것
- 창 위치 정보를 WindowSpec(`room`·`furniture`에 선택 필드 `left?: true`)으로 넘길지 다른 길로 넘길지.
- 포커스 이동 구현(`useEffect` + ref).
