# LineFlow Cloudflare 공개 + D1 저장 + 기술팀 투자비 요청 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** LineFlow를 Cloudflare 공개 주소에서 열고, 데이터를 D1에 저장하며, 견적 요청을 저장하면 기술팀 투자비 요청이 만들어져 회신 투자비가 손익에 반영되게 한다.

**Architecture:** Cloudflare Worker 하나가 Vite 빌드 결과(`dist/`)를 정적 파일로 내보내고 `/api/data` 요청만 직접 처리한다. 앱 데이터는 지금처럼 한 덩어리(JSON)로 다루고 D1 표의 한 행에 저장한다. 브라우저 저장은 그대로 두어 서버가 안 될 때도 앱이 동작한다.

**Tech Stack:** Vite + React 19 + TypeScript, vitest, Cloudflare Workers(정적 자산) + D1, wrangler CLI.

**Spec:** `docs/superpowers/specs/2026-12-09-cloudflare-tech-request-design.md` (설계의 "Pages"는 같은 일을 하는 Workers 정적 자산으로 구현한다. 배포 명령이 하나로 줄기 때문이다.)

## Global Constraints

- 제출 목표 2026-12-11 21:00. 각 Task가 끝난 상태는 그대로 제출 가능해야 한다.
- `main`과 `phase1`에서 직접 작업하지 않는다. 브랜치는 `feat/cloudflare-tech-request`.
- 커밋은 님이 브라우저에서 확인하고 괜찮다고 답한 뒤에만 한다. 커밋 메시지는 한국어 한 줄, "무엇을 왜".
- 저장소·커밋·슬라이드에 토큰, API 키, 메일 주소, 실제 고객사명·금액을 쓰지 않는다. 비밀값은 Bitwarden(`bws`) 또는 `wrangler secret`으로만 다룬다.
- 화면과 D1에는 가상 데이터만 둔다. `real_data/`, `hermes_input/`, `references/`는 계속 Git에서 제외한다.
- 기존 테스트 32개는 계속 통과한다. 매 Task 끝에 `npm test && npm run lint && npm run build`.
- 메일 자동 발송(설계 4단계)은 이 계획에 없다. 도메인이 준비되면 별도 계획으로 쓴다.

## Review Focus

1. 서버에 연결되지 않을 때(오프라인, 배포 전 로컬): 앱은 브라우저 저장으로 정상 동작하고 상태를 "이 브라우저에만 저장됨"으로 보여야 한다. → Task 3
2. 깨졌거나 너무 큰 데이터가 서버로 올 때: 거절하고 기존 저장 데이터는 그대로여야 한다. → Task 2
3. 첫 서버 조회가 끝나기 전에 화면에서 수정할 때: 조회 전 데이터로 서버를 덮어쓰지 않아야 한다. → Task 3
4. 이미 투자비 요청이 있는 견적에서 다시 요청할 때: 요청이 두 건이 되지 않아야 한다. → Task 4
5. 투자비 회신이 비었거나 음수이거나 숫자가 아닐 때: 거절하고 견적은 바뀌지 않아야 한다. → Task 4

## File Structure

| 파일 | 역할 |
|---|---|
| `wrangler.jsonc` (신규) | Worker 이름, 정적 자산 폴더, D1 연결 |
| `worker/index.ts` (신규) | Cloudflare 진입점. `/api/*`는 `handleApi`로, 나머지는 정적 자산으로 |
| `worker/api.ts` (신규) | `/api/data` 읽기·쓰기 규칙. D1을 모르는 순수 로직 |
| `worker/api.test.ts` (신규) | 위 규칙의 테스트 |
| `worker/schema.sql` (신규) | D1 표 정의 |
| `tsconfig.worker.json` (신규) | `worker/` 타입 검사 |
| `src/lib/appDataShape.ts` (신규) | 데이터 모양 검사. 브라우저와 Worker가 함께 쓴다 |
| `src/lib/remoteStore.ts` (신규) | 서버에서 데이터 읽기·쓰기 |
| `src/lib/storage.ts` (수정) | 모양 검사를 `appDataShape`로 위임 |
| `src/context/AppContext.tsx` (수정) | 서버 동기화, 저장 상태, 투자비 요청 액션 |
| `src/components/AppShell.tsx` (수정) | 저장 상태 표시 |
| `src/types.ts` (수정) | `TechRequest`, `AppData.techRequests` |
| `src/lib/techRequest.ts` (신규) | 요청 생성, 메일 문구, 회신 반영 |
| `src/components/TechRequestPanel.tsx` (신규) | 견적 상세의 투자비 요청 영역 |
| `src/pages/QuoteFormPage.tsx`, `src/pages/QuoteDetailPage.tsx` (수정) | 저장 시 자동 요청, 패널 배치 |

---

### Task 0: 세이브 포인트와 브랜치

**Files:** 수정 없음 (이미 작업본에 있는 `src/lib/workflows.ts`, `src/lib/workflows.test.ts`, `src/pages/QuoteDetailPage.tsx` 커밋)

- [ ] **Step 1: 님이 브라우저에서 확인** — `http://127.0.0.1:4173/#/quotes` → 수주 상태의 3회선 견적 → `회선 생성` → 회선 3건, 견적 상세에서 버튼이 사라지고 연결 회선 3건 표시.
- [ ] **Step 2: 커밋** — `git add src/lib/workflows.ts src/lib/workflows.test.ts src/pages/QuoteDetailPage.tsx docs/superpowers` → `git commit -m "다회선 수주 견적이 회선 수만큼 회선으로 전환되도록 고쳐 정산 과소 집계를 해결"`
- [ ] **Step 3: 브랜치** — `git switch -c feat/cloudflare-tech-request`

### Task 1: Cloudflare 공개 (정적 화면만)

**Files:** Create `wrangler.jsonc`; Modify `package.json` (scripts), `.gitignore` (`.wrangler/`, `.dev.vars`)

**Interfaces:**
- Produces: 공개 주소 `https://lineflow.<계정>.workers.dev`, 스크립트 `npm run deploy` = `npm run build && wrangler deploy`

- [ ] **Step 1:** `npm i -D wrangler` 후 `wrangler.jsonc` 작성: `name: "lineflow"`, `compatibility_date: "2026-12-01"`, `assets: { directory: "./dist" }`. 없는 경로는 404가 나와야 하므로 `not_found_handling`은 지정하지 않는다.
- [ ] **Step 2:** 님이 `npx wrangler login`으로 본인 계정 로그인 (주소를 Windows 브라우저에서 열어 승인).
- [ ] **Step 3:** `npm run deploy` → 출력된 `workers.dev` 주소 기록.
- [ ] **Step 4: 확인** — `curl -s -o /dev/null -w '%{http_code}' <주소>/` → `200`, `<주소>/없는경로` → `404`. 님이 휴대폰에서 견적 등록 → 수주 → 회선 생성 → 정산 화면까지 완주.
- [ ] **Step 5: 커밋** (님 확인 뒤)

### Task 2: 데이터 읽기·쓰기 서버 (Worker + D1)

**Files:** Create `worker/api.ts`, `worker/api.test.ts`, `worker/index.ts`, `worker/schema.sql`, `tsconfig.worker.json`, `src/lib/appDataShape.ts`; Modify `wrangler.jsonc`, `src/lib/storage.ts`, `package.json` (lint에 worker 타입 검사 추가)

**Interfaces:**
- Produces:
  - `isAppDataShape(value: unknown): value is AppData` (`src/lib/appDataShape.ts`) — `customers`, `quotes`, `circuits`가 배열이면 참
  - `interface StateStore { get(): Promise<{ json: string; updatedAt: string } | null>; put(json: string, updatedAt: string): Promise<void> }`
  - `handleApi(request: Request, store: StateStore, now: () => string): Promise<Response>`
  - HTTP: `GET /api/data` → `200 { data: AppData | null, updatedAt: string | null }` · `PUT /api/data` (본문 = AppData) → `200 { updatedAt }` · 모양 오류 `400` · 본문 1,000,000바이트 초과 `413` · 그 밖의 메서드 `405` · 다른 `/api/*` 경로 `404`
  - D1: `CREATE TABLE IF NOT EXISTS app_state (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at TEXT NOT NULL);` 행은 `id = 'demo'` 하나

- [ ] **Step 1: 실패하는 테스트 작성** (`worker/api.test.ts`, 메모리 `StateStore` 사용)

```ts
it("저장된 것이 없으면 data는 null", async () => { /* GET → 200, { data: null, updatedAt: null } */ });
it("PUT으로 저장한 데이터를 GET으로 그대로 돌려준다", async () => { /* PUT 200 → GET data.quotes.length 일치 */ });
it("모양이 틀린 본문은 400이고 기존 데이터는 그대로다", async () => { /* PUT {quotes: 1} → 400, GET은 이전 값 */ });
it("JSON이 아닌 본문은 400이다", async () => {});
it("1,000,000바이트를 넘는 본문은 413이고 기존 데이터는 그대로다", async () => {});
it("DELETE는 405, /api/other는 404", async () => {});
```

- [ ] **Step 2:** `npx vitest run worker/api.test.ts` → 모듈 없음으로 실패 확인
- [ ] **Step 3:** `appDataShape.ts`, `worker/api.ts` 구현. `storage.ts`의 배열 검사를 `isAppDataShape` 호출로 바꾼다.
- [ ] **Step 4:** `worker/index.ts` — `fetch(request, env)`: 경로가 `/api/`로 시작하면 D1 기반 `StateStore`로 `handleApi`, 아니면 `env.ASSETS.fetch(request)`. `wrangler.jsonc`에 `main: "worker/index.ts"`, `assets.binding: "ASSETS"`, `assets.run_worker_first: ["/api/*"]`, `d1_databases: [{ binding: "DB", database_name: "lineflow", database_id }]` 추가.
- [ ] **Step 5:** `npx wrangler d1 create lineflow` → 나온 `database_id`를 설정에 기입 → `npx wrangler d1 execute lineflow --remote --file worker/schema.sql`
- [ ] **Step 6:** `npm test && npm run lint && npm run build` 통과 → `npm run deploy` → `curl <주소>/api/data` → `{"data":null,"updatedAt":null}`
- [ ] **Step 7: 커밋** (Task 3과 함께 님 확인 뒤)

### Task 3: 앱을 서버 저장에 연결

**Files:** Create `src/lib/remoteStore.ts`, `src/lib/remoteStore.test.ts`; Modify `src/context/AppContext.tsx`, `src/components/AppShell.tsx`

**Interfaces:**
- Consumes: Task 2의 HTTP 규약
- Produces:
  - `createRemoteStore(fetchFn: typeof fetch): { load(): Promise<AppData | null>; save(data: AppData): Promise<void> }` — 응답이 2xx가 아니거나 모양이 틀리면 예외
  - `type SyncStatus = "확인 중" | "서버에 저장됨" | "이 브라우저에만 저장됨"`; `useApp()`이 `syncStatus`를 함께 돌려준다

**동작 규칙 (AppProvider):**
1. 시작은 지금처럼 브라우저 저장에서 즉시 읽는다. 상태 `확인 중`.
2. `load()` 성공 + 데이터 있음 → `replace`로 서버 데이터를 쓴다. 성공 + `null` → 현재 데이터를 `save()`한다. 둘 다 `서버에 저장됨`.
3. `load()` 실패 → `이 브라우저에만 저장됨`. 이후 서버로 보내지 않는다.
4. 첫 `load()`가 끝나기 전에는 어떤 변경도 서버로 보내지 않는다.
5. 그 뒤 데이터가 바뀌면 브라우저 저장은 즉시, 서버 저장은 600ms 모아서 한 번. 저장 실패 시 `이 브라우저에만 저장됨`.

- [ ] **Step 1: 실패하는 테스트** (`remoteStore.test.ts`, 가짜 `fetch`)

```ts
it("서버 데이터가 없으면 null을 돌려준다", async () => {});
it("서버 데이터를 AppData로 돌려준다", async () => {});
it("서버가 500이면 load가 예외를 던진다", async () => {});
it("모양이 틀린 응답이면 load가 예외를 던진다", async () => {});
it("save는 PUT /api/data로 본문을 보내고, 실패 응답이면 예외를 던진다", async () => {});
```

- [ ] **Step 2:** 실패 확인 → **Step 3:** `remoteStore.ts` 구현 → **Step 4:** 통과 확인
- [ ] **Step 5:** `AppContext.tsx`에 위 규칙 5개 구현, `AppShell.tsx` 상단 날짜 옆에 `syncStatus` 표시
- [ ] **Step 6: 확인** — 로컬 `vite preview`(서버 없음)에서 `이 브라우저에만 저장됨`이 보이고 앱이 정상 동작. 배포 후 PC에서 견적 1건 등록 → 휴대폰에서 새로 열어 같은 견적이 보임.
- [ ] **Step 7: 커밋** (님 확인 뒤)

### Task 4: 투자비 요청 로직

**Files:** Create `src/lib/techRequest.ts`, `src/lib/techRequest.test.ts`; Modify `src/types.ts`, `src/context/AppContext.tsx`, `src/lib/storage.ts`

**Interfaces:**
- Produces:

```ts
export interface TechRequest {
  id: string;
  quoteId: string;
  requestedAt: string;        // YYYY-MM-DD
  dueDate: string;            // 회신 희망일 = 요청일 + 3일
  delivery: "미발송" | "메일 창";
  status: "요청" | "회신";
  repliedAt?: string;
  investmentCost?: number;
}
// AppData.techRequests?: TechRequest[]  (불러올 때 없으면 [])

createTechRequest(quote: Quote, existing: TechRequest[], today: string, id: string): TechRequest | null
  // 같은 quoteId의 요청이 이미 있으면 null
buildTechRequestMail(quote: Quote, customerName: string, request: TechRequest): { subject: string; body: string }
  // subject: `[투자비 요청] ${customerName} ${productType} ${specification} ${circuitCount}회선 (${quoteNumber})`
  // body 줄: 고객사, 상품, 규격, 회선 수, 상위국 주소, 하위국 주소, 약정기간, 회신 희망일
applyTechReply(quote: Quote, request: TechRequest, investmentCost: number, today: string): { quote: Quote; request: TechRequest }
  // investmentCost가 유한한 0 이상 숫자가 아니면 RangeError
```

- 리듀서 액션: `{ type: "upsertTechRequest"; request: TechRequest }`

- [ ] **Step 1: 실패하는 테스트**

```ts
it("요청일과 3일 뒤 회신 희망일로 미발송 요청을 만든다", () => { /* today 2026-12-10 → dueDate 2026-12-13, status 요청, delivery 미발송 */ });
it("같은 견적의 요청이 이미 있으면 만들지 않는다", () => { /* null */ });
it("메일 제목과 본문에 견적 조건 8가지가 들어간다", () => {});
it("회신 투자비를 견적에 넣고 요청을 회신 상태로 바꾼다", () => { /* quote.investmentCost 12000000, request.status 회신, repliedAt today */ });
it("음수, NaN, 무한대 투자비는 RangeError이고 견적은 바뀌지 않는다", () => {});
it("techRequests가 없는 저장 데이터를 불러오면 빈 배열이 된다", () => {});
```

- [ ] **Step 2:** 실패 확인 → **Step 3:** 구현 → **Step 4:** `npm test` 통과

### Task 5: 투자비 요청 화면

**Files:** Create `src/components/TechRequestPanel.tsx`; Modify `src/pages/QuoteFormPage.tsx`, `src/pages/QuoteDetailPage.tsx`

**Interfaces:**
- Consumes: Task 4의 함수와 액션, `changeQuoteStatus`(`src/lib/quoteManagement.ts`)

**동작:**
1. 새 견적을 상태 `견적요청`으로 저장하면 요청이 자동으로 만들어지고, 견적 상태가 `기술검토`로 바뀐다. 이력 사유 `투자비 요청 자동 생성`, 행위자 `LineFlow`.
2. 견적 상세의 패널: 요청이 없으면 `기술팀에 투자비 요청` 버튼(기존 견적용). 있으면 요청일, 회신 희망일, 발송 상태, 메일 제목·본문 미리보기.
3. `메일 창으로 보내기`: `mailto:`에 제목과 본문을 채워 연다. 받는 사람은 비워 둔다(주소를 코드에 쓰지 않는다). 누르면 `delivery`가 `메일 창`으로 바뀐다.
4. `투자비 회신 입력`: 금액을 넣고 저장하면 견적 투자비에 반영되고 손익 요약이 바로 바뀐다. 잘못된 값은 저장하지 않고 안내 문구를 보인다.

- [ ] **Step 1:** 패널 구현과 두 화면 연결
- [ ] **Step 2:** `npm test && npm run lint && npm run build` 통과
- [ ] **Step 3: 확인 (님, 공개 주소에서)** — 새 견적 등록(회선료 1,500,000 · 원가 900,000 · 2회선 · 36개월, 투자비 비움) → 상세에서 상태 `기술검토`와 요청 내용 확인 → 투자비 12,000,000 회신 입력 → 이익률 28.9%, 회수 10개월 표시(`docs/check.md` V1과 같은 값).
- [ ] **Step 4: 커밋** (님 확인 뒤)

### Task 6: 재검증 기록

**Files:** Modify `docs/check.md`, `docs/project-scope.md`

- [ ] **Step 1:** 공개 주소에서 V1 흐름 재실행, D1 결함 "FAIL → 수정 → PASS" 기록, 투자비 요청 흐름(V4)과 다른 기기 공유(V5) 결과 추가
- [ ] **Step 2:** `project-scope.md`의 범위 문장·핵심 기능·검증 계획을 이번 설계에 맞게 갱신
- [ ] **Step 3: 커밋** (님 확인 뒤)
