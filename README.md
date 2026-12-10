# myhanness — 하네스 오피스

Claude Code로 일하는 AI 팀을 **사무실 화면**으로 보여 주는 앱과, 그 팀을 꾸리는 규칙인 **내 하네스 구조**(my-harness 플러그인)를 함께 담은 저장소예요.

- **사무실 화면(하네스 오피스):** 에이전트가 역할별 직원으로 보이고, 결정할 것은 결재함에 카드로 올라와요. 경영 시뮬레이션 게임처럼 방을 짓고, 도구를 가구로 놓고, 직원을 옮겨요. 지금은 **프로토타입 2차**이고 실제 Claude Code 대신 **Mock API**로 돌아가요.
- **my-harness 플러그인:** 새 프로젝트나 기존 프로젝트에 내 하네스 구조(v1.3)를 적용해요. 시작 설정 → 도구 연결 → 설계(ADR) → 플랜(이슈) → 프로토타입 → 백엔드 → MVP → 페르소나 테스트 → 개선 루프 순서로 진행해요.

## 프로젝트 설정

| 항목 | 값 |
| --- | --- |
| 하네스 | 내 하네스 구조 v1.3 (웹·앱 유형 블록) |
| 수준 | **엔터프라이즈** (클린 아키텍처·DDD) |
| 팀 규모 | **작은 구성** (코디네이터 → 워커, 그리고 어드바이저와 리뷰어) |
| 환경 | Node.js 24 (24.22.3 이상), pnpm 9 |
| 저장소·머지 | 개인 공개 저장소 → 브랜치 보호 (PR 필수 + 체크 통과 필수 + 최신 상태 필수, main·beta1). 머지 큐는 조직 저장소에서만 가능해 쓰지 않음 |
| 브랜치 흐름 | 작업 브랜치 → **beta1** → (전체 테스트·스모크 통과 후) **main** |

## 빠른 시작

```bash
fnm use 24          # Node 24로 맞추기 (fnm을 쓰는 경우)
pnpm install
pnpm dev            # http://localhost:5173 에서 사무실 화면
```

처음 열면 가이드(8단계)가 자동으로 시작돼요. 위쪽 바의 **가이드** 버튼으로 언제든 다시 볼 수 있어요.

### 사무실 화면에서 할 수 있는 것

- **시작 설정:** 결재함(📮)을 눌러 6가지 질문에 답하면 팀이 만들어져요. 카드를 고르거나 "직접 답하기"에 적어요.
- **방:** 한 번 누르면 선택, 두 번 누르면 방 창(크기 조절, 도구 탭). 키보드는 Tab으로 이동하고 Enter/Space로 선택해요. 건설 메뉴에서 방을 추가하거나 제거해요.
- **도구(가구):** 방을 고르고 건설 메뉴의 도구 칩을 누르면 그 방에 놓여요. 설치·연결 끊기·다시 연결·삭제는 실행할 명령을 보여 주고 확인을 받아요. 목록에 없는 도구는 설치 명령에서 이름을 읽어 두 번 확인한 뒤 추가해요.
- **직원:** 눌러서 일하는 방, AI 프로그램과 모델, 쓸 수 있는 도구를 바꾸고 콘솔을 봐요. 직원 추가·제거, 다른 AI 프로그램 추가도 건설 메뉴에서 해요.
- **대화와 기록:** 아래 대화창으로 코디네이터에게 말해요. "기록 크게 보기"에서 종류별로 거르고 검색해요.
- **보기:** 스페이스바로 전체 50% 보기, 위쪽 바의 −/＋로 확대·축소, 가구와 책상은 끌어서 옮겨요.

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `pnpm dev` | 개발 서버 (Vite, 5173) |
| `pnpm test` | vitest(도메인·Mock·UI) + `node --test tests/*.test.mjs`(하네스·플러그인·훅) |
| `pnpm exec tsc --noEmit` | 타입 검사 |
| `pnpm e2e` | Playwright 스모크. 전용 포트 5174에 서버를 새로 띄워요 |

> `pnpm e2e`가 "Found another Vite dev process for this project"로 실패하면, 같은 폴더에서 `pnpm dev`가 이미 돌고 있는 거예요. 그 서버를 끄고 다시 돌려요.

## 구조

클린 아키텍처로, 안쪽은 바깥쪽을 모르게 나눴어요.

```
src/
  domain/          규칙만 (React·브라우저 모름)
    rooms.ts         방 배치·크기
    tools.ts         도구 상태, 설치 명령 검사(parseInstall)
    team.ts          직원·역할·추천 방
    runtimes.ts      AI 프로그램(Claude Code, Codex, 다른 AI)
    decision.ts      결재 카드·직접 답하기
    setup.ts         시작 설정 6단계
    meters.ts        사용량 계기판·기록 거르기
    guard.ts, allowlist.ts  설정 보호, 허용 도구 목록
  app/OfficeApi.ts  포트: 화면이 쓰는 API 모양
  adapters/mock/    Mock 구현 (MockOfficeApi, 시뮬레이션)
  ui/               React 화면 (OfficeView, 창들, 가이드, 대화창 …)
tests/
  domain/ adapters/ ui/   vitest
  e2e/                    Playwright 스모크
  *.test.mjs              하네스 템플릿·플러그인·훅 테스트
```

실제 Claude Code와 연결하는 어댑터는 아직 없어요. 백엔드 플랜에서 `OfficeApi`를 구현하는 두 번째 어댑터로 만들어요.

## my-harness 플러그인

이 저장소 자체가 Claude Code 플러그인이자 마켓플레이스예요.

| 경로 | 내용 |
| --- | --- |
| `.claude-plugin/plugin.json` | 플러그인 정보 (my-harness 1.3.0) |
| `.claude-plugin/marketplace.json` | 마켓플레이스 `myhanness` |
| `skills/my-harness/SKILL.md` | 하네스를 불러와 시작 설정부터 안내하는 스킬 |
| `templates/HARNESS.md` | 하네스 기본 사본 (v1.3) |

설치 (Claude Code 2.1.275 이상):

```
/plugin marketplace add tlgus2882-ctrl/myhanness
/plugin install my-harness@myhanness
```

설치하지 않고 한 번만 써 보려면 `claude --plugin-dir /path/to/myhanness`로 시작해요. 하네스 원본은 노션 "내 하네스 구조" 페이지이고, 프로젝트마다 `.claude/harness-source.json`에서 출처를 정해요.

## Claude Code 설정 (`.claude/`)

- `settings.json`: 위험한 명령 차단(`rm -rf`, 강제 푸시, `git reset --hard`, `.env`·비밀 파일 읽기, 워크플로 수정 등). `git push`는 매번 확인.
- 훅
  - `protect-committed-tests.mjs`: 커밋된 테스트 파일은 고치지 못하게 막아요. 새 테스트는 새 파일로 써요.
  - `context-check.mjs`: 컨텍스트 사용량을 확인하고, 압축 뒤에 상태를 되살려요.
- `harness-source.json`(하네스 출처), `harness-team.json`(팀 규모).
- `.github/workflows/**`는 Claude가 고치지 않아요(CODEOWNERS 사용자 리뷰).

## 문서

| 위치 | 내용 |
| --- | --- |
| [docs/adr](docs/adr/README.md) | 결정 기록 0001–0009 (팀 규모, 사무실 평면도, 결재함, 배포, 구조, 경영 시뮬레이션 화면 …) |
| [docs/superpowers/specs](docs/superpowers/specs) | 설계 문서 (하네스 오피스, 경영 시뮬레이션 화면) |
| [docs/superpowers/plans](docs/superpowers/plans) | 플랜 01–05 |
| [docs/spikes](docs/spikes) | 스파이크 결과 (MCP 대기, Codex 신호, 훅 이벤트 …) |
| [docs/mockups](docs/mockups) | 시험판 HTML |

## 진행 상황

| 단계 | 상태 |
| --- | --- |
| 하네스 v1.2 → v1.3 (플랜 01) | 완료 |
| 스파이크 3개: 결재 대기, Codex 신호, 훅 이벤트 (플랜 02) | 완료 |
| 프로토타입 1차 (플랜 03) | 완료 |
| 경영 시뮬레이션 화면 설계 (ADR 0009) | 완료 |
| 프로토타입 2차 (플랜 05, PR #9) | 완료, main에 머지 |
| 플러그인 마켓플레이스 (PR #18) | 완료, main에 머지 |
| **사무실 화면 스파이크 4개 (플랜 04, [#10](https://github.com/tlgus2882-ctrl/myhanness/issues/10))** | **다음 차례** |
| 백엔드(실제 어댑터) 플랜 | 스파이크 결과를 보고 작성 |

## 다음에 할 일

이어서 시작할 때 이 순서대로 하면 돼요.

1. **환경 정리**
   - 5173에서 오래 켜져 있는 `pnpm dev`가 있으면 끄기. 그래야 `pnpm e2e`가 돌아가요.
   - `git switch beta1 && git pull`로 최신 상태에서 시작.
2. **플러그인 v1.3 쓰기**
   - Claude Code에서 `/plugin marketplace add tlgus2882-ctrl/myhanness`, `/plugin install my-harness@myhanness`.
   - 조직 카탈로그의 예전 my-harness가 겹치면 `/plugin`에서 끄기. 조직 카탈로그 자체는 Owner가 바꿔야 해요.
3. **플랜 04 스파이크 실행 ([#10](https://github.com/tlgus2882-ctrl/myhanness/issues/10))**
   - 플랜: `docs/superpowers/plans/2026-12-11-04-tycoon-spikes.md`
   - 확인할 것 4가지:
     - 다른 AI CLI의 비대화형 실행과 진행 출력 (Gemini CLI 등 하나 설치 필요)
     - 5시간·주간 사용 한도를 어디서 읽을 수 있는지
     - 앱에서 보낸 말을 실행 중인 메인 세션에 넣을 수 있는지
     - 서브에이전트 `tools` 제한이 MCP에도 걸리는지
   - 결과는 `docs/spikes/`에 "질문 / 한 일 / 관찰 / 결론 / 설계에 미치는 영향"으로 적고, 설계와 다르면 ADR 0009에 한 줄 더하기.
4. **백엔드 플랜 쓰기 전에 정할 것 ([#13](https://github.com/tlgus2882-ctrl/myhanness/issues/13))**
   - 실제 어댑터의 미리보기 확인 단계
   - watch 계약
   - deny 규칙과 다시 연결
   - 목록 밖 CLI의 deny 규칙
   - 승인 실패 후 재시도
5. **백엔드(실제 어댑터) 플랜** → `/writing-plans` → 이슈로 올리기 → 구현.
6. **개선 이슈 (프로토타입 2차 리뷰에서 나온 것)**
   - P1: [#12](https://github.com/tlgus2882-ctrl/myhanness/issues/12) 입력 검사, [#14](https://github.com/tlgus2882-ctrl/myhanness/issues/14) 접근성, [#15](https://github.com/tlgus2882-ctrl/myhanness/issues/15) 설계 누락 2개
   - P2: [#16](https://github.com/tlgus2882-ctrl/myhanness/issues/16) 외형(디자이너 리뷰 때), [#17](https://github.com/tlgus2882-ctrl/myhanness/issues/17) 작은 개선·테스트 빈자리

Claude Code에서는 `/my-harness:my-harness`로 하네스를 불러온 뒤 "README의 다음에 할 일 3번부터 이어서"라고 하면 돼요.
