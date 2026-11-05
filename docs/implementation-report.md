# LineFlow 1차 MVP 구현 보고서

작성일: 2026-11-06 KST
브랜치: `phase1` (로컬 Git 저장소, 아직 사용자 브라우저 확인 전이라 커밋·push·PR 없음)

## 1. 변경한 파일

### 새로 만든 파일

- `package.json`: Vite 실행·빌드·Vitest 테스트·TypeScript 검사 스크립트.
- `vite.config.ts`, `tsconfig*.json`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `.gitignore`: React·Tailwind 개발 환경 설정.
- `src/types.ts`: 고객사·견적·회선 데이터 구조와 선택지 상수.
- `src/lib/calculations.ts`: 교육용 손익, 이익률, 투자비 회수기간, 목표 이익률 최소 단가 계산.
- `src/lib/date.ts`: 로컬 날짜, 남은 일수, 만료 구분, 추적 지연 판정.
- `src/lib/sampleData.ts`: 상대 날짜 기반의 가상 고객사 8개·견적 12개·회선 20개.
- `src/lib/storage.ts`: `lineflow-data-v1` 하나로 저장·복구하는 localStorage 함수.
- `src/lib/*.test.ts`: 계산·날짜·저장 데이터 복구 Vitest 단위 테스트.
- `src/context/AppContext.tsx`: Context + useReducer 데이터 저장·견적 CRUD·목표 이익률 관리.
- `src/components/AppShell.tsx`: 네이비 사이드바와 상단 헤더 공통 레이아웃.
- `src/components/Badge.tsx`: 상태 배지.
- `src/components/ConfirmDialog.tsx`: 삭제·초기화 확인창.
- `src/components/MoneyInput.tsx`: 천 단위 쉼표 금액 입력과 원 표시.
- `src/components/ProfitSummary.tsx`: 실시간 손익, 회수 경고, 기간별 비교표.
- `src/pages/DashboardPage.tsx`: KPI 4개, 추적 지연 목록, 만료·무약정 회선 표, 상태별 CSS 막대.
- `src/pages/QuotesPage.tsx`: 고객사 검색, 상태·상품·빠른 필터, 견적 목록.
- `src/pages/QuoteFormPage.tsx`: 신규·수정 공용 견적 폼, 고객사 자동 추가, 입력 검증, 실시간 손익.
- `src/pages/QuoteDetailPage.tsx`: 견적 입력·손익 상세, 수정·확인 삭제.
- `src/pages/ProfitSimulatorPage.tsx`: 저장 없는 손익 시뮬레이터와 견적 조건 전달.
- `src/pages/DataManagementPage.tsx`: 목표 이익률 설정과 샘플 데이터 초기화.
- `src/pages/ComingSoonPage.tsx`: 영업 추적·회선 및 재약정 2차 안내.
- `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`: HashRouter 앱 진입점, 화면 경로, EstiPro 변환 스타일.
- `docs/superpowers/plans/2026-11-05-lineflow-phase1-implementation.md`: 구현 순서와 테스트 계획.

### 수정하지 않은 기존 파일

- `docs/lineflow-mvp-planning-slides.html`: 기획안 제출물로서 수정하지 않음.
- `docs/superpowers/specs/2026-11-05-lineflow-mvp-design.md`: 기존 설계 문서로서 수정하지 않음.

### 설치 패키지와 이유

- `react`, `react-dom`: UI 렌더링.
- `react-router-dom`: 정적 배포 새로고침 404를 피하는 `HashRouter` 경로 관리.
- `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`: React TypeScript 개발·빌드.
- `tailwindcss`, `postcss`, `autoprefixer`: EstiPro 변환 UI의 빠르고 일관된 스타일.
- `vitest`, `jsdom`: 계산·날짜·저장소 단위 테스트.

## 2. 실행한 테스트와 결과

실행 환경에서는 Windows npm이 WSL UNC 경로를 처리하지 못해 Linux Node 번들 npm을 우선 적용했습니다.

```bash
export PATH="/home/saktlwl/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"
npm run lint && npm test && npm run build
```

결과:

- `npm run lint`: 통과, TypeScript 오류 0개.
- `npm test`: 통과, 테스트 파일 3개·테스트 15개 통과·실패 0개.
- `npm run build`: 통과, Vite 프로덕션 번들 생성.

단위 테스트 범위:

- 검증 예시 A와 B의 총매출·총원가·예상 이익·이익률·회수기간·최소 단가.
- 만료 경계값 0·30·31·90·91·180·181일, 어제 만료, 빈 종료일, 해지 회선 제외.
- 오늘 예정은 추적 지연 아님, 어제 예정은 추적 지연.
- 깨진 저장 JSON의 샘플 데이터 복구.

## 3. 실행 방법과 브라우저 주소

Windows PowerShell에서 실행:

```powershell
wsl -d Ubuntu -- bash -lc 'export PATH="/home/saktlwl/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"; cd ~/projects/lineflow; npm run dev -- --host 0.0.0.0'
```

브라우저 주소:

```text
http://localhost:5173/#/
```

이 구현 환경에서 Vite 서버의 HTTP 200 응답까지 확인했습니다. 브라우저 자동화는 Chromium 실행에 필요한 `libnspr4.so`가 없어 실행되지 않았으므로, 화면 클릭·새로고침·스크린샷 자동 검증은 수행하지 못했습니다.

## 4. 미구현 기능

### 2차 예정

- 영업 추적: 상태 빠른 변경, 접촉 기록 추가, 마지막 접촉일 자동 갱신, 오늘 연락할 견적 목록.
- 회선 및 재약정 관리: 회선 등록·수정, 약정 시작일과 약정기간 기반 종료일 계산, 만료 구분 필터.
- 연결 흐름: 만료 임박 회선에서 재약정 견적 생성, 수주 견적에서 회선 생성.

### 기획안에 있지만 이번 1차 범위 밖

- 고객사 전용 목록·상세 화면.
- 실제 서버·DB·로그인·권한·협업.
- PDF 견적서, 이메일 발송, 외부 CRM 연동.
- JSON 백업 내보내기·가져오기와 시연용 기준일 변경.

### 알려진 문제

- UI 자동 브라우저 검증과 `docs/screenshots` 캡처를 수행하지 못했습니다. 원인: 현재 Hermes Chromium의 시스템 라이브러리 누락.
- 현재 브라우저에 이미 저장된 `lineflow-data-v1`이 있으면 새 샘플 데이터 보정값은 자동 반영되지 않습니다. 데이터 관리의 ‘샘플 데이터 다시 만들기’를 누르면 최신 샘플로 바뀝니다.
- 1차 데이터 구조에는 회선 정보가 준비되어 있으나, 회선 등록·수정 화면은 2차 안내 화면으로 제한했습니다.

## 5. 기획안 대비 구현 현황표

| 기획안 기능 | 상태 | 화면 | 관련 파일 |
|---|---|---|---|
| 통합 대시보드 | 구현 | 대시보드 | `DashboardPage.tsx` |
| 신규 견적 등록 | 구현 | 견적 관리 · 신규 견적 등록 | `QuoteFormPage.tsx` |
| 기술팀 투자비·월 원가 | 구현 | 견적 폼·상세 | `QuoteFormPage.tsx`, `ProfitSummary.tsx` |
| 손익 계산 | 구현 | 견적 폼·상세·시뮬레이터 | `calculations.ts`, `ProfitSummary.tsx` |
| 영업 상태·추적일 | 구현 | 견적 폼·목록·대시보드 | `QuoteFormPage.tsx`, `QuotesPage.tsx` |
| 약정 만료·무약정 판정 | 데이터·대시보드 구현 | 대시보드 | `date.ts`, `DashboardPage.tsx` |
| 회선 등록·수정 | 2차 예정 | 회선 및 재약정 안내 | `ComingSoonPage.tsx` |
| 데이터 저장 | 구현 | 전 화면 | `storage.ts`, `AppContext.tsx` |
| 데이터 관리 | 구현 | 데이터 관리 | `DataManagementPage.tsx` |

## 6. 기획안이나 이 지시와 다르게 정한 부분, 확인할 가정

- 기존 기획안 설계 문서는 초기에는 정적 HTML·CSS·JavaScript를 선택했지만, 이번 구현 지시의 구체적인 Vite·React·TypeScript·Tailwind 요구를 적용했습니다.
- 기획안의 초기 견적 상태명과 이번 지시의 상태명은 달랐습니다. 이번 지시의 `견적요청, 기술검토, 견적제출, 협상중, 수주, 실주, 보류`를 데이터 구조와 화면에 적용했습니다.
- 기획안의 메뉴 흐름인 대시보드·견적 관리·영업 추적·회선 및 재약정·데이터 관리는 유지했습니다. 1차 범위상 영업 추적과 회선 및 재약정은 클릭 가능한 2차 안내 화면입니다.
- 재약정 견적 생성과 수주 견적의 회선 생성 연결은 기획안의 흐름을 구체화하는 추가 제안이며, 2차 기능으로 미구현 상태입니다.
- 목표 이익률 기본값 30%는 localStorage 전체 데이터 안에 저장됩니다.

## 7. 5분 직접 확인 체크리스트

1. PowerShell 명령으로 서버를 실행하고 `http://localhost:5173/#/`를 엽니다.
2. 대시보드의 진행 중 견적 카드를 눌러 필터된 견적 목록으로 이동합니다.
3. 견적 목록에서 `추적 지연`을 눌러 빨간 배지 견적을 확인합니다.
4. `신규 견적 등록`에서 새 고객사명, 상·하위국 주소, 회선 수, 금액을 입력합니다.
5. 오른쪽 손익 패널에서 총매출·총원가·예상 이익·이익률·기간별 비교가 즉시 바뀌는지 확인합니다.
6. 견적을 저장한 뒤 목록과 대시보드 수치가 바뀌는지 확인합니다.
7. 브라우저를 새로고침해도 새 견적이 남아 있는지 확인합니다.
8. 데이터 관리에서 목표 이익률을 바꾸고, 샘플 데이터 초기화는 확인창을 거쳐 동작하는지 확인합니다.
