# LineFlow 에이전트 작업 기록

## 2026-11-06 KST

1. 기존 프로젝트와 Git 상태를 읽었다.
   - 브랜치: `phase1`
   - 기존 커밋 2개와 기존 견적·영업추적·회선 관리 구현을 보존했다.
   - 기존 테스트 기준: 4개 파일·19개 테스트 통과.

2. `hermes_input/LineFlow_Demo`를 조사하고 문서를 읽었다.
   - `README_FIRST.md`, `DATA_SPEC_AND_MAPPING.md`, `HERMES_COPY_PASTE_PROMPT.md`, `MVP_VALIDATION_AND_SUBMISSION.md`를 확인했다.
   - `lineflow_demo.json`의 `dataset_type`이 `SYNTHETIC_DEMO_ONLY`임을 확인했다.
   - 실제 회사 원본 데이터·외부 API·배포는 사용하지 않았다.

3. 제공 가상 데이터를 프로젝트에 점진적으로 연결했다.
   - 원본을 삭제·이동하지 않고 `src/data/lineflow_demo.json`으로 복사했다.
   - SHA-256이 원본과 복사본 모두 `68c08ebd4184df53266efda9abe01b4670ec098510c4b4fb2e6787a64e840d41`로 일치함을 확인했다.
   - 영업 파이프라인, 수주·실주 분석, 기술실사 관리 화면과 라우트를 추가했다.

4. TDD로 집계 로직을 검증했다.
   - `demoAnalytics.test.ts`를 먼저 작성하고 모듈 부재 실패를 확인했다.
   - 구현 후 단위 테스트 3건을 통과시켰다.
   - 실제 JSON 통합 테스트에서 부동소수점 합계 오차를 발견했다(1,234.1000000000001). 금액 합계를 소수 둘째 자리로 반올림해 수정한 뒤 통과했다.

5. 최종 품질 검증을 실행했다.
   - `python3 hermes_input/LineFlow_Demo/validate_demo_data.py`
   - `npm run format`
   - `npm run lint`
   - `npm test` → 6개 파일, 25개 테스트 통과
   - `npm run build` → Vite 프로덕션 빌드 통과

## 알려진 제한

- Hermes Chromium은 `libnspr4.so` 누락으로 시작하지 않아 브라우저 E2E 캡처를 생성하지 못했다.
- 이 작업에서는 외부 통신, 배포, Git 커밋·push를 수행하지 않았다.
