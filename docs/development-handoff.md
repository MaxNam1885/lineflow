# LineFlow 개발 인수인계

작성일: 2026-11-06 KST
작업 경로: `/home/saktlwl/projects/lineflow`

## 1. Git 상태

- 현재 브랜치: `phase1`
- Git 저장소: 초기화 완료
- 커밋: 아직 없음 (`No commits yet on phase1`)
- push, PR, Classroom 제출: 모두 미실행
- 현재 변경은 모두 untracked 상태이므로, 다음 세션에서도 삭제·초기화·`git reset --hard`를 하지 말 것.

현재 최상위 변경 항목:

```text
.gitignore
/docs
/index.html
/package-lock.json
/package.json
/postcss.config.js
/references
/src
/tailwind.config.js
/tsconfig.app.json
/tsconfig.json
/tsconfig.node.json
/vite.config.ts
```

기존 기획안과 설계 문서는 보존되어 있으며 수정하지 않았다.

- `docs/lineflow-mvp-planning-slides.html`
- `docs/superpowers/specs/2026-11-05-lineflow-mvp-design.md`
- `references/EstiPro_01_Quotes.png` ~ `EstiPro_06_Dashboard.png`
- `references/README.md`

## 2. 구현 완료 기능

### 기반

- Vite + React + TypeScript + Tailwind CSS 프로젝트 구성.
- `HashRouter` 기반 경로 구성.
- Context + `useReducer` 상태 관리.
- localStorage 키 하나: `lineflow-data-v1`.
- 저장 JSON이 깨진 경우 가상 샘플 데이터로 복구하고 안내 문구 표시.
- 상대 날짜를 쓰는 가상 고객사 8개, 견적 12개, 회선 20개 생성.

### 계산과 판정

- 총매출, 총원가, 예상 이익, 예상 이익률.
- 투자비 회수기간, 회수 불가, 약정기간 내 회수 불가 경고.
- 목표 이익률 최소 월 회선료와 손익분기 월 회선료.
- 12·24·36·48·60개월 손익 비교.
- 로컬 날짜 기준의 추적 지연과 약정 30·90·180일·정상·무약정·해지 판정.

### 화면

- EstiPro 참고의 진한 네이비 사이드바, 블루 활성 메뉴, 밝은 콘텐츠 영역, 흰 KPI 카드·표 UI.
- 대시보드: 진행 중 견적, 추적 지연, 90일 이내 만료, 무약정 KPI와 목록·상태 막대.
- 견적 관리: 고객사 검색, 상태·상품 필터, 진행 중·추적 지연 빠른 필터, 상세 보기.
- 신규·수정 견적: 기존 고객 선택 또는 새 고객 자동 추가, 필수값·음수·회선 수 검증, 천 단위 금액 입력, 실시간 손익.
- 견적 상세: 입력값, 손익 요약, 기간별 비교, 확인창을 거치는 삭제.
- 손익 시뮬레이터: 기존 견적 불러오기와 신규 견적 폼으로 조건 전달.
- 데이터 관리: 목표 이익률 설정, 확인창을 거치는 샘플 데이터 초기화.
- 영업 추적, 회선 및 재약정: 클릭 가능한 2차 예정 안내 화면.

## 3. 미완료 기능

### 2차 구현 대상

1. 영업 추적 관리 화면
   - 상태 빠른 변경.
   - 접촉 기록 추가.
   - 접촉 기록으로 마지막 고객 접촉일 자동 갱신.
   - 오늘 연락할 견적 목록.

2. 회선 및 재약정 관리 화면
   - 회선 신규 등록·수정·상세.
   - 약정 시작일 + 약정기간으로 종료일 자동 계산.
   - 30·90·180일·무약정 필터.
   - 고객사별 회선 목록.

3. 연결 흐름
   - 만료 임박 회선에서 재약정 견적 생성.
   - 재약정 견적에는 연결 회선 id 저장.
   - 수주 견적에서 회선 생성.
   - 생성 회선에는 연결 견적 id 저장.

### 범위 밖 유지

- 로그인, 서버, DB, 사용자 권한, 다중 사용자 협업.
- PDF 견적서, 이메일 발송, CRM 연동.
- JSON 백업 내보내기·가져오기와 시연 기준일 변경은 아직 미구현.

## 4. 최신 테스트 결과

실행 시각: 2026-11-06 KST

```bash
export PATH="/home/saktlwl/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"
npm test
npm run build
```

결과:

- `npm test`: Vitest 테스트 파일 3개 통과, 테스트 15개 통과, 실패 0개.
- `npm run build`: TypeScript 컴파일 및 Vite 프로덕션 빌드 통과.
- Vite 개발 서버: `http://127.0.0.1:5173/` HTTP 200 응답 확인.

테스트 대상:

- 손익 검증 예시 A·B.
- 회수기간과 목표 이익률 최소 단가.
- 만료 경계값 0·30·31·90·91·180·181일, 어제 만료, 빈 종료일, 해지 제외.
- 오늘 예정·어제 예정 추적 지연 경계.
- 깨진 localStorage 데이터 복구.

## 5. 발생한 오류와 해결 기록

### Windows npm이 WSL UNC 경로를 처리하지 못함

- 증상: Windows npm이 `\\wsl.localhost\...` 경로에서 Vitest를 실행해 테스트 파일을 찾지 못함.
- 원인: PATH에서 `/mnt/c/Program Files/nodejs/npm`이 Linux Node 번들 npm보다 먼저 선택됨.
- 해결: 아래 Linux Node 번들 경로를 PATH 앞에 추가.

```bash
export PATH="/home/saktlwl/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"
```

### Windows npm으로 만들어진 node_modules 실행 권한 문제

- 증상: Linux npm 실행 시 `vitest: Permission denied`.
- 원인: Windows npm이 실행 권한 없는 래퍼를 생성함.
- 해결: `node_modules`와 `package-lock.json`을 지우고 Linux npm으로 `npm install`을 다시 실행함.

### Vite 설정·Tailwind 색상 설정 오류

- Vitest `test` 설정을 `vite`의 `defineConfig`로 읽어 TypeScript 오류가 발생함.
- 해결: `vitest/config`의 `defineConfig` 사용.
- Tailwind 설정에서 `blue` 이름을 단일 사용자 색으로 덮어써 `blue-500`, `blue-600`이 사라짐.
- 해결: 사용자 색 이름을 `brand`로 변경.

### 브라우저 자동화 불가

- 오류: Chromium이 `libnspr4.so` 라이브러리 누락으로 시작하지 못함.
- 영향: 자동 클릭·새로고침·스크린샷 검증은 미수행.
- 대체 확인: 개발 서버 HTTP 200, TypeScript 검사, Vitest, Vite 빌드 실행.

## 6. 다음 세션 권장 작업 순서

1. 작업 경로와 Git 상태 확인.

```bash
cd ~/projects/lineflow
git status --short --branch
```

2. Linux npm 경로를 먼저 적용하고 개발 서버 실행.

```bash
export PATH="/home/saktlwl/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"
npm run dev -- --host 0.0.0.0
```

3. 브라우저에서 `http://localhost:5173/#/`를 열어 1차 기능을 사용자와 함께 확인.
   - 신규 견적 등록.
   - 저장 후 새로고침 유지.
   - 대시보드 KPI 변화.
   - 데이터 관리 초기화 확인창.

4. 사용자 확인 후에만 첫 커밋을 만든다.
   - Git 명령을 사용자에게 보여 주고, 사용자 확인을 받은 다음 커밋한다.
   - push·PR은 별도 승인 전까지 하지 않는다.

5. 2차 구현은 TDD 순서로 시작한다.
   - 먼저 `src/lib/date.test.ts`에 종료일 계산과 재약정 연결 규칙의 실패 테스트를 추가.
   - `src/types.ts`의 연결 회선 id·연결 견적 id 구조를 확인.
   - `CircuitFormPage.tsx`, `CircuitDetailPage.tsx`, `CircuitsPage.tsx`를 만들고 `/circuits`의 2차 안내 경로를 실제 관리 화면으로 교체.
   - 영업 추적 페이지에서 접촉 기록 구조와 오늘 연락할 견적 필터를 추가.
   - 수주 견적 → 회선 생성, 만료 임박 회선 → 재약정 견적 생성 순으로 연결 기능을 추가.

6. 각 2차 기능 뒤에 아래를 반드시 실행한다.

```bash
npm test
npm run build
```

7. `docs/implementation-report.md`와 이 문서를 함께 갱신한다.

## 7. 중요한 파일 위치

- 구현 보고서: `docs/implementation-report.md`
- 1차 구현 계획: `docs/superpowers/plans/2026-11-05-lineflow-phase1-implementation.md`
- 기획안: `docs/lineflow-mvp-planning-slides.html`
- 설계 문서: `docs/superpowers/specs/2026-11-05-lineflow-mvp-design.md`
- 핵심 계산: `src/lib/calculations.ts`
- 약정·추적 판정: `src/lib/date.ts`
- 저장소: `src/lib/storage.ts`
- 앱 상태: `src/context/AppContext.tsx`
- 화면 경로: `src/App.tsx`
