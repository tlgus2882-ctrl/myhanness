# myhanness — 하네스 오피스

Claude Code로 일하는 AI 팀을 **사무실 화면**으로 보여 주는 앱과, 그 팀을 꾸리는 규칙인 **내 하네스 구조**(my-harness 플러그인)를 함께 담은 저장소예요.

- **사무실 화면(하네스 오피스):** 에이전트가 역할별 직원으로 보이고, 결정할 것은 결재함에 카드로 올라와요. 경영 시뮬레이션 게임처럼 방을 짓고, 도구를 가구로 놓고, 직원을 옮겨요. 지금은 **1차 MVP**예요. 실제 로컬 서버로 돌고 Claude Code의 신호(훅·상태줄·결재 MCP)와 다른 AI(Codex·Gemini)에 이어져요. Mock API는 `pnpm dev` 개발용으로만 남아 있어요.
- **my-harness 플러그인:** 새 프로젝트나 기존 프로젝트에 내 하네스 구조(v1.3)를 적용해요. 시작 설정 → 도구 연결 → 설계(ADR) → 플랜(이슈) → 프로토타입 → 백엔드 → MVP → 페르소나 테스트 → 개선 루프 순서로 진행해요.

## 설치해서 쓰기

저장소 없이 플러그인만 설치해도 앱이 떠요. 빌드한 앱이 플러그인 안(`plugins/harness-office/app`)에 들어 있어요.

```
/plugin marketplace add tlgus2882-ctrl/myhanness
/plugin install harness-office@myhanness
```

보고 싶은 프로젝트에서 `/harness-office:open`을 실행하면 앱이 뜨고 열 주소가 나와요. Claude 세션을 닫아도 서버는 남아요. 처음에는 node 실행을 허락하라고 물어요. 같은 순간에 `/harness-office:open`을 두 번 실행하면 서버가 둘 뜰 수 있어요.

새 버전으로 바꿀 때는 지웠다가 다시 설치해요(버전 번호가 0.1.0으로 고정돼 있어서 업데이트만으로는 안 바뀌어요).

```
/plugin uninstall harness-office@myhanness
/plugin marketplace update myhanness
/plugin install harness-office@myhanness
```

다시 설치한 뒤에도 예전 서버가 떠 있으면 앱이 옛 버전으로 열려요. 예전 서버를 끄고 `/harness-office:open`을 다시 실행해요.

컴퓨터를 다시 켠 뒤에는 이 프로젝트에서 Claude Code에 말을 걸면 사무실이 다시 떠요. 열려 있던 탭은 새로고침하세요.

### 처음 할 일

1. 앱이 열리면 가이드(8단계)가 자동으로 시작돼요. 위쪽 바의 **가이드** 버튼으로 언제든 다시 볼 수 있어요.
2. 결재함(📮)의 **결재 1건**을 눌러 시작 설정 질문 6개에 답해요. 잘 모르겠으면 **추천** 카드를 고르면 돼요.
3. 설정을 마치면 직원이 출근해요. 아래 대화창에 하고 싶은 일을 적으면 코디네이터가 직원들에게 나눠 줘요.

### 사무실 화면에서 할 수 있는 것

- **시작 설정:** 결재함(📮)을 눌러 6가지 질문에 답하면 팀이 만들어져요. 카드를 고르거나 "직접 답하기"에 적어요.
- **방:** 한 번 누르면 선택, 두 번 누르면 방 창(크기 조절, 도구 탭). 키보드는 Tab으로 이동하고 Enter/Space로 선택해요. 건설 메뉴에서 방을 추가하거나 제거해요.
- **도구(가구):** 방을 고르고 건설 메뉴의 도구 칩을 누르면 그 방에 놓여요. 설치·연결 끊기·다시 연결·삭제는 실행할 명령을 보여 주고 확인을 받아요. 목록에 없는 도구는 설치 명령에서 이름을 읽어 두 번 확인한 뒤 추가해요.
- **직원:** 눌러서 일하는 방, AI 프로그램과 모델, 쓸 수 있는 도구를 바꾸고 콘솔을 봐요. 직원 추가·제거, 다른 AI 프로그램 추가도 건설 메뉴에서 해요.
- **대화와 기록:** 아래 대화창으로 코디네이터에게 말해요. "기록 크게 보기"에서 종류별로 거르고 검색해요.
- **보기:** 스페이스바로 전체 50% 보기, 위쪽 바의 −/＋로 확대·축소, 가구와 책상은 끌어서 옮겨요.

### 다른 AI 직원(Codex·Gemini)

1. 직원 창에서 AI 프로그램을 Codex나 Gemini로 바꿔요.
2. 코디네이터에게 "워커 1에게 맡겨"라고 해요. 코디네이터가 `assign_work` 도구(MCP 서버 `work`, 이름은 `mcp__plugin_harness-office_work__assign_work`)로 일을 맡겨요.
3. 진행은 직원 상태와 콘솔에 보이고, 직원 창의 "일 멈추기"로 끊을 수 있어요.
4. 결과는 받은 편지함으로 가서, 코디네이터에게는 다음에 말할 때 전해져요([ADR 0012](docs/adr/0012-other-ai-and-plugin.md)).

팀 파일에 적힌 다른 AI 프로그램(기본 Claude Code·Codex·Gemini 말고)은 처음 일을 맡길 때 결재함에 승인 카드가 떠요. 명령을 확인하고 승인하면 그 뒤로는 바로 실행돼요.

Claude 직원에게는 쓰지 않아요(서브에이전트로 맡겨요). 손으로 돌려 보는 순서는 [docs/guides/other-ai-smoke.md](docs/guides/other-ai-smoke.md)에 있어요.

## 화면

개발용 Mock(`pnpm dev`)에서 시작 설정을 마친 뒤 찍은 화면이에요.

| 사무실 | 결재함 |
| --- | --- |
| ![역할별 직원이 방에서 일하는 사무실 화면](docs/images/01-office.png) | ![직원이 목록에 없는 도구를 요청한 결재 카드](docs/images/02-inbox.png) |
| 방을 짓고 도구를 가구로 놓으면, 직원이 일의 단계에 따라 방을 오가요. | 결정할 것은 카드로 올라와요. 답하면 결재 기록이 남아요. |

| 도구 설치 | 직원 |
| --- | --- |
| ![설치 명령과 외부 서버, 바뀌는 것, 받는 직원을 보여 주는 설치 창](docs/images/03-install.png) | ![일하는 방, AI 프로그램·모델, 쓸 수 있는 도구를 고르는 직원 창](docs/images/04-employee.png) |
| 실행할 명령과 외부 서버, 바뀌는 파일, 도구를 받게 될 직원을 먼저 보여 주고 승인을 받아요. | 일하는 방, AI 프로그램·모델, 쓸 수 있는 도구를 직원마다 정해요. |

## 프로젝트 설정

| 항목 | 값 |
| --- | --- |
| 하네스 | 내 하네스 구조 v1.3 (웹·앱 유형 블록) |
| 수준 | **엔터프라이즈** (클린 아키텍처·DDD) |
| 팀 규모 | **작은 구성** (코디네이터 → 워커, 그리고 어드바이저와 리뷰어) |
| 환경 | Node.js 24 (24.22.3 이상), pnpm 9 |
| 저장소·머지 | 개인 공개 저장소 → 브랜치 보호 (PR 필수 + 체크 통과 필수 + 최신 상태 필수, main·beta1). 머지 큐는 조직 저장소에서만 가능해 쓰지 않음 |
| 브랜치 흐름 | 작업 브랜치 → **beta1** → (전체 테스트·스모크 통과 후) **main** |

## 개발하기

이 저장소를 받아 앱을 고치거나 직접 띄울 때예요.

### Mock으로 열기

앱 화면만 고칠 때는 Mock API로 띄워요. 실제 파일은 건드리지 않아요.

```bash
fnm use 24          # Node 24로 맞추기 (fnm을 쓰는 경우)
pnpm install
pnpm dev            # http://localhost:5173 에서 사무실 화면
```

### 실제 서버로 열기

Mock 대신 실제 파일(`.claude/harness-team.json` 등)을 읽고 쓰는 서버로 열어요.

```bash
pnpm build
pnpm office -- --project <폴더>     # 폴더를 안 쓰면 명령을 친 폴더
```

마지막 줄에 나오는 `http://127.0.0.1:<포트>/?code=<코드>` 주소를 브라우저로 열어요. 코드는 한 번만 쓸 수 있고, 열리면 쿠키로 바뀌어요.

### 플러그인(신호)

`plugins/harness-office/`가 실제 Claude Code의 신호(훅), 결재 MCP 도구, 상태줄을 앱에 이어 줘요. 개발 중에는 서버를 띄운 뒤 같은 프로젝트에서 이렇게 열어요.

```bash
claude --plugin-dir <이 저장소 경로>/plugins/harness-office
```

보고 싶은 프로젝트 폴더에서 실행해요.

- 상태줄은 앱에서 승인해야 걸려요. 마음대로 걸지 않아요.
- 앱에서 보낸 말은 차례가 끝날 때 전해져요. 이때 터미널에 "Stop hook reported a problem"이 보이는 것은 정상이에요.
- 손으로 돌려 보는 순서는 [docs/guides/signals-smoke.md](docs/guides/signals-smoke.md)에 있어요.

### 플러그인 앱 다시 빌드

소스(`src/`, `index.html`, `vite.config.ts`, `package.json`, `plugins/harness-office/statusline.mjs`)를 고치면 `pnpm build:plugin` 뒤 `plugins/harness-office/app`도 함께 커밋해요. 빼먹으면 `pnpm test`가 알려 줘요.

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `pnpm dev` | 개발 서버 (Vite, 5173) |
| `pnpm test` | vitest(도메인·Mock·UI) + `node --test tests/*.test.mjs`(하네스·플러그인·훅) |
| `pnpm exec tsc --noEmit` | 타입 검사 |
| `pnpm e2e` | Playwright 스모크. 전용 포트 5174에 서버를 새로 띄워요 |
| `pnpm build` | 화면(`dist/web`)과 서버(`dist/server`)를 만들어요 |
| `pnpm office -- --project <폴더>` | 실제 서버 실행 (먼저 `pnpm build`) |
| `pnpm e2e:server` | 빌드 후 실제 서버를 띄워 브라우저로 방을 추가해 보는 스모크 |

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

`src/server/`가 실제 서버, `src/adapters/remote/`가 그 서버와 이야기하는 두 번째 `OfficeApi` 어댑터예요. 신호·다른 AI 연결은 플랜 07·08에서 이어가요.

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
| [docs/spikes](docs/spikes) | 스파이크 결과 (MCP 대기, Codex 신호, 훅 이벤트, 사용 한도, 세션에 말 넣기 …) |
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
| 사무실 화면 스파이크 4개 (플랜 04, [#10](https://github.com/tlgus2882-ctrl/myhanness/issues/10)) | 완료 (설계 변경 없음) |
| 백엔드 1 (서버·실제 어댑터, 플랜 06) | 완료 |
| 플랜 07 (신호) | 완료 (손 스모크 통과, [signals-smoke](docs/guides/signals-smoke.md)) |
| 플랜 08 (다른 AI·플러그인) | 완료 (손 스모크 통과, [other-ai-smoke](docs/guides/other-ai-smoke.md)) |
| 백엔드 릴리스 (플랜 06~08, PR #29) | 완료, main에 머지 |
| 옛 팀 파일로도 앱 열기 (PR #30, #31) | 완료, main에 머지 |
| P1 묶음 (#12 입력 검사, #14 접근성·키보드, #15 설계 누락, PR #33) | 완료, beta1에 머지 → main 릴리스(PR #34) |
| 1차 MVP 최종 리뷰 = 페르소나 테스트 (첫 사용자·하네스 숙련자·보안 중시, 통과선 충족) | 완료. P0 [#35](https://github.com/tlgus2882-ctrl/myhanness/issues/35)·[#36](https://github.com/tlgus2882-ctrl/myhanness/issues/36)·[#37](https://github.com/tlgus2882-ctrl/myhanness/issues/37)과 묶음 [#38](https://github.com/tlgus2882-ctrl/myhanness/issues/38)·[#39](https://github.com/tlgus2882-ctrl/myhanness/issues/39)·[#40](https://github.com/tlgus2882-ctrl/myhanness/issues/40)이 나왔어요 |
| P0 묶음 (`fix/p0-persona`) | 완료, beta1에 머지(PR #42) → main 릴리스(PR #43) |
| #41 실행 프로그램 승인 (`fix/runtime-trust`) | 완료, beta1에 머지(PR #45) → main 릴리스(PR #46). 팀 파일에서 온 다른 AI 프로그램은 이 컴퓨터에서 한 번 승인해야 실행돼요. 승인 기록은 프로젝트 밖 `~/.harness-office/trust.json`에 둬요 |
| #44 Gemini 저장소 설정 승인 (`fix/gemini-trust`) | Gemini로 띄우는 직원은 저장소의 `.gemini/`·`.env` 내용을 이 컴퓨터에서 승인해야 일해요. 내용이 바뀌면 다시 물어요 |
| #39 페르소나 2 P1 (`fix/persona2`) | Context7 앱 설치, 창 포커스, 하단 막대·팝업 가림 |
| #40 페르소나 3 P1 (`fix/persona2`) | 설치 미리보기의 위험·바뀌는 것, 다른 이름 Context7 CVE 검사, 권한 설명, 접속 코드 안내 |
| #38 페르소나 1 P1 (`fix/persona2`) | 시작 설정 안내·완료 알림, 쉬운 말 선택지, 직원 수 문구, 직원 설명, 빈 방 용도 |
| #17 작은 개선·테스트 빈자리 (`fix/p2`) | 설치 창의 놓을 방, 치우기 실패 알림, 선택 상자 잠금, 가이드 강조 다시 재기, 방 축소 뒤 걸음 |
| 껐다 켠 뒤 다시 열기 (`fix/p2`) | 서버가 꺼져 있으면 첫 말에서 다시 띄워요. 사용량 계기판에 설명·받은 시각을 달고 마지막 값을 남겨요. 옛 팀 파일로 열리면 결재함에서 알려요 |
| 사용량 계기판 (`fix/usage-context`) | 데스크톱 앱에서도 컨텍스트 값이 바뀜(Stop 훅이 대화 기록으로 계산), 한도 값이 없으면 터미널에서만 받는다고 안내, 30분 넘은 값은 흐리게, 표시 단계 설명 |
| #16 외형 (`fix/p2`) | 역할 소품, 코디네이터 큰 책상·명패, 표시 단계 1 아이콘 거르기, ⏸ 일시정지, 내보낸 직원 퇴장 걸음 |

## 다음에 할 일

이어서 시작할 때 이 순서대로 하면 돼요.

1. **환경 정리**
   - 5173에서 오래 켜져 있는 `pnpm dev`가 있으면 끄기. 그래야 `pnpm e2e`가 돌아가요.
   - `git switch beta1 && git pull`로 최신 상태에서 시작.
2. **플러그인 설치·업데이트**
   - Claude Code에서 `/plugin marketplace add tlgus2882-ctrl/myhanness` 뒤 `/plugin install my-harness@myhanness`, `/plugin install harness-office@myhanness`.
   - harness-office 버전은 0.1.0으로 고정돼 있어요(커밋된 테스트). 새 릴리스를 받으려면 `/plugin uninstall` → `/plugin marketplace update myhanness` → `/plugin install` 순서로 다시 설치해요.
   - 조직 카탈로그의 예전 my-harness가 겹치면 `/plugin`에서 끄기. 조직 카탈로그 자체는 Owner가 바꿔야 해요.
3. **개선 이슈 P2**
   - [#16](https://github.com/tlgus2882-ctrl/myhanness/issues/16) 외형(디자이너 리뷰 때)
   - [#17](https://github.com/tlgus2882-ctrl/myhanness/issues/17) 작은 개선·테스트 빈자리

Claude Code에서는 `/my-harness:my-harness`로 하네스를 불러온 뒤 "README의 다음에 할 일 3번부터 이어서"라고 하면 돼요.
