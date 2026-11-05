# LineFlow 2차 구현 계획

**Goal:** 회선 등록·약정 만료 관리·재약정 견적 연결과 영업 접촉 기록을 1차 데이터 구조 위에 구현한다.

**Spec:** `docs/development-handoff.md`, `docs/lineflow-mvp-planning-slides.html`, `docs/superpowers/specs/2026-11-05-lineflow-mvp-design.md`

## 순서

1. `src/lib/date.test.ts`에 약정 시작일과 개월 수로 종료일 계산, 재약정 대상 판정 실패 테스트를 추가한다.
2. `src/lib/date.ts`에 종료일 계산 함수를 구현해 테스트를 통과시킨다.
3. `src/context/AppContext.tsx`에 회선 CRUD, 수주 견적에서 회선 생성, 재약정 견적 생성 action을 추가한다.
4. `CircuitsPage`, `CircuitFormPage`, `CircuitDetailPage`를 만들어 목록·필터·등록·수정·상세를 구현한다.
5. 만료 임박 회선 상세에서 재약정 견적을 만들고, 견적 상세의 수주 상태에서 회선 생성을 제공한다.
6. `TrackingPage`에서 접촉 기록과 오늘 연락할 견적 목록을 구현한다.
7. 단위 테스트, TypeScript 검사, Vite 빌드로 검증하고 인수인계 문서를 갱신한다.

## 파일

- Modify: `src/types.ts`, `src/lib/date.ts`, `src/lib/date.test.ts`, `src/context/AppContext.tsx`, `src/App.tsx`
- Create: `src/pages/CircuitsPage.tsx`, `src/pages/CircuitFormPage.tsx`, `src/pages/CircuitDetailPage.tsx`, `src/pages/TrackingPage.tsx`
- Modify: `src/pages/QuoteDetailPage.tsx`, `docs/implementation-report.md`, `docs/development-handoff.md`

## 검증 기준

- 시작일 2026-01-15, 12개월 약정의 종료일은 2027-01-14이다.
- 만료일이 90일 이내인 사용중 회선만 재약정 대상이다.
- 회선 등록·수정 후 새로고침해도 데이터가 유지된다.
- 재약정 견적에는 연결 회선 id가, 수주 견적에서 만든 회선에는 연결 견적 id가 저장된다.
- `npm test`, `npm run lint`, `npm run build`가 통과한다.
