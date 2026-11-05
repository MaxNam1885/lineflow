# LineFlow 1차 MVP 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** B2B 통신회선 견적·손익·영업 추적과 약정 위험을 한 브라우저 앱에서 시연할 수 있는 LineFlow 1차 MVP를 만든다.

**Architecture:** Vite 기반 React 단일 페이지 앱을 HashRouter로 구성한다. 전역 데이터는 Context와 useReducer로 관리하고 `lineflow-data-v1` 키 하나에 저장한다. 계산·날짜 판정은 순수 함수로 `src/lib`에 분리해 Vitest로 검증한다.

**Tech Stack:** Vite, React, TypeScript, Tailwind CSS, react-router-dom, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-05-lineflow-mvp-design.md`, `docs/lineflow-mvp-planning-slides.html`, 사용자 1차 구현 지시.

## Global Constraints

- 기존 기획안 HTML과 설계 문서는 수정하지 않는다.
- HashRouter를 사용하고, 데이터는 `lineflow-data-v1` 하나에 JSON으로 저장한다.
- 로그인·서버·DB·권한·외부 발송 기능은 만들지 않는다.
- 화면은 1366px 기준 데스크톱 우선, EstiPro의 네이비 사이드바·블루 활성 메뉴·밝은 콘텐츠 영역·표 중심 밀도를 원칙으로 한다.
- 새 견적에서 고객사명 입력 시 고객사를 자동 추가한다.
- 2차 메뉴는 작동하는 안내 화면을 제공하되, 실제 관리 기능은 만들지 않는다.
- 손익 계산은 교육용 단순 계산식이며 VAT 별도임을 명시한다.
- Git은 `phase1` 브랜치에서만 사용하며 push·PR·배포는 하지 않는다.

## Review Focus

- 한국 시간 기준 오늘 날짜를 로컬 날짜로 만들어 UTC 전날로 밀리지 않는지 테스트한다.
- 해지 회선·무약정 회선이 만료 집계에 섞이지 않는지 테스트한다.
- 오늘 예정 추적은 지연이 아니고, 어제 예정만 지연인지 테스트한다.
- 월 회선료·월 원가가 회선당 금액이고 초기 투자비만 견적 전체 금액인지 테스트한다.
- 깨진 저장 JSON이 샘플 데이터로 복구되고 안내 문구가 표시되는지 수동 확인한다.

---

## 파일 구조

- `src/types.ts`: 고객사·견적·회선·앱 데이터 타입과 선택지 상수
- `src/lib/date.ts`: 로컬 날짜, 날짜 더하기, 남은 일수, 만료·추적 판정
- `src/lib/calculations.ts`: 손익·회수기간·목표 이익률 최소 단가·기간별 비교
- `src/lib/sampleData.ts`: 상대 날짜를 쓰는 가상 고객사·견적·회선 초기 데이터
- `src/lib/storage.ts`: 하나의 localStorage 키 읽기·복구·쓰기
- `src/context/AppContext.tsx`: useReducer 기반 전역 데이터·알림·목표 이익률 관리
- `src/components/*`: 사이드바, 헤더, 배지, 금액 입력, 손익 패널, 확인 대화상자
- `src/pages/*`: 대시보드, 견적 목록·폼·상세, 손익 시뮬레이터, 데이터 관리, 2차 안내
- `src/App.tsx`: HashRouter 경로와 공통 레이아웃
- `src/index.css`: Tailwind 레이어와 EstiPro 변환 디자인 토큰
- `src/lib/*.test.ts`: 계산·날짜·저장소 단위 테스트
- `docs/implementation-report.md`: 실행 결과와 2차 인수인계 보고서

### Task 1: 프로젝트 기반과 Git 기준점

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `tailwind.config.*`, `postcss.config.*`, `.gitignore`, `index.html`, `src/main.tsx`, `src/index.css`
- Create: `docs/superpowers/plans/2026-11-05-lineflow-phase1-implementation.md`

- [ ] Vite React TypeScript 프로젝트와 Tailwind 도구 체인을 설치한다.
- [ ] 네이비·블루·라이트그레이 중심의 전역 토큰과 Pretendard 폰트 fallback을 작성한다.
- [ ] `npm run build`를 실행해 빈 앱이 빌드되는지 확인한다.
- [ ] Git 커밋: `기반: LineFlow React 프로젝트와 구현 계획을 준비한 이유`

### Task 2: 순수 함수 테스트와 구현

**Files:**
- Create: `src/lib/calculations.test.ts`, `src/lib/date.test.ts`, `src/lib/storage.test.ts`
- Create: `src/lib/calculations.ts`, `src/lib/date.ts`, `src/lib/storage.ts`, `src/types.ts`

**Interfaces:**
- `calculateProfit(input): ProfitResult`
- `getContractStatus(endDate, today): ContractStatus`
- `isOverdueFollowUp(quote, today): boolean`
- `loadData(storage, today): LoadResult`

- [ ] 예시 A·B, 회수기간·목표 단가를 검증하는 실패 테스트를 작성하고 `npm test`로 RED를 확인한다.
- [ ] 만료 경계값(0, 30, 31, 90, 91, 180, 181, 어제), 추적 경계값(오늘·어제), 해지 제외 테스트를 작성하고 RED를 확인한다.
- [ ] 깨진 JSON 복구 테스트를 작성하고 RED를 확인한다.
- [ ] 최소 순수 함수를 구현해 전체 테스트 GREEN을 확인한다.
- [ ] Git 커밋: `기능: 손익과 약정 판정 함수를 검증 가능하게 분리한 이유`

### Task 3: 데이터·상태·공통 레이아웃

**Files:**
- Create: `src/lib/sampleData.ts`, `src/context/AppContext.tsx`, `src/components/AppShell.tsx`, `src/components/Badge.tsx`, `src/components/ConfirmDialog.tsx`, `src/components/MoneyInput.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`, `src/index.css`

- [ ] 고객사 약 8개, 견적 약 12개, 회선 약 20개를 오늘 기준 상대 날짜로 생성한다.
- [ ] 저장·복구·목표 이익률 변경과 견적 CRUD를 useReducer action으로 연결한다.
- [ ] 좌측 사이드바, 오늘 날짜가 보이는 헤더, 교육용 MVP 문구, 2차 예정 메뉴를 구현한다.
- [ ] Git 커밋: `기능: LineFlow 데이터 저장과 공통 업무 레이아웃을 추가한 이유`

### Task 4: 견적·손익 화면

**Files:**
- Create: `src/pages/QuotesPage.tsx`, `src/pages/QuoteFormPage.tsx`, `src/pages/QuoteDetailPage.tsx`, `src/pages/ProfitSimulatorPage.tsx`, `src/components/ProfitSummary.tsx`
- Modify: `src/App.tsx`

- [ ] 검색, 상태·상품 필터, 진행·추적 지연 빠른 필터, 최근 수정순 견적 표를 구현한다.
- [ ] 등록·수정 공용 폼에 필수값·음수·회선 수 검증과 천 단위 금액 입력을 구현한다.
- [ ] 폼과 상세에 손익 요약, 회수기간 경고, 기간별 비교표, 확인 삭제를 구현한다.
- [ ] 저장 없는 손익 시뮬레이터에서 기존 견적 불러오기·견적 등록으로 이동을 구현한다.
- [ ] Git 커밋: `기능: 견적 손익 분석과 영업 추적 화면을 추가한 이유`

### Task 5: 대시보드·데이터 관리·2차 안내

**Files:**
- Create: `src/pages/DashboardPage.tsx`, `src/pages/DataManagementPage.tsx`, `src/pages/ComingSoonPage.tsx`
- Modify: `src/App.tsx`

- [ ] 4개 KPI 카드와 조건 필터 이동, 추적 지연 표, 만료·무약정 표, 상태별 CSS 막대를 구현한다.
- [ ] 샘플 데이터 초기화와 목표 이익률 설정을 확인 대화상자로 구현한다.
- [ ] 영업 추적·회선 및 재약정 메뉴용 2차 안내 화면을 구현한다.
- [ ] Git 커밋: `기능: 대시보드와 2차 관리 안내를 추가한 이유`

### Task 6: 최종 검증과 보고서

**Files:**
- Create: `docs/implementation-report.md`
- Create: `docs/screenshots/*` only if browser capture succeeds

- [ ] `npm test`, `npm run build`, 존재하면 `npm run lint`를 실행한다.
- [ ] 브라우저 도구가 가능하면 견적 등록·새로고침 유지·대시보드 변화와 화면 캡처를 검증한다.
- [ ] 결과, PowerShell 실행 명령, 미구현 2차 기능, 기획안 대비 표, 가정, 5분 점검표를 보고서에 기록한다.
- [ ] Git 커밋: `문서: 1차 MVP 실행과 검증 결과를 기록한 이유`
