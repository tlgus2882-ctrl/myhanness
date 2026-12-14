# #17 작은 개선과 테스트 빈자리 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** #17의 작은 동작 결함을 고치고, 역할 이름 복사본을 하나로 합치고, 빈 테스트 자리를 새 테스트 파일로 채운다.

**Architecture:** 대부분 `src/ui/*` 한두 줄 수정. 가이드 재기는 `GuideStep`에 `zoom`·`setupDone`을 넘긴다. 방 축소 걸음은 `useWalk`의 방 변경 효과에서 출발점을 고친다. `ROLE_KO`는 `src/domain/team.ts`로 옮긴다.

**Tech Stack:** React 19, TypeScript, Vitest(jsdom) + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-p2-small-fixes-design.md`

## Global Constraints

- 커밋된 테스트 파일은 절대 고치지 않는다(훅이 막는다). 새 테스트 파일만 더한다.
- 브라우저 코드(src/domain, src/app, src/ui, src/adapters)는 `node:`를 import하지 않는다.
- 사용자에게 보이는 문구는 한국어 "~해요"체.
- 명령 앞에 `eval "$(fnm env)" && fnm use 24 >/dev/null && ` (Node 24).
- 각 작업 끝에 `pnpm test`, `pnpm exec tsc --noEmit -p .`가 통과해야 한다.
- 진짜 `~/.harness-office`를 만들지 않는다.

## Review Focus

- 설치 창에서 고른 방이 없을 때(`selectedRoom === null`): 놓을 방 줄이 없어야 한다 — Task 1 테스트.
- 가이드 대상이 없을 때(`querySelectorAll`이 0개): 강조 없이 글만, 오류 없음 — Task 2 테스트.
- 직원 창 선택 상자 요청이 실패해도 잠금이 풀려야 한다 — Task 1 테스트.
- 방 축소 뒤 걷는 중인 직원(쉬는 중이 아님)은 지금 동작 그대로(복도 경로 허용) — Task 2에서 `rest` 조건으로만 바꾼다.
- 대화창: 실패 뒤 같은 글로 다시 보내 실패하면 알림이 다시 보인다 — Task 1 테스트.

---

### Task 1: 창·결재함·대화창 동작과 역할 이름 정리

**Files:**
- Modify: `src/ui/ToolWindows.tsx` (InstallWindow 놓을 방 줄, 치우기 실패 알림)
- Modify: `src/ui/InboxWindow.tsx` (카드 id 비교)
- Modify: `src/ui/StaffWindows.tsx` (선택 상자 잠금, 'fail' 제외, `적용 중…` role=status, ROLE_KO re-export)
- Modify: `src/ui/ChatBar.tsx` (글 고치면 실패 알림 지움)
- Modify: `src/domain/team.ts` (ROLE_KO 추가), `src/domain/agentFile.ts`, `src/ui/Sprite.tsx`, `src/ui/OfficeView.tsx` (ROLE_KO 가져다 쓰기)
- Modify: `src/ui/App.tsx` 26줄 `;` 위치
- Test: `tests/ui/p2-windows.test.tsx` (새 파일)

**Interfaces:**
- Produces: `export const ROLE_KO: Record<Role, string>` in `src/domain/team.ts` (값은 지금 `StaffWindows.tsx:37`과 같다). `StaffWindows.tsx`는 `export { ROLE_KO } from '../domain/team'` 형태로 계속 내보낸다.

- [ ] **Step 1: 실패하는 테스트 쓰기** — `tests/ui/p2-windows.test.tsx`. 기존 UI 테스트(`tests/ui/v2-tools.test.tsx`, `tests/ui/p0-tool-actions.test.tsx`)가 Mock API와 App을 띄우는 방식을 그대로 따른다. 테스트:
  - `설치 창은 열 때 고른 방 이름을 보여 준다`: 방을 고른 뒤 도구 설치 창을 열면 `놓을 방: <그 방 이름>`과 `창을 연 뒤 고른 방은 반영되지 않아요`가 보인다.
  - `방을 고르지 않고 열면 놓을 방 줄이 없다`.
  - `가구 치우기가 실패하면 알린다`: `api.unplace`를 거절하게 만들고 누르면 `role=alert`에 그 오류 문구, 버튼이 다시 눌린다.
  - `결재함 도구 요청 카드는 id로 창을 연다`: `toolRequest`가 있고 카드 `{id:'add', label:'다른 글자'}`인 결재를 답하면 직접 추가 창이 열린다. `{id:'deny'}`는 열지 않는다.
  - `직원 창 선택 상자는 바꾸는 동안 잠긴다`: `assignRole`을 끝나지 않는 Promise로 두고 모델을 바꾸면 방·프로그램·모델 세 상자가 disabled. 거절하면 다시 풀린다.
  - `실패한 직원은 일하는 중으로 세지 않는다`: activity `'fail'`인 직원만 고르면 `지금 일하는 중이에요` 문구가 없다.
  - `적용 중 표시는 status다`: 도구 체크를 끝나지 않게 두면 `getByRole('status')`가 `적용 중…`.
  - `대화창 실패 알림은 글을 고치면 사라진다`, `다시 실패하면 다시 보인다`.
  - `ROLE_KO는 domain에서 온다`: `import { ROLE_KO } from '../../src/domain/team'`의 값이 `StaffWindows`의 `ROLE_KO`와 같은 객체.
- [ ] **Step 2: 실패 확인** — `pnpm exec vitest run tests/ui/p2-windows.test.tsx` → 위 테스트들 FAIL.
- [ ] **Step 3: 구현**
  - InstallWindow: `selectedRoom`이 있으면 `state.rooms`에서 이름을 찾아 `<p className="note">놓을 방: {name} (창을 연 뒤 고른 방은 반영되지 않아요)</p>`를 RequestWindow 안 미리보기 위에 보이게 한다(RequestWindow에 선택적 `intro?: React.ReactNode` prop을 더해 `Window` 첫 자식으로 그린다).
  - 치우기: `catch (e) { setUnplaceErr(msg(e)); setBusy(false); }` + `role="alert"` 문단.
  - InboxWindow: `c.label === '직접 추가 창 열기'` → `c.id === 'add'`, `c.label === '승인 창 열기'` → `c.id === 'open'`.
  - StaffWindows: `const [busy, setBusy] = useState(false)`; 방·프로그램·모델 변경은 `lock(p)`로 감싸 `setBusy(true)` → `finally setBusy(false)`; 세 select에 `disabled={busy}`. `working` 필터에 `e.activity !== 'fail'`. `적용 중…` span에 `role="status"`.
  - ChatBar: input `onChange`에서 `setErr(false)`도 함께.
  - ROLE_KO 이동, `Sprite.ROLE`·`agentFile` 내부 복사본 삭제 후 import.
  - App.tsx 26줄: `...: null; } }); // 저장소를 못 읽으면 본 걸로 친다`.
- [ ] **Step 4: 통과 확인** — `pnpm exec vitest run tests/ui/p2-windows.test.tsx` PASS, 그리고 `pnpm test`, `pnpm exec tsc --noEmit -p .` 통과.
- [ ] **Step 5: 커밋** — `fix: 설치 창 방·치우기 실패·선택 잠금 등 작은 동작 (#17)`

### Task 2: 가이드 재기와 방 축소 걸음, 빈 방 안내

**Files:**
- Modify: `src/ui/Guide.tsx`, `src/ui/App.tsx` (GuideStep에 `zoom`, `setupDone` 넘기기), `src/ui/app.css` (`.guide-box.top`)
- Modify: `src/ui/useWalk.ts`
- Modify: `src/ui/OfficeView.tsx` (작은 방 빈 방 안내 숨김)
- Test: `tests/ui/p2-guide-walk.test.tsx` (새 파일), `tests/ui/p2-walk.test.ts` (새 파일, 필요하면)

**Interfaces:**
- `GuideStep` props에 `zoom?: number`, `setupDone?: boolean` 추가(선택적 — 기존 테스트의 호출이 깨지지 않게).
- `export function unionRect(rs: DOMRect[]): DOMRect | undefined` in `src/ui/Guide.tsx` (빈 배열이면 undefined).
- `export const startPoint = (cur: P, prevRoom: string | null, rects: Record<string, Rect>, resting: boolean): P` in `src/ui/useWalk.ts`: `resting`이고 `roomAt(rects, cur)`가 null이고 `prevRoom` rect가 있으면 `clampIn(rects[prevRoom], cur)`, 아니면 `cur`.

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - `unionRect`: 두 사각형 `{left:0,top:0,w10,h10}`·`{left:20,top:5,w10,h10}` → `left 0, top 0, width 30, height 15`. 빈 배열 → undefined.
  - `재화 단계는 계기판 전부를 감싼다`: 재화 단계를 열면 `.guide-spot` 너비가 모든 `.meter`를 덮는다(`getBoundingClientRect`를 `vi.spyOn(Element.prototype, …)`로 요소마다 다른 값으로 흉내).
  - `확대·축소하면 다시 잰다`: `zoom` prop을 바꿔 다시 그리면 `.guide-spot` 위치가 새 값.
  - `대상이 아래쪽이면 상자를 위로`: 대상 top이 `window.innerHeight * 0.6` → `.guide-box`에 `top` 클래스. 위쪽이면 없음.
  - `대상이 없으면 강조 없이 글만`.
  - `시작 설정을 마쳤으면 1단계에서 시작 설정 안내를 뺀다`: `setupDone` true → 1단계 글에 `시작 설정(질문 6개)` 없음, 결재함 설명은 남음. false면 있음.
  - `startPoint`: 방이 줄어 cur가 방 밖·resting → 방 안으로 잘린 점. resting false → cur 그대로. prevRoom 없음 → cur.
  - `작은 방에는 빈 방 안내가 없다`: w 3 방 → `.room-hint` 없음.
  - `빈 방 안내는 직원이 들어오면 사라지고 나가면 다시 나온다`, `대표실·결재함에는 없다`.
- [ ] **Step 2: 실패 확인** — `pnpm exec vitest run tests/ui/p2-guide-walk.test.tsx` FAIL.
- [ ] **Step 3: 구현**
  - Guide: `measure`는 `document.querySelectorAll(s.target)`의 사각형들을 `unionRect`로 합친다. 효과 의존성에 `zoom`; `scroll`은 `window.addEventListener('scroll', measure, true)`. 상자 클래스: `rect && rect.top > window.innerHeight / 2 ? 'guide-box top' : 'guide-box'`. 1단계 글: `i === 0 && setupDone`이면 `'처음에는 여기서 시작 설정(질문 6개)부터 해요. '` 접두를 뺀 글.
  - App: `<GuideStep … zoom={zoom} setupDone={state.setupStep === null} />`.
  - css: `.guide-box.top { top: 80px; bottom: auto; }`.
  - useWalk: `prevRoom` ref(지난 `room`)를 두고, 방 변경 효과에서 출발점을 `startPoint(cur.current, prevRoom, rs, w.current.i >= w.current.pts.length)`로. 출발점이 바뀌면 `cur.current`도 그 점으로.
  - OfficeView: 빈 방 안내 조건에 `room.w >= 4 && room.h >= 3`(방 크기 필드는 `layoutRooms`/Room 타입에 있는 이름 그대로).
- [ ] **Step 4: 통과 확인** — 새 테스트 PASS, `pnpm test`, tsc 통과.
- [ ] **Step 5: 커밋** — `fix: 가이드 강조 다시 재기·방 축소 뒤 걸음·작은 방 안내 (#17)`

### Task 3: 테스트 빈자리 채우기

**Files:**
- Test: `tests/ui/p2-gaps.test.tsx`, `tests/domain/p2-gaps.test.ts`, `tests/app/p2-gaps.test.ts` (새 파일들)
- 제품 코드는 고치지 않는다. 테스트가 실제 결함을 드러내면 그 결함만 최소로 고치고 보고서에 적는다.

- [ ] **Step 1: 테스트 쓰기**
  - app: `콘솔 구독을 해제하면 새 줄이 오지 않는다` (`core.watchConsole`의 반환값 호출 뒤 신호를 보내도 콜백 미호출; `tests/app/signals-core.test.ts`의 준비 방식을 따른다).
  - ui: `프로그램을 바꾸면 모델이 그 프로그램의 첫 모델로 바뀐다`, `방 제거는 최종 승인 전에는 방이 그대로다`, `어드바이저를 모두 내보내면 상담 요청은 코디네이터가 받아요가 보인다`, `다른 AI를 추가하면 목록에 나타난다`(`findByRole('option', …)` 등으로 실제로 기다린다), `한글 입력 중 Enter는 보내지 않는다`(`fireEvent.keyDown(input, { key: 'Enter', isComposing: true })`), `Enter와 클릭이 겹쳐도 한 번만 보낸다`(sendToCoordinator 호출 1회).
  - domain: `removeRooms`가 고정 방이면 `고정된 방은 지울 수 없어요`, 남는 방이 없으면 `직원이 옮겨 갈 방이 남지 않아요`. `meter` 경계값: 69.9→ok, 70→warn, 79.9→warn, 80→bad, null→null, NaN→null, -5→left 100, 150→left 0.
- [ ] **Step 2: 실행** — `pnpm exec vitest run tests/*/p2-gaps.test.ts*` PASS(이미 맞는 동작이면 바로 통과해도 된다 — 빈자리를 고정하는 테스트다). 실패하면 원인을 보고 결함이면 고친다.
- [ ] **Step 3: 전체 확인** — `pnpm test`, tsc 통과.
- [ ] **Step 4: 커밋** — `test: #17 테스트 빈자리 채우기`
