# LineFlow UI·발표자료 디자인 적용 계획

## 근거

- `references/awesome-design-md/design-md/sap/DESIGN.md`: 업무 시스템 프레임, 낮은 장식성, 명확한 표·탭 위계.
- `references/awesome-design-md/design-md/linear.app/DESIGN.md`: 다크 셸, 단일 액센트, hairline 경계와 고밀도 제품 표면.
- `references/awesome-design-md/design-md/airtable/DESIGN.md`: 구조화된 데이터 화면, 표·필터·행 선택의 가독성.
- `references/awesome-design-md/design-md/stripe/DESIGN.md`: 숫자에 `tabular-nums`를 적용하는 재무 데이터 원칙.

외부 제품의 고유 UI·브랜딩은 복제하지 않고, 위 일반 원칙만 LineFlow 토큰으로 재구성한다.

## 적용 원칙

1. 앱은 업무용 Monitor/Operate 화면으로 설계한다. 장식보다 KPI·필터·테이블·다음 행동의 가시성을 우선한다.
2. 네이비 셸과 시안/블루 액션을 유지하고, 상태 색상은 성공·주의·위험 신호로만 사용한다.
3. 숫자·금액·비율은 오른쪽 정렬과 `tabular-nums`를 기본으로 한다.
4. 카드 모서리·그림자·경계선을 줄여 표와 정보 블록이 한 화면에서 비교되게 한다.
5. 발표자료는 8장 구조를 유지하고, 카드·표·근거 바의 명도·글자 위계·하단 정렬을 동일한 토큰으로 정리한다.

## 변경 범위

- 공통 토큰·입력·버튼·표: `src/index.css`, `tailwind.config.js`
- 앱 프레임: `src/components/AppShell.tsx`
- 핵심 고밀도 화면: `src/pages/DashboardPage.tsx`, `src/pages/QuotesPage.tsx`, `src/pages/PipelinePage.tsx`
- 발표자료: `docs/lineflow-midterm-presentation-v3.html`

## 제외 범위

- 데이터 모델·계산 로직·라우트·Git 기록은 변경하지 않는다.
- 외부 폰트·차트 라이브러리·이미지 의존성을 추가하지 않는다.
- 실제 회사 데이터 또는 식별정보를 추가하지 않는다.
